from __future__ import annotations

import numpy as np
from shapely.geometry import LineString, MultiLineString, Point, Polygon
from shapely.geometry.base import BaseGeometry
from shapely.geometry.polygon import orient

from app.engine.types import StructureInput, ZoningRulesInput

_SLIVER_SQFT = 10.0
_MIN_HOUSE_FOOTPRINT_SQFT = 400.0
_ON_ROAD_TOLERANCE_FT = 0.1
_FACING_THRESHOLD = 0.7  # about 45 degrees
_SHARED_EDGE_TOLERANCE_FT = 0.01
MEASUREMENT_TOLERANCE = 0.01  # projecting and rotating leaves exact minimums a hair short
SETBACK_TOLERANCE_FT = 1.0  # avoid false positives from ML footprint imprecision


def interior_normal(frontage_edge: LineString, parcel: Polygon) -> np.ndarray:
    """Unit vector perpendicular to the frontage chord pointing into the parcel interior."""
    coords = list(frontage_edge.coords)
    chord = np.array(coords[-1]) - np.array(coords[0])
    u_norm = chord / np.linalg.norm(chord)
    left_of_chord = np.array([-u_norm[1], u_norm[0]])

    # Probe beside the frontage itself: on a curved road the chord can lie outside the parcel.
    half = frontage_edge.length / 2
    mid, ahead = frontage_edge.interpolate(half), frontage_edge.interpolate(half + 0.01)
    tangent = np.array([ahead.x - mid.x, ahead.y - mid.y])
    tangent /= np.linalg.norm(tangent)
    probe = Point(mid.x - tangent[1] * 0.5, mid.y + tangent[0] * 0.5)

    return left_of_chord if parcel.contains(probe) else -left_of_chord


def meets_minimum(measured: float, required: float) -> bool:
    """Compare a measured length (ft) or area (sqft) with a zoning minimum."""
    return measured >= required - MEASUREMENT_TOLERANCE


def as_single_lot(geometry: BaseGeometry) -> Polygon | None:
    """Return the geometry as one polygon ignoring slivers, or None if it is in several pieces."""
    parts = [
        part
        for part in getattr(geometry, "geoms", [geometry])
        if isinstance(part, Polygon) and part.area >= _SLIVER_SQFT
    ]
    return parts[0] if len(parts) == 1 else None


def frontage_length(lot: Polygon, frontage_edge: LineString) -> float:
    """Length of the road frontage that belongs to this lot."""
    return float(frontage_edge.intersection(lot.buffer(_SHARED_EDGE_TOLERANCE_FT)).length)


def clears_structures(
    lot_line: BaseGeometry,
    existing_structures: list[StructureInput],
    required_ft: float,
) -> bool:
    """Return True if every existing structure is at least required_ft from a new lot line."""
    return all(
        not s.footprint.intersects(lot_line) and s.footprint.distance(lot_line) >= required_ft
        for s in existing_structures
    )


def structure_clearances(
    zoning: ZoningRulesInput, existing_structures: list[StructureInput]
) -> list[float]:
    """
    Distances to try keeping between structures and a new lot line, best first.

    The full setback comes first, so the tolerance is only used when no lot line can meet it.
    """
    if not existing_structures:
        return [0.0]
    setback = zoning.setback_side_ft
    return [setback, max(setback - SETBACK_TOLERANCE_FT, 0.0)]


def measure_frontage_width(lot: Polygon, frontage_direction: np.ndarray) -> float:
    """Lot extent in the direction of the frontage (i.e., width along the road)."""
    coords = np.array(lot.exterior.coords[:-1])  # drop closing point
    projections = coords @ frontage_direction
    return float(projections.max() - projections.min())


def buildable_area(
    lot: Polygon,
    zoning: ZoningRulesInput,
    frontage_edge: LineString,
    inward: np.ndarray,
) -> BaseGeometry:
    """
    Part of the lot left after applying the front, side and rear setbacks.

    Each lot line is classified by the way it faces relative to the road: lines on the road or
    facing it take the front setback, lines facing directly away take the rear, others the side.
    """
    ring = np.array(orient(lot).exterior.coords)
    setback_lines: dict[float, list[LineString]] = {}
    for start, end in zip(ring, ring[1:], strict=False):
        dx, dy = end - start
        facing = np.array([dy, -dx]) @ inward / np.hypot(dx, dy)
        on_road = frontage_edge.distance(Point((start + end) / 2)) < _ON_ROAD_TOLERANCE_FT
        if on_road or facing < -_FACING_THRESHOLD:
            setback = zoning.setback_front_ft
        elif facing > _FACING_THRESHOLD:
            setback = zoning.setback_rear_ft
        else:
            setback = zoning.setback_side_ft
        setback_lines.setdefault(setback, []).append(LineString([start, end]))

    remaining: BaseGeometry = lot
    for setback, lines in setback_lines.items():
        remaining = remaining.difference(MultiLineString(lines).buffer(setback))
    return remaining


def has_buildable_envelope(
    lot: Polygon,
    buildable: BaseGeometry,
    existing_structures: list[StructureInput],
) -> bool:
    """Return True if the lot already holds a house, or has one contiguous area big enough for one."""
    has_house = any(
        s.footprint.area >= _MIN_HOUSE_FOOTPRINT_SQFT and lot.contains(s.footprint.centroid)
        for s in existing_structures
    )
    parts = getattr(buildable, "geoms", [buildable])
    return has_house or max((part.area for part in parts), default=0.0) >= _MIN_HOUSE_FOOTPRINT_SQFT

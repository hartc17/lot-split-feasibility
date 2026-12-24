from __future__ import annotations

import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.base import BaseGeometry

from app.engine.types import StructureInput, ZoningRulesInput

_SLIVER_SQFT = 10.0
_SHARED_EDGE_TOLERANCE_FT = 0.01
MEASUREMENT_TOLERANCE = 0.01  # projecting and rotating leaves exact minimums a hair short
_SETBACK_TOLERANCE_FT = 1.0  # avoid false positives from ML footprint imprecision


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
    setback_ft: float,
) -> bool:
    """Return True if every existing structure keeps its setback from a new lot line."""
    required = max(setback_ft - _SETBACK_TOLERANCE_FT, 0.0)
    return all(
        not s.footprint.intersects(lot_line) and s.footprint.distance(lot_line) >= required
        for s in existing_structures
    )


def measure_frontage_width(lot: Polygon, frontage_direction: np.ndarray) -> float:
    """Lot extent in the direction of the frontage (i.e., width along the road)."""
    coords = np.array(lot.exterior.coords[:-1])  # drop closing point
    projections = coords @ frontage_direction
    return float(projections.max() - projections.min())


def has_buildable_envelope(
    lot: Polygon,
    zoning: ZoningRulesInput,
    existing_structures: list[StructureInput],
    min_house_footprint_sqft: float = 400.0,
) -> bool:
    """
    Return True if the lot has a buildable area >= min_house_footprint_sqft after
    applying a conservative uniform setback and removing existing structure exclusion zones.
    """
    min_setback = min(zoning.setback_front_ft, zoning.setback_side_ft, zoning.setback_rear_ft)
    buildable = lot.buffer(-min_setback)

    for structure in existing_structures:
        if lot.intersects(structure.footprint):
            exclusion = structure.footprint.buffer(min_setback)
            buildable = buildable.difference(exclusion)

    if buildable.is_empty:
        return False
    return buildable.area >= min_house_footprint_sqft

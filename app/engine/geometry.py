from __future__ import annotations

from collections.abc import Sequence
from enum import Enum, auto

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
SQFT_PER_ACRE = 43_560.0


class _LotLine(Enum):
    ROAD = auto()
    FACING_ROAD = auto()
    SIDE = auto()
    REAR = auto()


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


def setback_tolerances(existing_structures: list[StructureInput]) -> list[float]:
    """How far inside a setback a building may be, strictest first. The allowance is a last resort."""
    return [0.0, SETBACK_TOLERANCE_FT] if existing_structures else [0.0]


def measure_frontage_width(lot: Polygon, frontage_direction: np.ndarray) -> float:
    """Lot extent in the direction of the frontage (i.e., width along the road)."""
    coords = np.array(lot.exterior.coords[:-1])  # drop closing point
    projections = coords @ frontage_direction
    return float(projections.max() - projections.min())


def _lot_lines(
    lot: Polygon, frontage_edge: LineString, inward: np.ndarray
) -> list[tuple[_LotLine, LineString]]:
    """Classify each lot line by whether it lies on the road, or else by the way it faces."""
    ring = np.array(orient(lot).exterior.coords)
    lines = []
    for start, end in zip(ring, ring[1:], strict=False):
        dx, dy = end - start
        facing = np.array([dy, -dx]) @ inward / np.hypot(dx, dy)
        if frontage_edge.distance(Point((start + end) / 2)) < _ON_ROAD_TOLERANCE_FT:
            kind = _LotLine.ROAD
        elif facing < -_FACING_THRESHOLD:
            kind = _LotLine.FACING_ROAD
        elif facing > _FACING_THRESHOLD:
            kind = _LotLine.REAR
        else:
            kind = _LotLine.SIDE
        lines.append((kind, LineString([start, end])))
    return lines


def lot_depth(lot: Polygon, frontage_edge: LineString, inward: np.ndarray) -> float:
    """
    Average distance from the front lot line to the rear one, measured straight back from the road.

    The front line is the road, or the lines facing it when the lot does not reach it. A lot
    without a clear front or rear line, such as a triangle, gets its area divided by its width.
    """
    lines = _lot_lines(lot, frontage_edge, inward)

    def lines_of(kind: _LotLine) -> list[LineString]:
        return [line for line_kind, line in lines if line_kind is kind]

    front = lines_of(_LotLine.ROAD) or lines_of(_LotLine.FACING_ROAD)
    rear = lines_of(_LotLine.REAR)
    if not front or not rear:
        along = np.array([inward[1], -inward[0]])
        return lot.area / measure_frontage_width(lot, along)

    def average_position(group: list[LineString]) -> float:
        center = MultiLineString(group).centroid
        return float(np.array([center.x, center.y]) @ inward)

    return average_position(rear) - average_position(front)


def meets_min_depth(depth_ft: float, zoning: ZoningRulesInput) -> bool:
    return zoning.min_lot_depth_ft is None or meets_minimum(depth_ft, zoning.min_lot_depth_ft)


def max_lots_by_density(site: Polygon, zoning: ZoningRulesInput) -> int | None:
    """Most lots the density limit allows with one home on each, or None without a limit."""
    if zoning.max_density_units_per_acre is None:
        return None
    acres = (site.area + MEASUREMENT_TOLERANCE) / SQFT_PER_ACRE
    return int(acres * zoning.max_density_units_per_acre)


def _setbacks(zoning: ZoningRulesInput) -> dict[_LotLine, float]:
    """Lines on the road or facing it take the front setback, and lines facing away the rear."""
    return {
        _LotLine.ROAD: zoning.setback_front_ft,
        _LotLine.FACING_ROAD: zoning.setback_front_ft,
        _LotLine.REAR: zoning.setback_rear_ft,
        _LotLine.SIDE: zoning.setback_side_ft,
    }


def structures_by_lot(
    lots: list[Polygon], existing_structures: list[StructureInput]
) -> list[list[StructureInput]]:
    """The structures on each lot. One that spans lots belongs to the lot holding most of it."""
    on_lots: list[list[StructureInput]] = [[] for _ in lots]
    for structure in existing_structures:
        overlaps = [lot.intersection(structure.footprint).area for lot in lots]
        on_lots[overlaps.index(max(overlaps))].append(structure)
    return on_lots


def keeps_setbacks_to_new_lines(
    lot: Polygon,
    new_lines: BaseGeometry,
    structures_on_lot: list[StructureInput],
    zoning: ZoningRulesInput,
    frontage_edge: LineString,
    inward: np.ndarray,
    tolerance_ft: float,
) -> bool:
    """
    Return True if every building on the lot keeps its setback from the lot's new lines.

    Only new lines count, because a building may already be too close to the parcel's boundary.
    """
    setbacks = _setbacks(zoning)
    widest = max(setbacks.values()) - tolerance_ft
    footprints = [s.footprint for s in structures_on_lot]
    nearby = [f for f in footprints if f.distance(new_lines) < widest]
    if not nearby:
        return True
    return not any(
        footprint.distance(line) < setbacks[kind] - tolerance_ft
        for kind, line in _lot_lines(lot, frontage_edge, inward)
        if new_lines.distance(line.centroid) <= _SHARED_EDGE_TOLERANCE_FT
        for footprint in nearby
    )


def new_lines_clear_structures(
    lots: list[Polygon],
    new_lines: BaseGeometry,
    existing_structures: list[StructureInput],
    zoning: ZoningRulesInput,
    frontage_edge: LineString,
    inward: np.ndarray,
    tolerance_ft: float,
) -> bool:
    """
    Return True if no new line crosses a building or breaks a setback.

    Every lot faces the same road.
    """
    if any(s.footprint.intersects(new_lines) for s in existing_structures):
        return False
    return all(
        keeps_setbacks_to_new_lines(
            lot, new_lines, on_lot, zoning, frontage_edge, inward, tolerance_ft
        )
        for lot, on_lot in zip(lots, structures_by_lot(lots, existing_structures), strict=True)
    )


def buildable_area(
    lot: Polygon,
    zoning: ZoningRulesInput,
    frontage_edge: LineString,
    inward: np.ndarray,
    other_roads: Sequence[LineString] = (),
) -> BaseGeometry:
    """
    Part of the lot left after applying the front, side and rear setbacks.

    The front setback applies along every road, not only the one the lot faces.
    """
    setbacks = _setbacks(zoning)
    setback_lines: dict[float, list[LineString]] = {}
    for kind, line in _lot_lines(lot, frontage_edge, inward):
        on_other_road = any(
            road.distance(line.centroid) < _ON_ROAD_TOLERANCE_FT for road in other_roads
        )
        setback = zoning.setback_front_ft if on_other_road else setbacks[kind]
        setback_lines.setdefault(setback, []).append(line)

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

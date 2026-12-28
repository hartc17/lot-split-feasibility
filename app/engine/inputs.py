from collections.abc import Sequence
from math import atan2, degrees, pi, remainder

from shapely.geometry import LineString, Point, Polygon, shape

from app.engine.types import ParcelGeometryInput, StructureInput, ZoningRulesInput
from app.parsers.projection import project_geometry_to_feet, project_to_feet

_SLIVER_GAP_FT = 10.0
_STRAIGHT_RATIO = 0.95
_CORNER_DEG = 50.0
_CORNER_REACH_FT = 30.0  # a street corner turns within this distance, and a cul-de-sac does not


def extract_roads(polygon: Polygon, edge_indices: list[int]) -> list[LineString]:
    """
    The roads along the selected edges (0-indexed), longest first.

    Edges that follow each other are one road. A gap between them counts as part of it if it is short
    or the road runs straight through it.
    A sharp turn is a street corner, where another road starts.

    Raises ValueError if an index is out of range or the selection covers the whole boundary.
    """
    ring = polygon.exterior.coords
    edges = [LineString(pair) for pair in zip(ring, ring[1:], strict=False)]
    selected = set(edge_indices)
    for index in sorted(selected):
        if not 0 <= index < len(edges):
            raise ValueError(
                f"edge_index {index} is out of range for a polygon with {len(edges)} edges"
            )
    for gap in _runs([i not in selected for i in range(len(edges))]):
        if len(gap) == len(edges):
            continue
        around = [(gap[0] - 1) % len(edges), *gap, (gap[-1] + 1) % len(edges)]
        if sum(edges[i].length for i in gap) <= _SLIVER_GAP_FT or _is_straight(
            _join_edges(ring, around)
        ):
            selected.update(gap)
    if len(selected) == len(edges):
        raise ValueError("Road frontage cannot be the entire parcel boundary")

    roads = []
    for run in _runs([i in selected for i in range(len(edges))]):
        roads.extend(_split_at_corners(_join_edges(ring, run)))
    if not any(road.length for road in roads):
        raise ValueError("The road side has no length")
    return sorted(roads, key=lambda road: road.length, reverse=True)


def _join_edges(ring: Sequence[tuple[float, ...]], run: list[int]) -> LineString:
    return LineString([ring[run[0]], *(ring[i + 1] for i in run)])


def _is_straight(road: LineString) -> bool:
    ends_apart = Point(road.coords[0]).distance(Point(road.coords[-1]))
    return ends_apart >= _STRAIGHT_RATIO * road.length and len(_split_at_corners(road)) == 1


def _runs(flags: list[bool]) -> list[list[int]]:
    """Groups of neighboring True positions on a ring, which may pass through its start."""
    if all(flags):
        return [list(range(len(flags)))]
    start = flags.index(False)
    runs: list[list[int]] = [[]]
    for step in range(1, len(flags) + 1):
        i = (start + step) % len(flags)
        if flags[i]:
            runs[-1].append(i)
        elif runs[-1]:
            runs.append([])
    return sorted(run for run in runs if run)


def _split_at_corners(road: LineString) -> list[LineString]:
    coords = list(road.coords)
    turns = [_turn_deg(road, Point(point)) for point in coords[1:-1]]
    if not turns or max(turns) < _CORNER_DEG:
        return [road]
    corner = turns.index(max(turns)) + 1
    return [
        *_split_at_corners(LineString(coords[: corner + 1])),
        *_split_at_corners(LineString(coords[corner:])),
    ]


def _turn_deg(road: LineString, point: Point) -> float:
    """How much the road turns around a point, measured far enough out to see a rounded corner."""
    at = road.project(point)
    before = road.interpolate(max(at - _CORNER_REACH_FT, 0))
    after = road.interpolate(min(at + _CORNER_REACH_FT, road.length))
    turn = atan2(after.y - point.y, after.x - point.x) - atan2(
        point.y - before.y, point.x - before.x
    )
    return abs(degrees(remainder(turn, 2 * pi)))


def build_parcel_geometry_input(
    polygon_4326: Polygon,
    frontage_edge_indices: list[int],
    zoning_district_code: str | None = None,
) -> ParcelGeometryInput:
    """Project a WGS84 polygon to feet and find the roads along the user-selected edges."""
    poly_ft = project_to_feet(polygon_4326)
    frontage_edge, *other_roads = extract_roads(poly_ft, frontage_edge_indices)

    return ParcelGeometryInput(
        boundary=poly_ft,
        frontage_edge=frontage_edge,
        other_roads=other_roads,
        zoning_district_code=zoning_district_code,
    )


def structures_from_geojson(footprints: list[dict] | None, crs: str) -> list[StructureInput]:
    """Read WGS84 GeoJSON footprints and project them to feet in the given local CRS.
    Raises ValueError for one that cannot be read, because skipping it would hide a building."""
    structures = []
    for footprint in footprints or []:
        try:
            geometry = shape(footprint)
        except Exception as exc:
            raise ValueError("A building footprint is not valid GeoJSON.") from exc
        if geometry.geom_type not in ("Polygon", "MultiPolygon"):
            raise ValueError("A building footprint is not a polygon.")
        structures.append(StructureInput(footprint=project_geometry_to_feet(geometry, crs)))
    return structures


def build_zoning_rules_input(data: dict) -> ZoningRulesInput:
    """Construct ZoningRulesInput from a user-submitted dict.
    Raises ValueError if required fields are missing or out of range. Setbacks may be zero."""
    required = [
        "min_lot_area_sqft",
        "min_lot_width_ft",
        "setback_front_ft",
        "setback_side_ft",
        "setback_rear_ft",
        "minor_subdivision_threshold",
    ]
    missing = [k for k in required if k not in data]
    if missing:
        raise ValueError(f"Missing required zoning fields: {missing}")

    non_positive = [k for k in required if data[k] <= 0 and not k.startswith("setback_")]
    if non_positive:
        raise ValueError(f"Zoning fields must be positive: {non_positive}")
    negative = [k for k in required if data[k] < 0]
    if negative:
        raise ValueError(f"Zoning fields must not be negative: {negative}")

    return ZoningRulesInput(
        min_lot_area_sqft=float(data["min_lot_area_sqft"]),
        min_lot_width_ft=float(data["min_lot_width_ft"]),
        setback_front_ft=float(data["setback_front_ft"]),
        setback_side_ft=float(data["setback_side_ft"]),
        setback_rear_ft=float(data["setback_rear_ft"]),
        requires_public_road_frontage=bool(data.get("requires_public_road_frontage", True)),
        allows_flag_lots=bool(data.get("allows_flag_lots", False)),
        minor_subdivision_threshold=int(data["minor_subdivision_threshold"]),
        min_lot_depth_ft=data.get("min_lot_depth_ft"),
        max_density_units_per_acre=data.get("max_density_units_per_acre"),
        flag_lot_min_access_strip_ft=data.get("flag_lot_min_access_strip_ft"),
        max_lot_coverage_pct=data.get("max_lot_coverage_pct"),
    )

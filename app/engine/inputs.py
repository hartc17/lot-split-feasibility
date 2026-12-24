from shapely.geometry import LineString, Polygon

from app.engine.types import ParcelGeometryInput, StructureInput, ZoningRulesInput
from app.parsers.projection import project_to_feet


def extract_edges(polygon: Polygon, edge_indices: list[int]) -> LineString:
    """Merge exterior edges into a single LineString (0-indexed).

    Accepts any non-empty set of indices and fills the gaps between them, so callers can pass
    the visible endpoints of a curved/multi-segment road edge without needing to enumerate
    micro-segments. The fill takes the shortest way round the boundary that covers the
    selection, which may run through the ring's arbitrary start vertex.

    Raises ValueError if any index is out of range or the selection covers the whole boundary.
    """
    coords = list(polygon.exterior.coords)[:-1]
    num_edges = len(coords)
    selected = sorted(set(edge_indices))
    for idx in selected:
        if not (0 <= idx < num_edges):
            raise ValueError(
                f"edge_index {idx} is out of range for a polygon with {num_edges} edges"
            )
    if len(selected) == num_edges:
        raise ValueError("Road frontage cannot be the entire parcel boundary")

    def path_between(first: int, last: int) -> LineString:
        edge_count = (last - first) % num_edges + 1
        return LineString([coords[(first + i) % num_edges] for i in range(edge_count + 1)])

    # Each candidate starts at one selected edge and ends at the previous one, going round.
    candidates = [path_between(first, selected[i - 1]) for i, first in enumerate(selected)]
    return min(candidates, key=lambda path: path.length)


def extract_edge(polygon: Polygon, edge_index: int) -> LineString:
    """Single-edge convenience wrapper around extract_edges."""
    return extract_edges(polygon, [edge_index])


def build_parcel_geometry_input(
    polygon_4326: Polygon,
    frontage_edge_indices: list[int],
    zoning_district_code: str | None = None,
) -> ParcelGeometryInput:
    """Project WGS84 polygon to feet, merge the user-selected edges into a single
    frontage LineString, and return a ParcelGeometryInput ready for calculate_subdivision_scenarios()."""
    poly_ft = project_to_feet(polygon_4326)
    frontage_edge = extract_edges(poly_ft, frontage_edge_indices)

    return ParcelGeometryInput(
        boundary=poly_ft,
        frontage_edge=frontage_edge,
        zoning_district_code=zoning_district_code,
    )


def project_footprints_to_feet(
    footprints_4326: list[Polygon],
    utm_epsg: str,
) -> list[StructureInput]:
    """Project WGS84 footprint polygons to the given UTM zone (in feet)."""
    from pyproj import Transformer
    from shapely.ops import transform

    _M_TO_FT = 3.28083989501
    to_utm = Transformer.from_crs("EPSG:4326", utm_epsg, always_xy=True)

    result: list[StructureInput] = []
    for poly in footprints_4326:
        poly_m = transform(to_utm.transform, poly)
        exterior_ft = [(x * _M_TO_FT, y * _M_TO_FT) for x, y in poly_m.exterior.coords]
        interiors_ft = [
            [(x * _M_TO_FT, y * _M_TO_FT) for x, y in ring.coords] for ring in poly_m.interiors
        ]
        result.append(StructureInput(footprint=Polygon(exterior_ft, interiors_ft)))
    return result


def build_zoning_rules_input(data: dict) -> ZoningRulesInput:
    """Construct ZoningRulesInput from a user-submitted dict.
    Raises ValueError if required fields are missing or non-positive."""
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

    non_positive = [k for k in required if data.get(k, 0) <= 0]
    if non_positive:
        raise ValueError(f"Zoning fields must be positive: {non_positive}")

    return ZoningRulesInput(
        min_lot_area_sqft=float(data["min_lot_area_sqft"]),
        min_lot_width_ft=float(data["min_lot_width_ft"]),
        setback_front_ft=float(data["setback_front_ft"]),
        setback_side_ft=float(data["setback_side_ft"]),
        setback_rear_ft=float(data["setback_rear_ft"]),
        requires_public_road_frontage=bool(data.get("requires_public_road_frontage", True)),
        allows_flag_lots=bool(data.get("allows_flag_lots", False)),
        minor_subdivision_threshold=int(data["minor_subdivision_threshold"]),
        flag_lot_min_access_strip_ft=data.get("flag_lot_min_access_strip_ft"),
        max_lot_coverage_pct=data.get("max_lot_coverage_pct"),
    )

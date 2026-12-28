from __future__ import annotations

import numpy as np
from shapely.geometry import LineString, MultiPolygon, Polygon
from shapely.ops import split as shapely_split

from app.engine.constraints import exposure_flags, remove_blocked_land
from app.engine.geometry import (
    SETBACK_TOLERANCE_FT,
    buildable_area,
    frontage_length,
    has_buildable_envelope,
    interior_normal,
    lot_depth,
    max_lots_by_density,
    measure_frontage_width,
    meets_min_depth,
    meets_minimum,
)
from app.engine.types import (
    ConstraintInput,
    ConstraintSeverity,
    ManualLotResult,
    ManualSplitResult,
    ParcelGeometryInput,
    RiskCategory,
    RiskFlag,
    StructureInput,
    ZoningRulesInput,
)

_SLIVER_SQFT = 10.0
_EXTEND_FT = 100_000.0  # extend split lines so they always cross the parcel boundary


def _extend_line(line: LineString) -> LineString:
    """Extend a LineString outward in both endpoint directions."""
    coords = list(line.coords)
    p1, p2 = np.array(coords[0]), np.array(coords[-1])
    direction = p2 - p1
    length = np.linalg.norm(direction)
    if length < 1e-10:
        return line
    u = direction / length
    return LineString([tuple(p1 - u * _EXTEND_FT), tuple(p2 + u * _EXTEND_FT)])


def _apply_split(polygons: list[Polygon], split_line: LineString) -> list[Polygon]:
    """Apply one split line to every polygon in the list; return all resulting pieces."""
    result: list[Polygon] = []
    extended = _extend_line(split_line)
    for poly in polygons:
        try:
            pieces = shapely_split(poly, extended)
        except Exception:
            result.append(poly)
            continue
        geoms = list(pieces.geoms) if hasattr(pieces, "geoms") else [pieces]
        for g in geoms:
            if isinstance(g, MultiPolygon):
                result.extend(p for p in g.geoms if p.area >= _SLIVER_SQFT)
            elif isinstance(g, Polygon) and g.area >= _SLIVER_SQFT:
                result.append(g)
    return result or polygons


def evaluate_manual_split(
    parcel: ParcelGeometryInput,
    split_lines: list[LineString],
    zoning: ZoningRulesInput,
    existing_structures: list[StructureInput] | None = None,
    constraints: list[ConstraintInput] | None = None,
) -> ManualSplitResult:
    """Evaluate user-defined split lines against zoning rules.

    split_lines must be in the same projected CRS as parcel.boundary (US survey feet).
    Returns per-lot compliance data and overall viability flags.
    """
    structures = existing_structures or []
    constraints = constraints or []
    footprints = [s.footprint for s in structures]

    polygons: list[Polygon] = [parcel.boundary]
    for line in split_lines:
        polygons = _apply_split(polygons, line)

    coords = list(parcel.frontage_edge.coords)
    p1, p2 = np.array(coords[0]), np.array(coords[-1])
    u_norm = (p2 - p1) / np.linalg.norm(p2 - p1)
    depth_dir = interior_normal(parcel.frontage_edge, parcel.boundary)

    min_road_frontage = zoning.min_road_frontage_ft or zoning.min_lot_width_ft

    lots: list[ManualLotResult] = []
    for poly in polygons:
        area = poly.area
        buildable = remove_blocked_land(
            buildable_area(poly, zoning, parcel.frontage_edge, depth_dir), constraints
        )
        frontage_ft = frontage_length(poly, parcel.frontage_edge)
        width = float(measure_frontage_width(poly, u_norm))
        depth = lot_depth(poly, parcel.frontage_edge, depth_dir)
        has_frontage = frontage_ft > 0.5
        meets_frontage = not zoning.requires_public_road_frontage or meets_minimum(
            frontage_ft, min_road_frontage
        )
        in_lot = [fp for fp in footprints if poly.contains(fp.centroid)]
        coverage_sqft = sum(fp.area for fp in in_lot)
        coverage_pct = coverage_sqft / area if area > 0 else 0.0

        lots.append(
            ManualLotResult(
                geometry=poly,
                area_sqft=area,
                area_acres=area / 43560.0,
                frontage_ft=frontage_ft,
                buildable_width_ft=width,
                buildable_depth_ft=depth,
                has_direct_frontage=has_frontage,
                meets_min_lot_size=meets_minimum(area, zoning.min_lot_area_sqft),
                meets_min_frontage=meets_frontage,
                meets_min_depth=meets_min_depth(depth, zoning),
                has_buildable_envelope=has_buildable_envelope(poly, buildable, structures),
                existing_coverage_sqft=coverage_sqft,
                existing_coverage_pct=coverage_pct,
            )
        )

    flags: list[RiskFlag] = []
    has_crossing = False
    has_proximity = False

    # The cut runs right across the parcel, however short the line was drawn.
    cuts = [_extend_line(line).intersection(parcel.boundary) for line in split_lines]
    for cut in cuts:
        for fp in footprints:
            if cut.intersects(fp):
                has_crossing = True
            elif not has_proximity:
                dist = fp.distance(cut)
                if dist < zoning.setback_side_ft - SETBACK_TOLERANCE_FT:
                    has_proximity = True

    if has_crossing:
        flags.append(
            RiskFlag(
                category=RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE,
                severity=ConstraintSeverity.BLOCKING,
                message="A split line passes through an existing structure.",
            )
        )
    if has_proximity and not has_crossing:
        flags.append(
            RiskFlag(
                category=RiskCategory.EXISTING_STRUCTURE_SETBACK_VIOLATION,
                severity=ConstraintSeverity.SIGNIFICANT,
                message=(
                    f"An existing structure is within the required {zoning.setback_side_ft:.0f} ft "
                    "side setback of the split line."
                ),
            )
        )
    if any(not lot.meets_min_lot_size for lot in lots):
        flags.append(
            RiskFlag(
                category=RiskCategory.ZONING_AREA_SHORTFALL,
                severity=ConstraintSeverity.SIGNIFICANT,
                message="One or more sections fall below the minimum lot area.",
            )
        )
    if any(lot.has_direct_frontage and not lot.meets_min_frontage for lot in lots):
        flags.append(
            RiskFlag(
                category=RiskCategory.ZONING_FRONTAGE_SHORTFALL,
                severity=ConstraintSeverity.SIGNIFICANT,
                message="One or more sections have insufficient road frontage.",
            )
        )
    if any(not lot.has_direct_frontage for lot in lots):
        flags.append(
            RiskFlag(
                category=RiskCategory.INSUFFICIENT_ROAD_ACCESS,
                severity=ConstraintSeverity.SIGNIFICANT,
                message="One or more sections have no direct road frontage.",
            )
        )

    if any(not lot.meets_min_depth for lot in lots):
        flags.append(
            RiskFlag(
                category=RiskCategory.ZONING_DEPTH_SHORTFALL,
                severity=ConstraintSeverity.SIGNIFICANT,
                message="One or more sections are shallower than the minimum lot depth.",
            )
        )
    density_limit = max_lots_by_density(parcel.boundary, zoning)
    is_too_dense = density_limit is not None and len(lots) > density_limit
    if is_too_dense:
        flags.append(
            RiskFlag(
                category=RiskCategory.ZONING_DENSITY_EXCEEDED,
                severity=ConstraintSeverity.SIGNIFICANT,
                message="There are more sections than the homes per acre allow.",
            )
        )

    flags.extend(exposure_flags([lot.geometry for lot in lots], "Section", constraints))

    all_viable = not (has_crossing or has_proximity or is_too_dense) and all(
        lot.meets_min_lot_size
        and lot.meets_min_frontage
        and lot.meets_min_depth
        and lot.has_buildable_envelope
        for lot in lots
    )
    return ManualSplitResult(lots=lots, all_lots_viable=all_viable, flags=flags)

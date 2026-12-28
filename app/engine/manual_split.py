from __future__ import annotations

import numpy as np
from shapely.geometry import LineString, MultiPolygon, Polygon
from shapely.geometry.base import BaseGeometry
from shapely.ops import split as shapely_split
from shapely.ops import unary_union

from app.engine.constraints import exposure_flags, remove_blocked_land
from app.engine.geometry import (
    SETBACK_TOLERANCE_FT,
    SQFT_PER_ACRE,
    buildable_area,
    frontage_length,
    has_buildable_envelope,
    interior_normal,
    keeps_setbacks_to_new_lines,
    lot_depth,
    max_lots_by_density,
    measure_frontage_width,
    meets_min_depth,
    meets_minimum,
    structures_by_lot,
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


def _judge_lot(
    lot: Polygon,
    cuts: BaseGeometry,
    structures_on_lot: list[StructureInput],
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    structures: list[StructureInput],
    constraints: list[ConstraintInput],
) -> tuple[ManualLotResult, bool]:
    """
    Measure a lot, and tell whether its buildings keep their setbacks to the cuts.

    The lot faces the road it fits best, or else the one it has most frontage on.
    """
    roads = [parcel.frontage_edge, *parcel.other_roads]
    options = [
        (
            _judge_lot_along(
                lot,
                road,
                [r for r in roads if r is not road],
                parcel,
                zoning,
                structures,
                constraints,
            ),
            keeps_setbacks_to_new_lines(
                lot,
                cuts,
                structures_on_lot,
                zoning,
                road,
                interior_normal(road, parcel.boundary),
                SETBACK_TOLERANCE_FT,
            ),
        )
        for road in roads
    ]
    return max(
        options,
        key=lambda option: (
            option[0].is_viable and option[1],
            option[0].is_viable,
            option[0].frontage_ft,
        ),
    )


def _judge_lot_along(
    lot: Polygon,
    road: LineString,
    other_roads: list[LineString],
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    structures: list[StructureInput],
    constraints: list[ConstraintInput],
) -> ManualLotResult:
    inward = interior_normal(road, parcel.boundary)
    along = np.array([inward[1], -inward[0]])
    buildable = remove_blocked_land(
        buildable_area(lot, zoning, road, inward, other_roads), constraints
    )
    frontage_ft = frontage_length(lot, road)
    depth = lot_depth(lot, road, inward)
    coverage_sqft = sum(s.footprint.area for s in structures if lot.contains(s.footprint.centroid))
    return ManualLotResult(
        geometry=lot,
        area_sqft=lot.area,
        area_acres=lot.area / SQFT_PER_ACRE,
        frontage_ft=frontage_ft,
        buildable_width_ft=measure_frontage_width(lot, along),
        buildable_depth_ft=depth,
        has_direct_frontage=frontage_ft > 0.5,
        meets_min_lot_size=meets_minimum(lot.area, zoning.min_lot_area_sqft),
        meets_min_frontage=not zoning.requires_public_road_frontage
        or meets_minimum(frontage_ft, zoning.min_road_frontage_ft or zoning.min_lot_width_ft),
        meets_min_depth=meets_min_depth(depth, zoning),
        has_buildable_envelope=has_buildable_envelope(lot, buildable, structures),
        existing_coverage_sqft=coverage_sqft,
        existing_coverage_pct=coverage_sqft / lot.area,
    )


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

    polygons: list[Polygon] = [parcel.boundary]
    has_miss = False
    for line in split_lines:
        pieces = _apply_split(polygons, line)
        has_miss = has_miss or len(pieces) == len(polygons)
        polygons = pieces

    # The cut runs right across the parcel, however short the line was drawn.
    cuts = unary_union([_extend_line(line) for line in split_lines]).intersection(parcel.boundary)
    judged = [
        _judge_lot(poly, cuts, on_lot, parcel, zoning, structures, constraints)
        for poly, on_lot in zip(polygons, structures_by_lot(polygons, structures), strict=True)
    ]
    lots = [lot for lot, _ in judged]

    flags: list[RiskFlag] = []
    has_crossing = any(s.footprint.intersects(cuts) for s in structures)
    has_proximity = not has_crossing and not all(keeps for _, keeps in judged)

    if has_miss:
        flags.append(
            RiskFlag(
                category=RiskCategory.SPLIT_LINE_MISSES_PARCEL,
                severity=ConstraintSeverity.SIGNIFICANT,
                message="A split line does not cut the parcel into more pieces.",
            )
        )
    if has_crossing:
        flags.append(
            RiskFlag(
                category=RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE,
                severity=ConstraintSeverity.BLOCKING,
                message="A split line passes through an existing structure.",
            )
        )
    if has_proximity:
        flags.append(
            RiskFlag(
                category=RiskCategory.EXISTING_STRUCTURE_SETBACK_VIOLATION,
                severity=ConstraintSeverity.SIGNIFICANT,
                message="An existing structure is closer to a split line than its setback allows.",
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

    all_viable = (
        len(lots) > 1
        and not (has_crossing or has_proximity or is_too_dense)
        and all(lot.is_viable for lot in lots)
    )
    return ManualSplitResult(lots=lots, all_lots_viable=all_viable, flags=flags)

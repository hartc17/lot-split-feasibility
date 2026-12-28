from __future__ import annotations

from collections.abc import Sequence

import numpy as np
from shapely.geometry import MultiLineString, Polygon, box

from app.engine.constraints import remove_blocked_land
from app.engine.frame import LOCAL_INWARD
from app.engine.geometry import (
    as_single_lot,
    buildable_area,
    frontage_length,
    has_buildable_envelope,
    lot_depth,
    meets_min_depth,
    meets_minimum,
    new_lines_clear_structures,
    setback_tolerances,
)
from app.engine.types import (
    ConstraintInput,
    LotLayoutType,
    LotResult,
    ParcelGeometryInput,
    ScenarioResult,
    StructureInput,
    SubdivisionReviewTier,
    ZoningRulesInput,
)

MAX_STRIPS = 6
_MAX_CUT_CANDIDATES = 200


def _build_lot_result(
    lot: Polygon,
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    existing_structures: list[StructureInput],
    constraints: Sequence[ConstraintInput],
) -> LotResult:
    frontage_edge = parcel.frontage_edge
    min_x, _, max_x, _ = lot.bounds
    depth = lot_depth(lot, frontage_edge, LOCAL_INWARD)
    strip_frontage = frontage_length(lot, frontage_edge)
    buildable = remove_blocked_land(
        buildable_area(lot, zoning, frontage_edge, LOCAL_INWARD, parcel.other_roads), constraints
    )
    min_road_frontage = zoning.min_road_frontage_ft or zoning.min_lot_width_ft

    return LotResult(
        geometry=lot,
        area_sqft=lot.area,
        frontage_ft=strip_frontage,
        buildable_width_ft=max_x - min_x,
        buildable_depth_ft=depth,
        has_direct_frontage=True,
        meets_min_lot_size=meets_minimum(lot.area, zoning.min_lot_area_sqft),
        meets_min_frontage=meets_minimum(strip_frontage, min_road_frontage),
        meets_min_depth=meets_min_depth(depth, zoning),
        has_buildable_envelope=has_buildable_envelope(lot, buildable, existing_structures),
        buildable_area=buildable,
    )


def _classify_tier(num_lots: int, zoning: ZoningRulesInput) -> SubdivisionReviewTier:
    if num_lots <= zoning.minor_subdivision_threshold:
        return SubdivisionReviewTier.ADMINISTRATIVE_MINOR
    return SubdivisionReviewTier.PLANNING_COMMISSION_MAJOR


def _min_strip_width(zoning: ZoningRulesInput) -> float:
    return max(zoning.min_road_frontage_ft or 0, zoning.min_lot_width_ft)


def _try_cuts(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    existing_structures: list[StructureInput],
    constraints: Sequence[ConstraintInput],
    cut_offsets: list[float],
    layout_type: LotLayoutType,
    tolerance_ft: float,
) -> ScenarioResult | None:
    """
    Cut the parcel perpendicular to the road at each offset along the frontage.
    Returns None unless every resulting lot is a valid, contiguous lot.
    The parcel must be in the FrontageFrame local frame.
    """
    min_x, min_y, max_x, max_y = parcel.boundary.bounds
    cut_xs = [parcel.frontage_edge.interpolate(offset).x for offset in cut_offsets]
    edges = [min_x, *cut_xs, max_x]
    if any(right <= left for left, right in zip(edges, edges[1:], strict=False)):
        return None

    lots = [
        as_single_lot(parcel.boundary.intersection(box(left, min_y, right, max_y)))
        for left, right in zip(edges, edges[1:], strict=False)
    ]
    if None in lots:
        return None
    cuts = MultiLineString([[(x, min_y), (x, max_y)] for x in cut_xs])
    if not new_lines_clear_structures(
        lots,
        cuts.intersection(parcel.boundary),
        existing_structures,
        zoning,
        parcel.frontage_edge,
        LOCAL_INWARD,
        tolerance_ft,
    ):
        return None

    lot_results = []
    for lot in lots:
        result = _build_lot_result(lot, parcel, zoning, existing_structures, constraints)
        if not (
            result.meets_min_lot_size
            and result.meets_min_frontage
            and result.meets_min_depth
            and result.has_buildable_envelope
        ):
            return None
        lot_results.append(result)

    return ScenarioResult(
        lot_layout_type=layout_type,
        resulting_lots=lot_results,
        num_resulting_lots=len(lot_results),
        requires_variance=False,
        requires_rezone=False,
        requires_flag_lot_provision=False,
        subdivision_review_tier=_classify_tier(len(lot_results), zoning),
    )


def run_simple_halve(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    existing_structures: list[StructureInput],
    constraints: Sequence[ConstraintInput] = (),
) -> list[ScenarioResult]:
    """
    Try a 2-lot side-by-side split, preferring equal frontage and otherwise the valid
    split closest to it. Returns 0 or 1 ScenarioResult.
    """
    frontage = parcel.frontage_edge.length
    min_width = _min_strip_width(zoning)
    if not meets_minimum(frontage, 2 * min_width):
        return []

    midpoint = frontage / 2
    span = max(frontage - 2 * min_width, 0.0)
    num_candidates = min(_MAX_CUT_CANDIDATES, int(span) + 2)
    candidates = np.linspace(min_width, frontage - min_width, num_candidates)
    cuts = [(midpoint, LotLayoutType.SIMPLE_HALVE)] + [
        (float(offset), LotLayoutType.UNEVEN_SPLIT)
        for offset in sorted(candidates, key=lambda t: abs(t - midpoint))
    ]
    for tolerance_ft in setback_tolerances(existing_structures):
        for offset, layout_type in cuts:
            scenario = _try_cuts(
                parcel,
                zoning,
                existing_structures,
                constraints,
                [offset],
                layout_type,
                tolerance_ft,
            )
            if scenario:
                return [scenario]
    return []


def run_frontage_strip(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    existing_structures: list[StructureInput],
    constraints: Sequence[ConstraintInput] = (),
    max_lots: int = MAX_STRIPS,
) -> list[ScenarioResult]:
    """Try a 2-lot split plus 3..max_lots equal-frontage strips. Returns all valid scenarios."""
    results = run_simple_halve(parcel, zoning, existing_structures, constraints)
    frontage = parcel.frontage_edge.length

    for n in range(3, max_lots + 1):
        strip_width = frontage / n
        if not meets_minimum(strip_width, _min_strip_width(zoning)):
            break
        scenario = _try_cuts(
            parcel,
            zoning,
            existing_structures,
            constraints,
            [strip_width * i for i in range(1, n)],
            LotLayoutType.FRONTAGE_STRIP,
            max(setback_tolerances(existing_structures)),
        )
        if scenario:
            results.append(scenario)
    return results

from __future__ import annotations

from itertools import product

import numpy as np
from shapely.geometry import LineString, Polygon, box

from app.engine.frame import LOCAL_INWARD
from app.engine.geometry import (
    as_single_lot,
    buildable_area,
    clears_structures,
    frontage_length,
    has_buildable_envelope,
    meets_minimum,
    structure_clearances,
)
from app.engine.types import (
    LotLayoutType,
    LotResult,
    ParcelGeometryInput,
    ScenarioResult,
    StructureInput,
    SubdivisionReviewTier,
    ZoningRulesInput,
)

_MAX_DEPTH_CANDIDATES = 100
_STRIP_TOLERANCE_FT = 0.5


def _classify_tier(num_lots: int, zoning: ZoningRulesInput) -> SubdivisionReviewTier:
    if num_lots <= zoning.minor_subdivision_threshold:
        return SubdivisionReviewTier.ADMINISTRATIVE_MINOR
    return SubdivisionReviewTier.PLANNING_COMMISSION_MAJOR


def _strip_stays_open(rear_lot: Polygon, frontage_edge: LineString, strip_width: float) -> bool:
    """
    Return True if a corridor strip_width wide runs unbroken from the road to the rear lot body.

    Shrinking the lot by half the strip width erases anything narrower, so a pinched strip
    leaves the body cut off from the road.
    """
    half_width = strip_width / 2
    core = rear_lot.buffer(-(half_width - _STRIP_TOLERANCE_FT))
    if core.is_empty:
        return False
    parts = getattr(core, "geoms", [core])
    body = max(parts, key=lambda part: part.area)
    return body.distance(frontage_edge) <= half_width


def _try_layout(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    existing_structures: list[StructureInput],
    front_left: float,
    front_right: float,
    split_depth: float,
    strip_width: float,
    clearance_ft: float,
) -> ScenarioResult | None:
    """Evaluate one front-lot rectangle; everything else becomes the rear flag lot."""
    min_x, min_y, max_x, max_y = parcel.boundary.bounds
    front_box = box(front_left, min_y, front_right, split_depth)
    front_lot = as_single_lot(parcel.boundary.intersection(front_box))
    rear_lot = as_single_lot(parcel.boundary.difference(front_box))
    if front_lot is None or rear_lot is None:
        return None

    new_lot_line = front_lot.boundary.intersection(rear_lot.boundary)
    if not clears_structures(new_lot_line, existing_structures, clearance_ft):
        return None
    if not _strip_stays_open(rear_lot, parcel.frontage_edge, strip_width):
        return None

    min_road_frontage = zoning.min_road_frontage_ft or zoning.min_lot_width_ft
    lots = []
    for lot, required_frontage, is_front in (
        (front_lot, min_road_frontage, True),
        (rear_lot, strip_width - _STRIP_TOLERANCE_FT, False),
    ):
        lot_min_x, lot_min_y, lot_max_x, lot_max_y = lot.bounds
        frontage = frontage_length(lot, parcel.frontage_edge)
        buildable = buildable_area(lot, zoning, parcel.frontage_edge, LOCAL_INWARD)
        result = LotResult(
            geometry=lot,
            area_sqft=lot.area,
            frontage_ft=frontage,
            buildable_width_ft=lot_max_x - lot_min_x,
            buildable_depth_ft=lot_max_y - (lot_min_y if is_front else split_depth),
            has_direct_frontage=is_front,
            meets_min_lot_size=meets_minimum(lot.area, zoning.min_lot_area_sqft),
            meets_min_frontage=meets_minimum(frontage, required_frontage),
            has_buildable_envelope=has_buildable_envelope(lot, buildable, existing_structures),
            buildable_area=buildable,
        )
        if not (
            result.meets_min_lot_size
            and result.meets_min_frontage
            and result.has_buildable_envelope
        ):
            return None
        lots.append(result)

    return ScenarioResult(
        lot_layout_type=LotLayoutType.FLAG_LOT,
        resulting_lots=lots,
        num_resulting_lots=2,
        requires_variance=False,
        requires_rezone=False,
        requires_flag_lot_provision=True,
        subdivision_review_tier=_classify_tier(2, zoning),
    )


def run_flag_lot(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    existing_structures: list[StructureInput],
) -> list[ScenarioResult]:
    """
    Try a 2-lot flag lot split: a conventional front lot, and a rear lot reached by an
    access strip running along one side of it.

    Tries the strip on either side, using the shallowest front lot that works so the rear
    lot is as large as possible. The parcel must be in the FrontageFrame local frame.
    Returns 0 or 1 ScenarioResult.
    """
    if not zoning.allows_flag_lots or zoning.flag_lot_min_access_strip_ft is None:
        return []

    left = parcel.frontage_edge.coords[0][0]
    right = parcel.frontage_edge.coords[-1][0]
    strip_width = float(zoning.flag_lot_min_access_strip_ft)
    front_width = right - left - strip_width
    if not meets_minimum(front_width, zoning.min_lot_width_ft):
        return []

    min_depth = zoning.min_lot_area_sqft / front_width
    max_depth = parcel.boundary.bounds[3]
    if min_depth >= max_depth:
        return []

    num_candidates = min(_MAX_DEPTH_CANDIDATES, int(max_depth - min_depth) + 2)
    depths = np.linspace(min_depth, max_depth, num_candidates)
    for clearance_ft, depth, front_left in product(
        structure_clearances(zoning, existing_structures), depths, (left, left + strip_width)
    ):
        scenario = _try_layout(
            parcel,
            zoning,
            existing_structures,
            front_left,
            front_left + front_width,
            float(depth),
            strip_width,
            clearance_ft,
        )
        if scenario:
            return [scenario]
    return []

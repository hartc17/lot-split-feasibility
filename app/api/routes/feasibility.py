from __future__ import annotations

from fastapi import APIRouter, HTTPException
from shapely.geometry import mapping

from app.adapters.flood_zones import find_flood_zones
from app.api.flooding import flood_constraints, flood_zone_info
from app.api.routes.split import build_manual_split_evaluation
from app.api.schemas import (
    FeasibilityRequest,
    FeasibilityResponse,
    FeasibilityScore,
    FlagInfo,
    ProposedLot,
    ScenarioSummary,
    SubScoreDetail,
)
from app.api.zoning import describe_for_results, is_in_doubt
from app.engine.calculator import calculate_subdivision_scenarios
from app.engine.inputs import (
    build_parcel_geometry_input,
    build_zoning_rules_input,
    structures_from_geojson,
)
from app.engine.types import LotResult, RiskFlag
from app.parsers.geojson import parse_geojson
from app.parsers.projection import get_utm_epsg, unproject_from_feet
from app.scoring.scoring import score_result, unchecked_risks

router = APIRouter(tags=["feasibility"])


def _flag_info(flag: RiskFlag) -> FlagInfo:
    return FlagInfo(
        category=flag.category.value, severity=flag.severity.value, message=flag.message
    )


def _proposed_lot(lot: LotResult, utm_epsg: str) -> ProposedLot:
    buildable = None
    if not lot.buildable_area.is_empty:
        buildable = mapping(unproject_from_feet(lot.buildable_area, utm_epsg))
    return ProposedLot(
        geometry=mapping(unproject_from_feet(lot.geometry, utm_epsg)),
        buildable_area=buildable,
        area_sqft=round(lot.area_sqft, 1),
        frontage_ft=round(lot.frontage_ft, 1),
        width_ft=round(lot.buildable_width_ft, 1),
        depth_ft=round(lot.buildable_depth_ft, 1),
        has_direct_frontage=lot.has_direct_frontage,
        existing_coverage_pct=round(lot.existing_coverage_pct, 4),
    )


@router.post("", response_model=FeasibilityResponse)
def run_feasibility(body: FeasibilityRequest) -> FeasibilityResponse:
    try:
        polygon_4326 = parse_geojson(body.geometry)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid geometry: {exc}") from exc

    try:
        parcel_input = build_parcel_geometry_input(
            polygon_4326,
            body.frontage_edge_indices,
            zoning_district_code=body.zoning.district_code or None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    zoning_dict = body.zoning.model_dump()
    try:
        zoning_input = build_zoning_rules_input(zoning_dict)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    utm_epsg = get_utm_epsg(polygon_4326.centroid.x, polygon_4326.centroid.y)
    try:
        existing_structures = structures_from_geojson(body.existing_footprints, utm_epsg)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    flood = find_flood_zones(polygon_4326)
    constraints = flood_constraints(flood, utm_epsg)

    result = calculate_subdivision_scenarios(
        parcel=parcel_input,
        zoning=zoning_input,
        constraints=constraints,
        existing_structures=existing_structures,
    )

    zoning = describe_for_results(body.zoning_context)
    fscore = score_result(result, rules_in_doubt=is_in_doubt(zoning))

    scenarios = [
        ScenarioSummary(
            num_resulting_lots=s.num_resulting_lots,
            lot_layout_type=s.lot_layout_type.value,
            requires_variance=s.requires_variance,
            requires_rezone=s.requires_rezone,
            requires_flag_lot_provision=s.requires_flag_lot_provision,
            subdivision_review_tier=s.subdivision_review_tier.value,
            risk_flags=[_flag_info(f) for f in s.risk_flags],
            lots=[_proposed_lot(lot, utm_epsg) for lot in s.resulting_lots],
        )
        for s in result.scenarios
    ]

    manual_split = None
    if body.split_lines:
        try:
            manual_split = build_manual_split_evaluation(
                polygon_4326,
                body.frontage_edge_indices,
                zoning_dict,
                body.split_lines,
                existing_structures=existing_structures,
                constraints=constraints,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    return FeasibilityResponse(
        status="complete",
        max_theoretical_lots=result.max_theoretical_lots,
        scenarios=scenarios,
        disqualifying_flags=[_flag_info(f) for f in result.disqualifying_flags],
        flood_zones=flood_zone_info(flood),
        zoning=zoning,
        not_checked=unchecked_risks(
            buildings_checked=body.existing_footprints is not None,
            flood_zones_checked=flood.checked,
            overlays_checked=zoning is not None,
        ),
        data_gap=result.data_gap,
        score=FeasibilityScore(
            overall=fscore.overall,
            recommendation=fscore.recommendation.value,
            sub_scores={
                k: SubScoreDetail(
                    score=v.score,
                    weight=v.weight,
                    explanation=v.explanation,
                )
                for k, v in fscore.sub_scores.items()
            },
        ),
        manual_split=manual_split,
    )

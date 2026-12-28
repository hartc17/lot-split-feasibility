from __future__ import annotations

from dataclasses import replace

from app.engine.constraints import CONSTRAINT_RISK_CATEGORY, blocking, flag_constraints
from app.engine.eligibility import check_eligibility
from app.engine.frame import FrontageFrame
from app.engine.geometry import MEASUREMENT_TOLERANCE, max_lots_by_density
from app.engine.strategies.flag_lot import run_flag_lot
from app.engine.strategies.simple_halve import MAX_STRIPS, run_frontage_strip
from app.engine.types import (
    ConstraintInput,
    ConstraintSeverity,
    ParcelGeometryInput,
    RiskCategory,
    RiskFlag,
    ScenarioResult,
    StructureInput,
    SubdivisionFeasibilityResult,
    ZoningRulesInput,
)


def _apply_existing_coverage(
    scenarios: list[ScenarioResult],
    existing_structures: list[StructureInput],
    zoning: ZoningRulesInput,
) -> None:
    """Compute existing building coverage per lot and flag excess. Mutates scenarios in place."""
    footprints = [s.footprint for s in existing_structures]
    for scenario in scenarios:
        for lot in scenario.resulting_lots:
            lot.existing_coverage_sqft = sum(
                fp.area for fp in footprints if lot.geometry.contains(fp.centroid)
            )
            lot.existing_coverage_pct = lot.existing_coverage_sqft / lot.area_sqft

            if (
                zoning.max_lot_coverage_pct is not None
                and lot.existing_coverage_pct > zoning.max_lot_coverage_pct
            ):
                scenario.risk_flags.append(
                    RiskFlag(
                        category=RiskCategory.EXISTING_COVERAGE_EXCEEDS_MAXIMUM,
                        severity=ConstraintSeverity.SIGNIFICANT,
                        message=(
                            f"Existing lot coverage ({lot.existing_coverage_pct:.0%}) "
                            f"exceeds the zoning maximum ({zoning.max_lot_coverage_pct:.0%})."
                        ),
                    )
                )


def _generate_scenarios(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    existing_structures: list[StructureInput],
    constraints: list[ConstraintInput],
) -> list[ScenarioResult]:
    density_limit = max_lots_by_density(parcel.boundary, zoning)
    most_strips = MAX_STRIPS if density_limit is None else min(MAX_STRIPS, density_limit)
    return [
        *run_frontage_strip(parcel, zoning, existing_structures, constraints, most_strips),
        *run_flag_lot(parcel, zoning, existing_structures, constraints),
    ]


def _largest(constraints: list[ConstraintInput], parcel: ParcelGeometryInput) -> ConstraintInput:
    return max(constraints, key=lambda c: c.geometry.intersection(parcel.boundary).area)


def _max_theoretical_lots(parcel: ParcelGeometryInput, zoning: ZoningRulesInput) -> int:
    by_area = int((parcel.boundary.area + MEASUREMENT_TOLERANCE) // zoning.min_lot_area_sqft)
    by_density = max_lots_by_density(parcel.boundary, zoning)
    return by_area if by_density is None else min(by_area, by_density)


def _rank_scenarios(scenarios: list[ScenarioResult]) -> list[ScenarioResult]:
    """Rank: fewer variances first, simpler process first, fewer risk flags first."""
    return sorted(
        scenarios,
        key=lambda s: (
            s.requires_variance,
            s.requires_rezone,
            s.requires_flag_lot_provision,
            len(s.risk_flags),
            s.num_resulting_lots,
        ),
    )


def _check_flag_lot_would_help(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    flags: list[RiskFlag],
) -> None:
    """
    If a flag lot split would be geometrically plausible but flag lots aren't allowed,
    append a REQUIRES_FLAG_LOT_PROVISION_NOT_ALLOWED flag. Mutates flags in place.
    """
    frontage = parcel.frontage_edge.length
    if frontage < 2 * zoning.min_lot_width_ft:
        flags.append(
            RiskFlag(
                category=RiskCategory.REQUIRES_FLAG_LOT_PROVISION_NOT_ALLOWED,
                severity=ConstraintSeverity.BLOCKING,
                message=(
                    f"This parcel's frontage ({frontage:.0f} ft) is too narrow for a "
                    f"side-by-side split (requires {2 * zoning.min_lot_width_ft:.0f} ft). "
                    "A flag lot arrangement could provide access to a rear lot, but flag "
                    "lots are not allowed by the zoning rules you entered."
                ),
            )
        )


def calculate_subdivision_scenarios(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    constraints: list[ConstraintInput],
    existing_structures: list[StructureInput],
) -> SubdivisionFeasibilityResult:
    """
    Core feasibility engine. Pure function — no I/O, no DB access.
    All inputs must be pre-populated by the calling adapter/orchestration layer.

    On a parcel with several roads, the lots all face the one that fits the most of them.
    """
    roads = [parcel.frontage_edge, *parcel.other_roads]
    results = [
        _calculate_along_one_road(
            replace(parcel, frontage_edge=road, other_roads=[r for r in roads if r is not road]),
            zoning,
            constraints,
            existing_structures,
        )
        for road in roads
    ]
    return max(results, key=_most_lots)


def _most_lots(result: SubdivisionFeasibilityResult) -> tuple[int, bool]:
    """Between layouts with as many lots, prefers one that needs no flag lot."""
    return max(
        ((s.num_resulting_lots, not s.requires_flag_lot_provision) for s in result.scenarios),
        default=(0, False),
    )


def _calculate_along_one_road(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
    constraints: list[ConstraintInput],
    existing_structures: list[StructureInput],
) -> SubdivisionFeasibilityResult:
    # Step 1: Eligibility gate
    disqualifying_flags = check_eligibility(parcel, zoning)

    # DATA_GAP or MULTI_DISTRICT: can't proceed
    if any(
        f.category in (RiskCategory.DATA_GAP, RiskCategory.MULTI_DISTRICT_PARCEL)
        for f in disqualifying_flags
    ):
        return SubdivisionFeasibilityResult(
            max_theoretical_lots=0,
            scenarios=[],
            disqualifying_flags=disqualifying_flags,
            data_gap=any(f.category == RiskCategory.DATA_GAP for f in disqualifying_flags),
        )

    # Area shortfall or density limit: surface flags, no scenarios
    if disqualifying_flags:
        max_lots = _max_theoretical_lots(parcel, zoning)
        if not zoning.allows_flag_lots:
            _check_flag_lot_would_help(parcel, zoning, disqualifying_flags)
        return SubdivisionFeasibilityResult(
            max_theoretical_lots=max_lots,
            scenarios=[],
            disqualifying_flags=disqualifying_flags,
            data_gap=False,
        )

    # Step 2: Max theoretical lots
    max_lots = _max_theoretical_lots(parcel, zoning)

    # Step 3: Generate candidate scenarios
    frame = FrontageFrame.from_parcel(parcel)
    parcel = frame.localize_parcel(parcel)
    structures = [
        s
        for s in frame.localize_structures(existing_structures)
        if s.footprint.intersects(parcel.boundary)
    ]
    constraints = frame.localize_constraints(constraints)
    scenarios = _generate_scenarios(parcel, zoning, structures, constraints)

    if (
        not scenarios
        and blocking(constraints)
        and _generate_scenarios(parcel, zoning, structures, [])
    ):
        cause = _largest(blocking(constraints), parcel)
        disqualifying_flags.append(
            RiskFlag(
                category=CONSTRAINT_RISK_CATEGORY.get(cause.constraint_type, RiskCategory.DATA_GAP),
                severity=ConstraintSeverity.BLOCKING,
                message=(
                    "Every way to split this parcel leaves a lot with no room to build, "
                    f"because of {cause.label}."
                ),
            )
        )
    elif not scenarios and structures and _generate_scenarios(parcel, zoning, [], constraints):
        disqualifying_flags.append(
            RiskFlag(
                category=RiskCategory.EXISTING_STRUCTURE_CONFLICT,
                severity=ConstraintSeverity.BLOCKING,
                message=(
                    "This parcel could be split if it were vacant, but every valid lot line "
                    "would cross an existing structure, break its setback, or leave a lot "
                    "with no room to build. Removing or relocating a structure may be required."
                ),
            )
        )
    elif (
        not scenarios
        and structures
        and blocking(constraints)
        and _generate_scenarios(parcel, zoning, [], [])
    ):
        cause = _largest(blocking(constraints), parcel)
        disqualifying_flags.append(
            RiskFlag(
                category=RiskCategory.EXISTING_STRUCTURE_CONFLICT,
                severity=ConstraintSeverity.BLOCKING,
                message=(
                    "Every way to split this parcel is blocked by its existing structures, "
                    f"and also by {cause.label}."
                ),
            )
        )
    elif (
        not scenarios
        and zoning.min_lot_depth_ft is not None
        and _generate_scenarios(
            parcel, replace(zoning, min_lot_depth_ft=None), structures, constraints
        )
    ):
        disqualifying_flags.append(
            RiskFlag(
                category=RiskCategory.ZONING_DEPTH_SHORTFALL,
                severity=ConstraintSeverity.BLOCKING,
                message=(
                    f"Each lot must be at least {zoning.min_lot_depth_ft:g} ft deep, and every "
                    "split that meets the other rules leaves a lot shallower than that."
                ),
            )
        )
    elif not scenarios and not zoning.allows_flag_lots:
        _check_flag_lot_would_help(parcel, zoning, disqualifying_flags)

    _apply_existing_coverage(scenarios, structures, zoning)

    # Step 4: Warn about constraints on each lot
    scenarios = flag_constraints(scenarios, constraints)
    scenarios = [frame.restore_scenario(s) for s in scenarios]

    # Step 5: Rank
    scenarios = _rank_scenarios(scenarios)

    return SubdivisionFeasibilityResult(
        max_theoretical_lots=max_lots,
        scenarios=scenarios,
        disqualifying_flags=disqualifying_flags,
        data_gap=False,
    )

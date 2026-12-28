from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from app.engine.types import (
    ConstraintSeverity,
    RiskCategory,
    SubdivisionFeasibilityResult,
    SubdivisionReviewTier,
)


class Recommendation(StrEnum):
    PURSUE = "PURSUE"
    PURSUE_WITH_CAUTION = "PURSUE_WITH_CAUTION"
    UNLIKELY = "UNLIKELY"
    NOT_FEASIBLE = "NOT_FEASIBLE"


@dataclass
class SubScore:
    score: int  # 0–100
    weight: float  # contribution weight (sums to 1.0 across all sub-scores)
    explanation: str  # one sentence shown in the report


@dataclass
class FeasibilityScore:
    overall: int
    recommendation: Recommendation
    sub_scores: dict[str, SubScore]


# ── Weights ────────────────────────────────────────────────────────────────────
_W_ZONING = 0.40
_W_BUILDABILITY = 0.30
_W_ACCESS = 0.15
_W_PROCESS = 0.15


class UncheckedRisk(StrEnum):
    """Common deal-breakers this screening does not look at, so users know to check them."""

    EXISTING_BUILDINGS = "EXISTING_BUILDINGS"
    FLOOD_ZONES = "FLOOD_ZONES"
    WETLANDS = "WETLANDS"
    STEEP_SLOPES = "STEEP_SLOPES"
    SEWER_AND_SEPTIC = "SEWER_AND_SEPTIC"
    ZONING_OVERLAYS = "ZONING_OVERLAYS"
    EASEMENTS = "EASEMENTS"
    MARKET_VALUE = "MARKET_VALUE"


def unchecked_risks(
    *, buildings_checked: bool, flood_zones_checked: bool, overlays_checked: bool = False
) -> list[UncheckedRisk]:
    checked = {
        UncheckedRisk.EXISTING_BUILDINGS: buildings_checked,
        UncheckedRisk.FLOOD_ZONES: flood_zones_checked,
        UncheckedRisk.ZONING_OVERLAYS: overlays_checked,
    }
    return [risk for risk in UncheckedRisk if not checked.get(risk, False)]


def score_result(
    result: SubdivisionFeasibilityResult, *, rules_in_doubt: bool = False
) -> FeasibilityScore:
    """`rules_in_doubt` says this property is known to have rules beyond the ones entered."""
    zoning_s, zoning_exp = _zoning_score(result)
    buildability_s, build_exp = _buildability_score(result)
    access_s, access_exp = _access_score(result)
    process_s, process_exp = _process_score(result)

    overall = round(
        zoning_s * _W_ZONING
        + buildability_s * _W_BUILDABILITY
        + access_s * _W_ACCESS
        + process_s * _W_PROCESS
    )

    recommendation = _recommend(result, overall, rules_in_doubt)

    return FeasibilityScore(
        overall=overall,
        recommendation=recommendation,
        sub_scores={
            "zoning_compliance": SubScore(zoning_s, _W_ZONING, zoning_exp),
            "physical_buildability": SubScore(buildability_s, _W_BUILDABILITY, build_exp),
            "access_utility": SubScore(access_s, _W_ACCESS, access_exp),
            "process_complexity": SubScore(process_s, _W_PROCESS, process_exp),
        },
    )


# ── Sub-score functions ────────────────────────────────────────────────────────


def _zoning_score(result: SubdivisionFeasibilityResult) -> tuple[int, str]:
    if result.data_gap:
        return 0, "Zoning district not identified, so we cannot evaluate dimensional compliance."

    disq = _flag_categories(result.disqualifying_flags)

    if RiskCategory.ZONING_AREA_SHORTFALL in disq:
        return 5, "Parcel area is too small to split without a variance."

    if not result.scenarios:
        return 10, "No split passed every check."

    primary = result.scenarios[0]
    score = 100
    reasons: list[str] = []

    if primary.requires_rezone:
        score -= 50
        reasons.append("a rezone")
    if primary.requires_variance:
        score -= 30
        reasons.append("a variance")
    if primary.requires_flag_lot_provision:
        score -= 15
        reasons.append("flag lots to be allowed")

    score = max(0, score)
    if reasons:
        return score, f"The best split needs: {', '.join(reasons)}."
    return score, "The best split meets every zoning rule you entered, with no variance."


def _buildability_score(result: SubdivisionFeasibilityResult) -> tuple[int, str]:
    if result.data_gap:
        return (
            50,
            "Environmental constraint data unavailable, so the score is neutral pending review.",
        )

    if not result.scenarios:
        return 0, "No valid split found, so there are no lots to evaluate."

    flags = result.disqualifying_flags + result.scenarios[0].risk_flags
    cats = _flag_categories(flags)

    score = 100
    reasons: list[str] = []

    if RiskCategory.FLOOD_ZONE_EXPOSURE in cats:
        severities = {f.severity for f in flags if f.category is RiskCategory.FLOOD_ZONE_EXPOSURE}
        if severities <= {ConstraintSeverity.MINOR, ConstraintSeverity.INFORMATIONAL}:
            score -= 10
            reasons.append("moderate-risk flood zone")
        else:
            score -= 40
            reasons.append("high-risk flood zone")
    if RiskCategory.WETLAND_EXPOSURE in cats:
        score -= 30
        reasons.append("wetland exposure")
    if RiskCategory.STEEP_SLOPE in cats:
        score -= 20
        reasons.append("steep slope")
    if RiskCategory.EXISTING_STRUCTURE_CONFLICT in cats:
        score -= 30
        reasons.append("existing structure conflict")
    if RiskCategory.SPLIT_LINE_CROSSES_STRUCTURE in cats:
        score = 0
        reasons.append("split line bisects an existing structure")
    if RiskCategory.EXISTING_STRUCTURE_SETBACK_VIOLATION in cats:
        score -= 30
        reasons.append("existing structure setback violation")
    if RiskCategory.EXISTING_COVERAGE_EXCEEDS_MAXIMUM in cats:
        score -= 15
        reasons.append("existing coverage exceeds maximum")
    if RiskCategory.NO_FOOTPRINT_DATA in cats:
        score -= 5
        reasons.append("building footprint data unavailable")

    score = max(0, score)
    if reasons:
        return score, f"Site concerns: {', '.join(reasons)}."
    return score, "Every lot has room to build within the required setbacks."


def _access_score(result: SubdivisionFeasibilityResult) -> tuple[int, str]:
    if not result.scenarios:
        return 0, "No valid split found, so there are no lots to evaluate."

    cats = _flag_categories(result.disqualifying_flags + result.scenarios[0].risk_flags)

    score = 100
    reasons: list[str] = []

    if RiskCategory.INSUFFICIENT_ROAD_ACCESS in cats:
        score -= 50
        reasons.append("insufficient road access")
    if RiskCategory.NO_PUBLIC_SEWER_ACCESS in cats:
        score -= 20
        reasons.append("no public sewer access")
    if RiskCategory.SEPTIC_SUITABILITY_UNKNOWN_OR_POOR in cats:
        score -= 15
        reasons.append("septic suitability unknown or poor")

    # Flag-lot-only path is a mild access concern
    if result.scenarios and all(s.requires_flag_lot_provision for s in result.scenarios):
        score -= 10
        reasons.append("flag lot access only")

    score = max(0, score)
    if reasons:
        return score, f"Access concerns: {', '.join(reasons)}."
    return score, "Every lot reaches the road edge you selected."


def _process_score(result: SubdivisionFeasibilityResult) -> tuple[int, str]:
    if not result.scenarios:
        return 0, "No valid split found, so there is no review process to rate."

    primary = result.scenarios[0]
    if primary.subdivision_review_tier == SubdivisionReviewTier.ADMINISTRATIVE_MINOR:
        return (
            100,
            "Few enough lots for staff approval, with no planning commission review or public hearing.",
        )
    return (
        50,
        "Needs planning commission review, with a public hearing and a longer approval timeline.",
    )


# ── Recommendation ─────────────────────────────────────────────────────────────


def _recommend(
    result: SubdivisionFeasibilityResult, overall: int, rules_in_doubt: bool = False
) -> Recommendation:
    if result.data_gap:
        return Recommendation.UNLIKELY

    has_disqualifying = bool(result.disqualifying_flags)

    if has_disqualifying or not result.scenarios or overall < 30:
        return Recommendation.NOT_FEASIBLE
    # The score is an average, so one serious risk can hide behind good marks elsewhere.
    has_serious_risk = any(
        f.severity in (ConstraintSeverity.BLOCKING, ConstraintSeverity.SIGNIFICANT)
        for f in result.scenarios[0].risk_flags
    )
    if overall >= 70 and not has_serious_risk and not rules_in_doubt:
        return Recommendation.PURSUE
    if overall >= 50:
        return Recommendation.PURSUE_WITH_CAUTION
    return Recommendation.UNLIKELY


# ── Helpers ────────────────────────────────────────────────────────────────────


def _flag_categories(flags) -> set[RiskCategory]:
    return {f.category for f in flags}

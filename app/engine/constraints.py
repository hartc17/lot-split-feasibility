from __future__ import annotations

from collections.abc import Iterable
from dataclasses import replace

from shapely.geometry import Polygon
from shapely.geometry.base import BaseGeometry

from app.engine.types import (
    ConstraintInput,
    ConstraintSeverity,
    ConstraintType,
    RiskCategory,
    RiskFlag,
    ScenarioResult,
)

_NEGLIGIBLE_SQFT = 10.0

CONSTRAINT_RISK_CATEGORY = {
    ConstraintType.FLOOD_ZONE: RiskCategory.FLOOD_ZONE_EXPOSURE,
    ConstraintType.WETLAND: RiskCategory.WETLAND_EXPOSURE,
    ConstraintType.STEEP_SLOPE: RiskCategory.STEEP_SLOPE,
    ConstraintType.SOIL_LIMITATION: RiskCategory.SEPTIC_SUITABILITY_UNKNOWN_OR_POOR,
}


def blocking(constraints: Iterable[ConstraintInput]) -> list[ConstraintInput]:
    return [c for c in constraints if c.severity is ConstraintSeverity.BLOCKING]


def remove_blocked_land(
    buildable: BaseGeometry, constraints: Iterable[ConstraintInput]
) -> BaseGeometry:
    """Take land where nothing can be built out of a lot's buildable area."""
    for constraint in blocking(constraints):
        buildable = buildable.difference(constraint.geometry)
    return buildable


def exposure_flags(
    lots: list[Polygon], lot_word: str, constraints: list[ConstraintInput]
) -> list[RiskFlag]:
    """Describe which lots each constraint touches, and how much of them it covers."""
    flags = []
    for constraint in constraints:
        affected = []
        for number, lot in enumerate(lots, start=1):
            overlap_sqft = lot.intersection(constraint.geometry).area
            if overlap_sqft >= _NEGLIGIBLE_SQFT:
                share = overlap_sqft / lot.area
                amount = f"{share:.0%}" if share >= 0.01 else "under 1%"
                affected.append(f"{lot_word} {number} ({amount})")
        if affected:
            flags.append(
                RiskFlag(
                    category=CONSTRAINT_RISK_CATEGORY.get(
                        constraint.constraint_type, RiskCategory.DATA_GAP
                    ),
                    severity=constraint.severity,
                    message=f"In {constraint.label}: {', '.join(affected)}.",
                )
            )
    return flags


def flag_constraints(
    scenarios: list[ScenarioResult], constraints: list[ConstraintInput]
) -> list[ScenarioResult]:
    """Say which lots each constraint touches. The strategies already kept room to build."""
    return [
        replace(
            scenario,
            risk_flags=[
                *scenario.risk_flags,
                *exposure_flags(
                    [lot.geometry for lot in scenario.resulting_lots], "Lot", constraints
                ),
            ],
        )
        for scenario in scenarios
    ]

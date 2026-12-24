from __future__ import annotations

from dataclasses import replace

from shapely.geometry import Polygon
from shapely.geometry.base import BaseGeometry

from app.engine.geometry import has_buildable_envelope
from app.engine.types import (
    ConstraintInput,
    ConstraintSeverity,
    ConstraintType,
    RiskCategory,
    RiskFlag,
    ScenarioResult,
    StructureInput,
)

_NEGLIGIBLE_SQFT = 10.0

CONSTRAINT_RISK_CATEGORY = {
    ConstraintType.FLOOD_ZONE: RiskCategory.FLOOD_ZONE_EXPOSURE,
    ConstraintType.WETLAND: RiskCategory.WETLAND_EXPOSURE,
    ConstraintType.STEEP_SLOPE: RiskCategory.STEEP_SLOPE,
    ConstraintType.SOIL_LIMITATION: RiskCategory.SEPTIC_SUITABILITY_UNKNOWN_OR_POOR,
}


def blocking(constraints: list[ConstraintInput]) -> list[ConstraintInput]:
    return [c for c in constraints if c.severity is ConstraintSeverity.BLOCKING]


def remove_blocked_land(
    buildable: BaseGeometry, constraints: list[ConstraintInput]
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


def apply_constraints(
    scenarios: list[ScenarioResult],
    constraints: list[ConstraintInput],
    existing_structures: list[StructureInput],
) -> list[ScenarioResult]:
    """Flag affected lots, and drop scenarios that leave a lot with nowhere to build."""
    surviving = []
    for scenario in scenarios:
        lots = [
            replace(lot, buildable_area=remove_blocked_land(lot.buildable_area, constraints))
            for lot in scenario.resulting_lots
        ]
        if not all(
            has_buildable_envelope(lot.geometry, lot.buildable_area, existing_structures)
            for lot in lots
        ):
            continue
        flags = exposure_flags([lot.geometry for lot in lots], "Lot", constraints)
        surviving.append(
            replace(scenario, resulting_lots=lots, risk_flags=[*scenario.risk_flags, *flags])
        )
    return surviving

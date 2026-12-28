from __future__ import annotations

from app.engine.geometry import SQFT_PER_ACRE, max_lots_by_density, meets_minimum
from app.engine.types import (
    ConstraintSeverity,
    ParcelGeometryInput,
    RiskCategory,
    RiskFlag,
    ZoningRulesInput,
)


def check_eligibility(
    parcel: ParcelGeometryInput,
    zoning: ZoningRulesInput,
) -> list[RiskFlag]:
    """
    Run fast-fail eligibility checks. Returns a list of disqualifying RiskFlags.
    An empty list means the parcel passed all checks.
    """
    flags: list[RiskFlag] = []

    # 1. Parcel straddles two zoning districts
    if parcel.multi_district:
        flags.append(
            RiskFlag(
                category=RiskCategory.MULTI_DISTRICT_PARCEL,
                severity=ConstraintSeverity.BLOCKING,
                message=(
                    "This parcel appears to straddle two zoning districts. "
                    "Automated analysis cannot determine which district's rules apply. "
                    "Manual review by a land-use professional is required."
                ),
            )
        )
        return flags

    # 2. Too few homes per acre allowed for any 2-lot split
    max_lots = max_lots_by_density(parcel.boundary, zoning)
    if max_lots is not None and max_lots < 2:
        homes = zoning.max_density_units_per_acre
        flags.append(
            RiskFlag(
                category=RiskCategory.ZONING_DENSITY_EXCEEDED,
                severity=ConstraintSeverity.BLOCKING,
                message=(
                    f"The zoning allows {homes:g} home{'' if homes == 1 else 's'} per acre, so "
                    f"two lots need at least {2 / homes:.2f} acres. "
                    f"This parcel is {parcel.boundary.area / SQFT_PER_ACRE:.2f} acres."
                ),
            )
        )

    # 3. Area too small for any 2-lot split
    parcel_area = parcel.boundary.area
    required_area = 2 * zoning.min_lot_area_sqft
    if not meets_minimum(parcel_area, required_area):
        flags.append(
            RiskFlag(
                category=RiskCategory.ZONING_AREA_SHORTFALL,
                severity=ConstraintSeverity.BLOCKING,
                message=(
                    f"A 2-lot split requires at least {required_area:,.0f} sq ft "
                    f"(2 × {zoning.min_lot_area_sqft:,.0f} sq ft minimum lot size). "
                    f"This parcel is {parcel_area:,.0f} sq ft, "
                    f"{required_area - parcel_area:,.0f} sq ft short. "
                    "A variance would be required for any subdivision."
                ),
            )
        )

    return flags

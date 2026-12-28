"""add zoning sources, with Raleigh as the first

Revision ID: f1b6d8e4a730
Revises: e8a3c5d7f621
Create Date: 2026-12-28

"""

import datetime
import uuid

import geoalchemy2
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision = "f1b6d8e4a730"
down_revision = "e8a3c5d7f621"
branch_labels = None
depends_on = None

_RALEIGH = uuid.UUID("5b0f3f0e-6f43-4c55-9f0a-3a1d1c6f5500")
_MAPS = "https://maps.raleighnc.gov/arcgis/rest/services/Planning"
_UDO = "https://udo.raleighnc.gov"
_CHECKED_ON = datetime.date(2026, 12, 28)

_WATERSHED = (
    "Limits how much of each lot can be paved or built on, and protects land along streams."
)
_HIGHWAY = "Lots next to the highway need a wider planted yard along it."
_HISTORIC = "New buildings need historic design approval, which can require larger setbacks."


def _overlay(name: str, section: str, effect: str, *, changes_rules: bool = False) -> dict:
    return {
        "name": name,
        "effect": effect,
        "url": f"{_UDO}/{section}",
        "changes_rules": changes_rules,
    }


# Layer 11, residential parking, is left out because it only sets where cars can park.
_OVERLAYS = {
    "0": _overlay(
        "Airport Overlay",
        "sec-521-airport-overlay-district-aod",
        "New homes are not allowed here.",
        changes_rules=True,
    ),
    "1": _overlay(
        "Metro-Park Overlay",
        "sec-522-metro-park-overlay-district-mpod",
        "Nothing can be built within 32 ft of the park.",
    ),
    "2": _overlay(
        "Urban Watershed Protection Overlay",
        "sec-523-urban-watershed-protection-overlay-district-uwpod",
        _WATERSHED,
    ),
    "3": _overlay(
        "Falls Watershed Protection Overlay",
        "sec-524-falls-watershed-protection-overlay-district-fwpod",
        _WATERSHED,
    ),
    "4": _overlay(
        "Swift Creek Watershed Protection Overlay",
        "sec-525-swift-creek-watershed-protection-overlay-district-swpod",
        _WATERSHED,
    ),
    "5": _overlay(
        "Special Highway Overlay 1", "sec-531-special-highway-overlay-districts-shod", _HIGHWAY
    ),
    "6": _overlay(
        "Special Highway Overlay 2", "sec-531-special-highway-overlay-districts-shod", _HIGHWAY
    ),
    "7": _overlay(
        "General Historic Overlay", "sec-541-general-historic-overlay-district-hod-g", _HISTORIC
    ),
    "8": _overlay(
        "Streetside Historic Overlay",
        "sec-542-streetside-historic-overlay-district-hod-s",
        _HISTORIC,
    ),
    "9": _overlay(
        "Neighborhood Conservation Overlay",
        "sec-543-neighborhood-conservation-district-ncod",
        "This neighborhood can have its own lot size, width and setbacks.",
        changes_rules=True,
    ),
    "10": _overlay(
        "Transit Overlay",
        "sec-551-transit-overlay-district-tod",
        "Mixed-use lot rules replace the district's own.",
        changes_rules=True,
    ),
}

_INFILL = (
    "On an older street, the front setback may have to match the neighboring houses (Sec. 2.2.7)."
)
_FLAG_LOTS = "Flag lots are only for tiny houses, with sizes of their own (Sec. 2.6.4)."


def _district(
    code: str, area: int, width: int, depth: int, front: int, side: int, rear: int
) -> dict:
    """One column of the detached house table in UDO Sec. 2.2.1."""
    has_infill_rules = code in ("R-4", "R-6", "R-10")
    return {
        "id": uuid.uuid5(_RALEIGH, code),
        "jurisdiction_id": _RALEIGH,
        "code": code,
        "name": f"Residential-{code.removeprefix('R-')}",
        "min_lot_area_sqft": area,
        "min_lot_width_ft": width,
        "min_lot_depth_ft": depth,
        "max_density_units_per_acre": 1.0 if code == "R-1" else None,
        "setback_front_ft": front,
        "setback_side_ft": side,
        "setback_side_corner_ft": front,
        "setback_rear_ft": rear,
        "requires_public_road_frontage": True,
        "allows_flag_lots": False,
        "source_ordinance_section": "Raleigh UDO Sec. 2.2.1, detached house",
        "source_url": f"{_UDO}/sec-221-detached-house",
        "last_verified_date": _CHECKED_ON,
        "notes": f"{_INFILL}\n{_FLAG_LOTS}" if has_infill_rules else None,
    }


def upgrade() -> None:
    op.add_column("zoning_districts", sa.Column("source_url", sa.Text()))
    op.create_unique_constraint(
        "uq_zoning_districts_code", "zoning_districts", ["jurisdiction_id", "code"]
    )
    sources = op.create_table(
        "zoning_sources",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "jurisdiction_id",
            UUID(as_uuid=True),
            sa.ForeignKey("jurisdictions.id"),
            nullable=False,
            unique=True,
        ),
        sa.Column("districts_url", sa.Text(), nullable=False),
        sa.Column("field_map", JSONB(), nullable=False),
        sa.Column("overlays_url", sa.Text(), nullable=False),
        sa.Column("overlay_name_field", sa.Text(), nullable=False),
        sa.Column("overlays", JSONB(), nullable=False),
        sa.Column("terms_url", sa.Text(), nullable=False),
        sa.Column(
            "coverage",
            geoalchemy2.Geometry("POLYGON", srid=4326, spatial_index=False),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_zoning_sources_coverage", "zoning_sources", ["coverage"], postgresql_using="gist"
    )

    metadata = sa.MetaData()
    jurisdictions = sa.Table("jurisdictions", metadata, autoload_with=op.get_bind())
    districts = sa.Table("zoning_districts", metadata, autoload_with=op.get_bind())
    op.bulk_insert(
        jurisdictions,
        [
            {
                "id": _RALEIGH,
                "name": "Raleigh",
                "state": "NC",
                "jurisdiction_type": "CITY",
                "fips_code": "3755000",
                "zoning_ordinance_url": _UDO,
                "minor_subdivision_threshold": 6,
                "minor_subdivision_process_notes": (
                    "City staff review subdivisions. Up to six lots on an existing local street can "
                    "use the quicker minor process (Sec. 10.2.5)."
                ),
            }
        ],
    )
    op.bulk_insert(
        districts,
        [
            _district("R-1", 40_000, 100, 100, 20, 10, 30),
            _district("R-2", 20_000, 80, 100, 20, 10, 30),
            _district("R-4", 10_000, 65, 100, 20, 10, 30),
            _district("R-6", 6_000, 50, 80, 10, 5, 20),
            _district("R-10", 4_000, 45, 60, 10, 5, 20),
        ],
    )
    op.bulk_insert(
        sources,
        [
            {
                "jurisdiction_id": _RALEIGH,
                "districts_url": f"{_MAPS}/Zoning/MapServer/0",
                "field_map": {
                    "code": "ZONE_TYPE",
                    "label": "ZONING",
                    "conditional": "CONDITIONAL",
                    "conditions_url": "COND_LINK",
                },
                "overlays_url": f"{_MAPS}/Overlays/MapServer",
                "overlay_name_field": "Overlay Name",
                "overlays": _OVERLAYS,
                "terms_url": "https://www.arcgis.com/home/item.html?id=bb2f2ffd28194394ae1a636483d647bc",
                # The extent of the city's layer. Places inside it but outside the city have no district.
                "coverage": (
                    "SRID=4326;POLYGON ((-78.83 35.69, -78.46 35.69, -78.46 35.98, "
                    "-78.83 35.98, -78.83 35.69))"
                ),
            }
        ],
    )


def downgrade() -> None:
    op.drop_table("zoning_sources")
    op.execute(f"DELETE FROM zoning_districts WHERE jurisdiction_id = '{_RALEIGH}'")
    op.execute(f"DELETE FROM jurisdictions WHERE id = '{_RALEIGH}'")
    op.drop_constraint("uq_zoning_districts_code", "zoning_districts")
    op.drop_column("zoning_districts", "source_url")

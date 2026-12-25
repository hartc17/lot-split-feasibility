"""add parcel sources

Revision ID: e8a3c5d7f621
Revises: d7f2b9c3e415
Create Date: 2026-12-24

"""

import geoalchemy2
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "e8a3c5d7f621"
down_revision = "d7f2b9c3e415"
branch_labels = None
depends_on = None

# The Census state boundary, simplified and widened by about a mile so it cuts nothing off.
_NORTH_CAROLINA = (
    "POLYGON ((-82.791 36.016, -82.635 36.089, -82.563 36.039, -82.594 35.996, -82.561 35.975, "
    "-82.475 36.023, -82.423 36.099, -82.293 36.156, -82.252 36.152, -82.216 36.183, -82.138 "
    "36.174, -82.116 36.124, -82.042 36.144, -81.922 36.317, -81.789 36.385, -81.739 36.357, "
    "-81.768 36.419, -81.718 36.479, -81.729 36.54, -81.688 36.608, -80.294 36.564, -75.782 "
    "36.571, -75.69 36.253, -75.419 35.755, -75.382 35.543, -75.453 35.198, -75.513 35.148, "
    "-75.594 35.162, -75.8 35.097, -76.022 34.983, -76.302 34.761, -76.51 34.514, -76.584 "
    "34.525, -76.628 34.601, -76.696 34.623, -76.902 34.612, -77.154 34.55, -77.505 34.365, "
    "-77.677 34.232, -77.769 34.115, -77.874 33.874, -77.877 33.777, -77.951 33.731, -78.016 "
    "33.751, -78.076 33.829, -78.147 33.843, -78.338 33.835, -78.504 33.791, -79.683 34.785, "
    "-80.82 34.8, -80.803 34.929, -80.939 35.081, -81.051 35.016, -81.075 35.131, -82.289 "
    "35.18, -82.38 35.158, -82.396 35.183, -82.434 35.144, -82.477 35.155, -82.643 35.111, "
    "-82.748 35.048, -82.801 35.043, -82.802 35.06, -83.106 34.981, -84.345 34.968, -84.309 "
    "35.237, -84.224 35.293, -84.178 35.26, -84.064 35.287, -84.044 35.306, -84.063 35.355, "
    "-84.031 35.379, -84.047 35.418, -83.924 35.494, -83.891 35.538, -83.761 35.585, -83.606 "
    "35.603, -83.507 35.583, -83.358 35.682, -83.305 35.678, -83.271 35.737, -83.197 35.749, "
    "-83.172 35.782, -83.075 35.811, -82.998 35.796, -82.923 35.889, -82.954 35.953, -82.872 "
    "35.975, -82.819 35.944, -82.791 36.016)) "
)


def upgrade() -> None:
    sources = op.create_table(
        "parcel_sources",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False, unique=True),
        sa.Column("layer_url", sa.Text(), nullable=False),
        sa.Column("field_map", JSONB(), nullable=False),
        sa.Column("terms_url", sa.Text(), nullable=False),
        sa.Column(
            "coverage",
            geoalchemy2.Geometry("POLYGON", srid=4326, spatial_index=False),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_parcel_sources_coverage", "parcel_sources", ["coverage"], postgresql_using="gist"
    )
    op.bulk_insert(
        sources,
        [
            {
                "name": "NC OneMap",
                "layer_url": "https://services.nconemap.gov/secure/rest/services/NC1Map_Parcels/FeatureServer/1",
                "field_map": {"apn": "parno", "address": "siteadd"},
                "terms_url": "https://www.nconemap.gov/pages/terms",
                "coverage": f"SRID=4326;{_NORTH_CAROLINA.strip()}",
            }
        ],
    )


def downgrade() -> None:
    op.drop_table("parcel_sources")

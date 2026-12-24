"""add flood zones

Revision ID: c4e8d1a6f352
Revises: b2a3f91dc017
Create Date: 2026-12-24

"""

import geoalchemy2
import sqlalchemy as sa
from alembic import op

revision = "c4e8d1a6f352"
down_revision = "b2a3f91dc017"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "flood_zones",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("dfirm_id", sa.String(6), nullable=False),
        sa.Column("zone", sa.String(20), nullable=False),
        sa.Column("subtype", sa.String(100), nullable=True),
        sa.Column(
            "geom",
            geoalchemy2.Geometry("POLYGON", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column(
            "loaded_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index("ix_flood_zones_dfirm_id", "flood_zones", ["dfirm_id"])
    op.create_index("ix_flood_zones_geom", "flood_zones", ["geom"], postgresql_using="gist")


def downgrade() -> None:
    op.drop_table("flood_zones")

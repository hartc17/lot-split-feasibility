"""store report snapshots

Revision ID: d7f2b9c3e415
Revises: c4e8d1a6f352
Create Date: 2026-12-24

"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "d7f2b9c3e415"
down_revision = "c4e8d1a6f352"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Nothing ever wrote to this table. Adding a required column fails if that is not true.
    op.add_column("reports", sa.Column("label", sa.String(100), nullable=False))
    op.add_column("reports", sa.Column("request", JSONB(), nullable=False))
    op.alter_column("reports", "result", nullable=False)
    for name in (
        "geometry_geojson",
        "frontage_edge_index",
        "zoning_rules",
        "status",
        "error_message",
        "completed_at",
    ):
        op.drop_column("reports", name)


def downgrade() -> None:
    op.execute("DELETE FROM reports")
    op.add_column("reports", sa.Column("geometry_geojson", JSONB(), nullable=False))
    op.add_column("reports", sa.Column("frontage_edge_index", sa.Integer(), nullable=False))
    op.add_column("reports", sa.Column("zoning_rules", JSONB(), nullable=False))
    op.add_column(
        "reports", sa.Column("status", sa.String(20), nullable=False, server_default="pending")
    )
    op.add_column("reports", sa.Column("error_message", sa.Text(), nullable=True))
    op.add_column("reports", sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True))
    op.alter_column("reports", "result", nullable=True)
    op.drop_column("reports", "request")
    op.drop_column("reports", "label")

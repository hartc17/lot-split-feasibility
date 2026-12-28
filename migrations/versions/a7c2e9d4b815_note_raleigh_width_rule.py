"""tell users that Raleigh lots must keep their width for the whole minimum depth

Revision ID: a7c2e9d4b815
Revises: f1b6d8e4a730
Create Date: 2026-12-28

"""

import uuid

import sqlalchemy as sa
from alembic import op

revision = "a7c2e9d4b815"
down_revision = "f1b6d8e4a730"
branch_labels = None
depends_on = None

_RALEIGH = uuid.UUID("5b0f3f0e-6f43-4c55-9f0a-3a1d1c6f5500")
_WIDTH = (
    "Except on a cul-de-sac, a lot must keep its minimum width for the whole minimum depth, "
    "not only at the road (Sec. 1.5.2)."
)


def upgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE zoning_districts SET notes = concat_ws(chr(10), CAST(:width AS text), notes) "
            "WHERE jurisdiction_id = :raleigh"
        ).bindparams(width=_WIDTH, raleigh=_RALEIGH)
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE zoning_districts "
            "SET notes = nullif(ltrim(replace(notes, CAST(:width AS text), ''), chr(10)), '') "
            "WHERE jurisdiction_id = :raleigh"
        ).bindparams(width=_WIDTH, raleigh=_RALEIGH)
    )

"""story_revisions: snapshot_aux_json, snapshot_title

Revision ID: 20260421_0002
Revises: 20260209_0001
Create Date: 2026-04-21

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20260421_0002"
down_revision: str | None = "20260209_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_revisions",
        sa.Column("snapshot_aux_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "story_revisions",
        sa.Column("snapshot_title", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("story_revisions", "snapshot_title")
    op.drop_column("story_revisions", "snapshot_aux_json")

"""Split story_revisions.snapshot_aux_json en snapshot_notes + snapshot_marks_json

Revision ID: 20260518_0035
Revises: 20260518_0034
Create Date: 2026-05-18

PR-NORM2: snapshot_aux_json es identico shape a body_aux_json. Mismo split.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260518_0035"
down_revision: str | None = "20260518_0034"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_revisions",
        sa.Column("snapshot_notes", sa.Text(), nullable=True),
    )
    op.add_column(
        "story_revisions",
        sa.Column(
            "snapshot_marks_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.drop_column("story_revisions", "snapshot_aux_json")


def downgrade() -> None:
    op.add_column(
        "story_revisions",
        sa.Column(
            "snapshot_aux_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.drop_column("story_revisions", "snapshot_marks_json")
    op.drop_column("story_revisions", "snapshot_notes")

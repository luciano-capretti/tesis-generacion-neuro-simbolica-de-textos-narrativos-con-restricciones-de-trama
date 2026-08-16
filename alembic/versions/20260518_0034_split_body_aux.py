"""Split story_documents.body_aux_json en body_notes (TEXT) + body_marks_json (JSONB)

Revision ID: 20260518_0034
Revises: 20260518_0033
Create Date: 2026-05-18

PR-NORM2: body_aux_json es `{marks: [...], notes: "..."}`. `notes` se va a
columna escalar; `marks` queda JSONB (array variable, items pueden evolucionar).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260518_0034"
down_revision: str | None = "20260518_0033"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_documents",
        sa.Column("body_notes", sa.Text(), nullable=True),
    )
    op.add_column(
        "story_documents",
        sa.Column(
            "body_marks_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.drop_column("story_documents", "body_aux_json")


def downgrade() -> None:
    op.add_column(
        "story_documents",
        sa.Column(
            "body_aux_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.drop_column("story_documents", "body_marks_json")
    op.drop_column("story_documents", "body_notes")

"""Extract llm_text_suggestions.target_anchor_json to anchor_start/anchor_end

Revision ID: 20260518_0032
Revises: 20260518_0031
Create Date: 2026-05-18

PR-NORM2: mismo patron que story_annotations (0030). target_anchor_json
es siempre `{start, end}` -> 2 columnas INT NOT NULL.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260518_0032"
down_revision: str | None = "20260518_0031"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "llm_text_suggestions",
        sa.Column("anchor_start", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "llm_text_suggestions",
        sa.Column("anchor_end", sa.Integer(), nullable=False, server_default="0"),
    )
    op.alter_column("llm_text_suggestions", "anchor_start", server_default=None)
    op.alter_column("llm_text_suggestions", "anchor_end", server_default=None)
    op.drop_column("llm_text_suggestions", "target_anchor_json")


def downgrade() -> None:
    op.add_column(
        "llm_text_suggestions",
        sa.Column(
            "target_anchor_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
    )
    op.alter_column("llm_text_suggestions", "target_anchor_json", server_default=None)
    op.drop_column("llm_text_suggestions", "anchor_end")
    op.drop_column("llm_text_suggestions", "anchor_start")

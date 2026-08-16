"""Extract story_annotations.anchor_json to anchor_start/anchor_end columns

Revision ID: 20260518_0030
Revises: 20260518_0029
Create Date: 2026-05-18

PR-NORM2: anchor_json {start, end} es shape cerrado escrito por todo el codigo
con esas 2 keys; pasa a 2 columnas INT NOT NULL queryables/indexables. Sin
backfill (data hoy descartable).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260518_0030"
down_revision: str | None = "20260518_0029"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_annotations",
        sa.Column("anchor_start", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "story_annotations",
        sa.Column("anchor_end", sa.Integer(), nullable=False, server_default="0"),
    )
    # Drop server_default tras el ADD (NOT NULL queda para nuevas filas via app).
    op.alter_column("story_annotations", "anchor_start", server_default=None)
    op.alter_column("story_annotations", "anchor_end", server_default=None)
    op.drop_column("story_annotations", "anchor_json")


def downgrade() -> None:
    op.add_column(
        "story_annotations",
        sa.Column(
            "anchor_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
    )
    op.alter_column("story_annotations", "anchor_json", server_default=None)
    op.drop_column("story_annotations", "anchor_end")
    op.drop_column("story_annotations", "anchor_start")

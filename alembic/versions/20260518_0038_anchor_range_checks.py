"""Add CHECK constraints anchor_end > anchor_start (anchors typed)

Revision ID: 20260518_0038
Revises: 20260518_0037
Create Date: 2026-05-18

Code review PR-NORM2: al pasar `anchor_json` a 2 cols INT (migrations 0030
+ 0032), la invariante "start < end" pasa a ser expresable en SQL. Antes
era invisible al JSONB; ahora la cosechamos como CHECK constraint para
defender contra rows como `(anchor_start=10, anchor_end=5)`.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260518_0038"
down_revision: str | None = "20260518_0037"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_check_constraint(
        "ck_story_annotations_anchor_range",
        "story_annotations",
        "anchor_start >= 0 AND anchor_end > anchor_start",
    )
    op.create_check_constraint(
        "ck_llm_text_suggestions_anchor_range",
        "llm_text_suggestions",
        "anchor_start >= 0 AND anchor_end > anchor_start",
    )


def downgrade() -> None:
    op.drop_constraint("ck_llm_text_suggestions_anchor_range", "llm_text_suggestions")
    op.drop_constraint("ck_story_annotations_anchor_range", "story_annotations")

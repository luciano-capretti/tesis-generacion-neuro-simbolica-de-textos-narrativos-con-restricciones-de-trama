"""Split story_pairs.payload_overrides en plot_override (TEXT) + characters_override_json (JSONB)

Revision ID: 20260518_0036
Revises: 20260518_0035
Create Date: 2026-05-18

PR-NORM2: payload_overrides es `{plot_override: str, characters_override: list[dict]}`.
plot_override -> TEXT escalar; characters_override queda JSONB (list de PublicCharacterIn,
shape de Pydantic, cardinalidad variable).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260518_0036"
down_revision: str | None = "20260518_0035"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_pairs",
        sa.Column("plot_override", sa.Text(), nullable=True),
    )
    op.add_column(
        "story_pairs",
        sa.Column(
            "characters_override_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.drop_column("story_pairs", "payload_overrides")


def downgrade() -> None:
    op.add_column(
        "story_pairs",
        sa.Column(
            "payload_overrides",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.drop_column("story_pairs", "characters_override_json")
    op.drop_column("story_pairs", "plot_override")

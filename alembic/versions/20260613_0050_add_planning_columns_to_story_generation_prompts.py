"""add planning columns to story generation prompts

Revision ID: 20260613_0050
Revises: 20260604_0049
Create Date: 2026-06-13

El Modo 2 pasa a hacer DOS llamadas al LLM (planificación que arma el PlotSchema +
realización que redacta el cuento). La realización ya se guarda en
`system_prompt`/`user_prompt`/`llm_raw_response_json`; estas columnas nuevas guardan
la 1ª llamada (planificación). Nullable: NULL en los modos que hacen una sola llamada.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20260613_0050"
down_revision: str | None = "20260604_0049"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_generation_prompts",
        sa.Column("planning_system_prompt", sa.Text(), nullable=True),
    )
    op.add_column(
        "story_generation_prompts",
        sa.Column("planning_user_prompt", sa.Text(), nullable=True),
    )
    op.add_column(
        "story_generation_prompts",
        sa.Column("planning_llm_raw_response_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("story_generation_prompts", "planning_llm_raw_response_json")
    op.drop_column("story_generation_prompts", "planning_system_prompt")
    op.drop_column("story_generation_prompts", "planning_user_prompt")

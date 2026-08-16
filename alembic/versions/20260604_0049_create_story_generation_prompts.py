"""create story generation prompts

Revision ID: 20260604_0049
Revises: 20260527_0048
Create Date: 2026-06-04

Tabla satélite `story_generation_prompts` (1:1 con `story_generations`, mismo
patrón que `story_features`): guarda el prompt ensamblado (system + user) que se
manda al LLM y la respuesta cruda del SDK (`llm_raw_response_json`), que la
generación producía pero descartaba.

Generada con `alembic revision --autogenerate` a partir del modelo
`StoryGenerationPrompt`. Se conservó únicamente el `create_table` derivado del
modelo: el autogenerate además proponía dropear índices preexistentes (ruido por
las migraciones hand-written en SQL crudo del repo), que NO corresponde a este
cambio y se descartó. El `UNIQUE(story_generation_id)` ya provee el índice para
el lookup por FK; no se agrega índice extra.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20260604_0049"
down_revision: str | None = "20260527_0048"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "story_generation_prompts",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("story_generation_id", sa.UUID(), nullable=False),
        sa.Column("system_prompt", sa.Text(), nullable=True),
        sa.Column("user_prompt", sa.Text(), nullable=True),
        sa.Column("generation_method", sa.String(length=32), nullable=True),
        sa.Column("interleaving_strategy", sa.String(length=32), nullable=True),
        sa.Column("llm_raw_response_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["story_generation_id"], ["story_generations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("story_generation_id"),
    )


def downgrade() -> None:
    op.drop_table("story_generation_prompts")

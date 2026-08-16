"""Extraer tokens del LLM a columnas tipadas + RENAME response_json -> llm_response_json

Revision ID: 20260518_0024
Revises: 20260518_0023
Create Date: 2026-05-18

`story_generations.response_json` mezcla 3 cosas dentro del mismo blob:
- el texto crudo del LLM (que SI debe quedar como blob — semi-estructurado).
- metricas del LLM (prompt_tokens, completion_tokens, total_tokens,
  finish_reason) que son tipables y se consultan en metricas del admin.
- subobjetos `llm_completion` (single-candidate) y `llm_generation`
  (multi-candidate, mode 4) con shapes parcialmente solapados.

Esta migration:
1. Agrega `prompt_tokens INT`, `completion_tokens INT`, `total_tokens INT`,
   `finish_reason VARCHAR(32)` (todos NULLABLE — no podemos exigirlos en
   rows historicas que vinieron sin esta info).
2. Backfill desde DOS paths (audit del shape real previo):
   - `response_json -> 'llm_completion'` (18 rows, single-candidate).
   - `response_json -> 'llm_generation' -> 'usage'` + `... -> 'finish_reason'`
     (70 rows, multi-candidate mode 4).
3. RENAME `response_json` -> `llm_response_json` para clarificar que es
   el blob del LLM (no un response generico del backend).
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260518_0024"
down_revision: str | None = "20260518_0023"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("story_generations", sa.Column("prompt_tokens", sa.Integer(), nullable=True))
    op.add_column("story_generations", sa.Column("completion_tokens", sa.Integer(), nullable=True))
    op.add_column("story_generations", sa.Column("total_tokens", sa.Integer(), nullable=True))
    op.add_column("story_generations", sa.Column("finish_reason", sa.String(length=32), nullable=True))

    # Backfill desde llm_completion (single-candidate).
    op.execute(
        """
        UPDATE story_generations SET
            prompt_tokens = NULLIF(response_json -> 'llm_completion' ->> 'prompt_tokens', '')::int,
            completion_tokens = NULLIF(response_json -> 'llm_completion' ->> 'completion_tokens', '')::int,
            total_tokens = NULLIF(response_json -> 'llm_completion' ->> 'total_tokens', '')::int,
            finish_reason = NULLIF(response_json -> 'llm_completion' ->> 'finish_reason', '')
        WHERE jsonb_typeof(response_json -> 'llm_completion') = 'object'
        """
    )
    # Backfill desde llm_generation.usage (multi-candidate mode 4).
    op.execute(
        """
        UPDATE story_generations SET
            prompt_tokens = NULLIF(response_json -> 'llm_generation' -> 'usage' ->> 'prompt_tokens', '')::int,
            completion_tokens = NULLIF(response_json -> 'llm_generation' -> 'usage' ->> 'completion_tokens', '')::int,
            total_tokens = NULLIF(response_json -> 'llm_generation' -> 'usage' ->> 'total_tokens', '')::int,
            finish_reason = NULLIF(response_json -> 'llm_generation' ->> 'finish_reason', '')
        WHERE jsonb_typeof(response_json -> 'llm_generation' -> 'usage') = 'object'
          AND prompt_tokens IS NULL
        """
    )

    op.alter_column("story_generations", "response_json", new_column_name="llm_response_json")


def downgrade() -> None:
    op.alter_column("story_generations", "llm_response_json", new_column_name="response_json")
    op.drop_column("story_generations", "finish_reason")
    op.drop_column("story_generations", "total_tokens")
    op.drop_column("story_generations", "completion_tokens")
    op.drop_column("story_generations", "prompt_tokens")

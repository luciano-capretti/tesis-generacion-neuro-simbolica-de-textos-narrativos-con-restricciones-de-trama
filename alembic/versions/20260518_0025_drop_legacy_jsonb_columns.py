"""Drop legacy JSONB columns ahora que viven en tablas normalizadas

Revision ID: 20260518_0025
Revises: 20260518_0024
Create Date: 2026-05-18

Drop de 4 columnas redundantes despues de las migrations 0023 (judge
dimension scores) y la creacion de evaluations 1:1 para los pares
evaluator_public:

- judge_evaluations.evaluation_json  -> redundante con dimension_scores.
- judge_evaluations.multi_eval_payload_json -> redundante con payload_json.
- story_pairs.judge_eval_a -> redundante con judge_evaluations[story_a_id]
  + dimension_scores.
- story_pairs.judge_eval_b -> redundante con judge_evaluations[story_b_id]
  + dimension_scores.

`judge_evaluations.payload_json` se preserva como audit trail del blob
LLM original. Las columnas dropeadas eran derivables 100% de payload_json
+ judge_dimension_scores.

Downgrade: re-crea las 4 columnas como JSONB nullable, lossy (sin
backfill — la info derivable ya vive en otras tablas).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "20260518_0025"
down_revision: str | None = "20260518_0024"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_column("judge_evaluations", "evaluation_json")
    op.drop_column("judge_evaluations", "multi_eval_payload_json")
    op.drop_column("story_pairs", "judge_eval_a")
    op.drop_column("story_pairs", "judge_eval_b")


def downgrade() -> None:
    op.add_column("story_pairs", sa.Column("judge_eval_b", JSONB(), nullable=True))
    op.add_column("story_pairs", sa.Column("judge_eval_a", JSONB(), nullable=True))
    op.add_column("judge_evaluations", sa.Column("multi_eval_payload_json", JSONB(), nullable=True))
    op.add_column("judge_evaluations", sa.Column("evaluation_json", JSONB(), nullable=True))

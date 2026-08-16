"""Crear human_evaluation_dimension_scores

Revision ID: 20260518_0027
Revises: 20260518_0026
Create Date: 2026-05-18

PR-NORM1 / paso 2 de 3: normaliza `human_evaluation_records.payload_json.scores`
(JSONB anidado con 5 dims) en una tabla relacional siguiendo el patron de
`judge_dimension_scores` (migration 0023).

Schema-only — sin backfill. `payload_json` queda intacto como audit trail
(contiene `document_snapshot`, `saved_at`, `source` ademas de los scores).
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260518_0027"
down_revision: str | None = "20260518_0026"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Sin CREATE INDEX explicito: PK compuesta (human_evaluation_id, dimension)
    # cubre las queries `WHERE human_evaluation_id = ?` por leftmost-prefix.
    op.execute(
        """
        CREATE TABLE human_evaluation_dimension_scores (
            human_evaluation_id UUID NOT NULL
                REFERENCES human_evaluation_records(id) ON DELETE CASCADE,
            dimension judge_dimension NOT NULL,
            score SMALLINT NOT NULL,
            PRIMARY KEY (human_evaluation_id, dimension),
            CONSTRAINT ck_human_eval_dim_score_range CHECK (score BETWEEN 1 AND 10)
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS human_evaluation_dimension_scores")

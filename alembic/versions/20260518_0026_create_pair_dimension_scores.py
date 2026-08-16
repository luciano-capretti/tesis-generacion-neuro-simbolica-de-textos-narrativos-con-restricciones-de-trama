"""Crear pair_side ENUM + pair_dimension_scores

Revision ID: 20260518_0026
Revises: 20260518_0025
Create Date: 2026-05-18

PR-NORM1 / paso 1 de 3: normaliza `pair_evaluations.scores_a` + `scores_b`
(JSONB con 5 dims cada uno) en una tabla relacional siguiendo el patron
consolidado por `judge_dimension_scores` (migration 0023).

Schema-only — sin backfill (data de hoy es descartable por scope del PR).
Las columnas viejas `scores_a`/`scores_b` se DROPean en migration 0028.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260518_0026"
down_revision: str | None = "20260518_0025"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. CREATE TYPE pair_side (idempotente).
    op.execute(
        "DO $$ BEGIN CREATE TYPE pair_side AS ENUM ('A', 'B'); "
        "EXCEPTION WHEN duplicate_object THEN NULL; END$$;"
    )

    # 2. CREATE TABLE. Reusa el ENUM judge_dimension de migration 0023.
    # Sin CREATE INDEX explicito en pair_evaluation_id: la PK compuesta
    # (pair_evaluation_id, side, dimension) ya genera un B-tree, y queries
    # `WHERE pair_evaluation_id = ?` usan ese indice por leftmost-prefix.
    op.execute(
        """
        CREATE TABLE pair_dimension_scores (
            pair_evaluation_id UUID NOT NULL
                REFERENCES pair_evaluations(id) ON DELETE CASCADE,
            side pair_side NOT NULL,
            dimension judge_dimension NOT NULL,
            score SMALLINT NOT NULL,
            PRIMARY KEY (pair_evaluation_id, side, dimension),
            CONSTRAINT ck_pair_dim_score_range CHECK (score BETWEEN 1 AND 10)
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS pair_dimension_scores")
    op.execute("DROP TYPE IF EXISTS pair_side")

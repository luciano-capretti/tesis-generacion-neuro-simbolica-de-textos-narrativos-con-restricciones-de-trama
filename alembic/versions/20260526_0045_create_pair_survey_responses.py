"""Crear pair_survey_responses (encuesta post-evaluación del evaluador público)

Revision ID: 20260526_0045
Revises: 20260526_0044
Create Date: 2026-05-26

Tabla normalizada de respuestas de encuesta por (evaluación, pregunta), mismo
patrón de PK compuesta que `pair_dimension_scores`. Solo se persisten respuestas
no vacías. Schema-only, sin backfill.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260526_0045"
down_revision: str | None = "20260526_0044"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE pair_survey_responses (
            pair_evaluation_id UUID NOT NULL
                REFERENCES pair_evaluations(id) ON DELETE CASCADE,
            question_key VARCHAR(32) NOT NULL,
            answer_text TEXT NOT NULL,
            survey_version SMALLINT NOT NULL DEFAULT 1,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            PRIMARY KEY (pair_evaluation_id, question_key),
            CONSTRAINT ck_pair_survey_answer_len CHECK (char_length(answer_text) <= 4000)
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS pair_survey_responses")

"""Reemplazar pair_survey_responses (EAV) por pair_surveys (columnas nombradas)

Revision ID: 20260526_0046
Revises: 20260526_0045
Create Date: 2026-05-26

La encuesta post-evaluación pasa de una tabla normalizada por (evaluación,
pregunta) a una tabla ancha 1:1 con columnas dedicadas `liked`/`disliked`/
`comments`, para que la DB sea legible sin pivotear. Las respuestas viejas (set
`q1`..`q5`, solo datos de prueba pre-prod) no se migran: el set de preguntas
cambió por completo y no hay mapeo limpio.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260526_0046"
down_revision: str | None = "20260526_0045"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("DROP TABLE IF EXISTS pair_survey_responses")
    op.execute(
        """
        CREATE TABLE pair_surveys (
            pair_evaluation_id UUID PRIMARY KEY
                REFERENCES pair_evaluations(id) ON DELETE CASCADE,
            liked TEXT,
            disliked TEXT,
            comments TEXT,
            survey_version SMALLINT NOT NULL DEFAULT 1,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT ck_pair_survey_liked_len CHECK (char_length(liked) <= 4000),
            CONSTRAINT ck_pair_survey_disliked_len CHECK (char_length(disliked) <= 4000),
            CONSTRAINT ck_pair_survey_comments_len CHECK (char_length(comments) <= 4000)
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS pair_surveys")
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

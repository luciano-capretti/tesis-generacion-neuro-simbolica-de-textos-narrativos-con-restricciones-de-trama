"""Drop disk-artifact path columns (DB es la fuente de verdad)

Revision ID: 20260526_0044
Revises: 20260519_0043
Create Date: 2026-05-26

Se elimina la persistencia a disco de artefactos de generación (data/*.json|txt).
Las columnas que solo apuntaban a esos archivos quedan huérfanas: no guardan
contenido (el cuento vive en story_text, features en story_features.payload_json,
etc.) y ningún consumer las lee. Se dropean.

`corpus_features.saved_path` NO se toca: pertenece al pipeline de corpus/research,
que sigue escribiendo a disco (fuera de alcance).

downgrade() re-crea las columnas (nullable / con default) — reversibilidad de
schema; no recupera los paths (que eran datos efímeros de disco).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260526_0044"
down_revision: str | None = "20260519_0043"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_column("story_generations", "artifact_story_txt_path")
    op.drop_column("story_generations", "artifact_features_json_path")
    op.drop_column("story_generations", "artifact_meta_json_path")
    op.drop_column("story_generations", "artifact_evaluation_json_path")
    op.drop_column("story_generations", "persisted_to_disk")
    op.drop_column("story_generations", "persist_error")
    op.drop_column("story_features", "saved_path")
    op.drop_column("judge_evaluations", "saved_path")
    op.drop_column("human_evaluation_records", "saved_path")


def downgrade() -> None:
    op.add_column("human_evaluation_records", sa.Column("saved_path", sa.Text(), nullable=True))
    op.add_column("judge_evaluations", sa.Column("saved_path", sa.Text(), nullable=True))
    op.add_column("story_features", sa.Column("saved_path", sa.Text(), nullable=True))
    op.add_column("story_generations", sa.Column("persist_error", sa.Text(), nullable=True))
    op.add_column(
        "story_generations",
        sa.Column("persisted_to_disk", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.add_column("story_generations", sa.Column("artifact_evaluation_json_path", sa.Text(), nullable=True))
    op.add_column("story_generations", sa.Column("artifact_meta_json_path", sa.Text(), nullable=True))
    op.add_column("story_generations", sa.Column("artifact_features_json_path", sa.Text(), nullable=True))
    op.add_column("story_generations", sa.Column("artifact_story_txt_path", sa.Text(), nullable=True))

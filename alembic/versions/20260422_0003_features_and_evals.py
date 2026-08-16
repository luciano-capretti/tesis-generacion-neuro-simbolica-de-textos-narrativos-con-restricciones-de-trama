"""story_features, corpus_features, judge_evaluations + document_snapshot_json

Revision ID: 20260422_0003
Revises: 20260421_0002
Create Date: 2026-04-22

Persiste en DB lo que hoy vive sólo en disco (`data/features/app/`,
`data/features/*.json`, `data/evaluations/app/`, `document_snapshot` de
evaluaciones humanas). Doble escritura: el filesystem sigue recibiendo lo
mismo que antes; la DB queda como source of truth para Railway.

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20260422_0003"
down_revision: str | None = "20260421_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # ── story_features ───────────────────────────────────────────────
    op.create_table(
        "story_features",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("story_generation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("run_id", sa.String(length=220), nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("author", sa.Text(), nullable=True),
        sa.Column("genre", sa.Text(), nullable=True),
        sa.Column("tone", sa.Text(), nullable=True),
        sa.Column("narrative_style", sa.Text(), nullable=True),
        sa.Column("setting", sa.Text(), nullable=True),
        sa.Column("plot_summary", sa.Text(), nullable=True),
        sa.Column("characters_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("themes_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("aoi_names_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("payload_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("schema_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("saved_path", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["story_generation_id"], ["story_generations.id"], ondelete="CASCADE"),
    )
    op.create_index(
        "ix_story_features_story_generation_id",
        "story_features",
        ["story_generation_id"],
        unique=True,
    )
    op.create_index("ix_story_features_run_id", "story_features", ["run_id"], unique=False)

    # ── corpus_features ──────────────────────────────────────────────
    op.create_table(
        "corpus_features",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("story_id", sa.String(length=220), nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("author", sa.Text(), nullable=True),
        sa.Column("genre", sa.Text(), nullable=True),
        sa.Column("tone", sa.Text(), nullable=True),
        sa.Column("narrative_style", sa.Text(), nullable=True),
        sa.Column("setting", sa.Text(), nullable=True),
        sa.Column("plot_summary", sa.Text(), nullable=True),
        sa.Column("characters_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("themes_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("aoi_names_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("payload_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("schema_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("saved_path", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )
    op.create_index("ix_corpus_features_story_id", "corpus_features", ["story_id"], unique=True)

    # ── judge_evaluations ────────────────────────────────────────────
    op.create_table(
        "judge_evaluations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("story_generation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("run_id", sa.String(length=220), nullable=False),
        sa.Column("source", sa.String(length=32), nullable=False, server_default="app"),
        sa.Column("mode_id", sa.String(length=32), nullable=True),
        sa.Column("generation_model", sa.String(length=120), nullable=True),
        sa.Column("judge_model", sa.String(length=120), nullable=True),
        sa.Column("evaluation_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("multi_eval_payload_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("payload_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("schema_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("saved_path", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["story_generation_id"], ["story_generations.id"], ondelete="CASCADE"),
    )
    op.create_index(
        "ix_judge_evaluations_story_generation_id",
        "judge_evaluations",
        ["story_generation_id"],
        unique=True,
    )
    op.create_index("ix_judge_evaluations_run_id", "judge_evaluations", ["run_id"], unique=False)

    # ── human_evaluation_records.document_snapshot_json ─────────────
    op.add_column(
        "human_evaluation_records",
        sa.Column(
            "document_snapshot_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("human_evaluation_records", "document_snapshot_json")

    op.drop_index("ix_judge_evaluations_run_id", table_name="judge_evaluations")
    op.drop_index("ix_judge_evaluations_story_generation_id", table_name="judge_evaluations")
    op.drop_table("judge_evaluations")

    op.drop_index("ix_corpus_features_story_id", table_name="corpus_features")
    op.drop_table("corpus_features")

    op.drop_index("ix_story_features_run_id", table_name="story_features")
    op.drop_index("ix_story_features_story_generation_id", table_name="story_features")
    op.drop_table("story_features")

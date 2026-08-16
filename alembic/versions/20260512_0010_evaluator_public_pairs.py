"""Evaluator public: pairs + anonymous persistence

Revision ID: 20260512_0010
Revises: 20260426_0009
Create Date: 2026-05-12

Habilita el flujo evaluador-only sin login:
- `story_generations.user_id` pasa a NULLABLE (admin sigue con CASCADE; las
  filas anonimas quedan con user_id NULL).
- `story_generations.source` se amplia a VARCHAR(32) para alojar el nuevo
  valor `evaluator_public`.
- Nueva tabla `story_pairs`: junta 2 `story_generations` cross-modo
  (0v3 | 0v4 | 3v4), con los modos reales A/B y las evaluaciones LaaJ por
  cuento (`judge_eval_a`, `judge_eval_b`). No se expone al cliente.
- Nueva tabla `pair_evaluations`: UNIQUE(pair_id), guarda scores humanos
  (5 rubricas x 2 cuentos) y timestamp.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID

from alembic import op

revision: str = "20260512_0010"
down_revision: str | None = "20260426_0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # user_id nullable
    op.alter_column(
        "story_generations",
        "user_id",
        existing_type=UUID(as_uuid=True),
        nullable=True,
    )

    # source: 16 -> 32
    op.alter_column(
        "story_generations",
        "source",
        existing_type=sa.String(length=16),
        type_=sa.String(length=32),
        existing_nullable=True,
    )

    # story_pairs
    op.create_table(
        "story_pairs",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("preset_id", sa.String(length=64), nullable=False),
        sa.Column("pair_type", sa.String(length=8), nullable=False),
        sa.Column(
            "story_a_id",
            UUID(as_uuid=True),
            sa.ForeignKey("story_generations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "story_b_id",
            UUID(as_uuid=True),
            sa.ForeignKey("story_generations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("a_mode", sa.String(length=8), nullable=False),
        sa.Column("b_mode", sa.String(length=8), nullable=False),
        sa.Column("payload_overrides", JSONB(), nullable=True),
        sa.Column("judge_eval_a", JSONB(), nullable=True),
        sa.Column("judge_eval_b", JSONB(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "pair_type IN ('0v3','0v4','3v4')",
            name="ck_story_pairs_pair_type",
        ),
    )
    op.create_index("ix_story_pairs_pair_type", "story_pairs", ["pair_type"])
    op.create_index("ix_story_pairs_created_at", "story_pairs", ["created_at"])

    # pair_evaluations
    op.create_table(
        "pair_evaluations",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "pair_id",
            UUID(as_uuid=True),
            sa.ForeignKey("story_pairs.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("scores_a", JSONB(), nullable=False),
        sa.Column("scores_b", JSONB(), nullable=False),
        sa.Column(
            "submitted_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("client_fingerprint", sa.Text(), nullable=True),
    )
    op.create_index(
        "ix_pair_evaluations_submitted_at",
        "pair_evaluations",
        ["submitted_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_pair_evaluations_submitted_at", table_name="pair_evaluations")
    op.drop_table("pair_evaluations")
    op.drop_index("ix_story_pairs_created_at", table_name="story_pairs")
    op.drop_index("ix_story_pairs_pair_type", table_name="story_pairs")
    op.drop_table("story_pairs")
    op.alter_column(
        "story_generations",
        "source",
        existing_type=sa.String(length=32),
        type_=sa.String(length=16),
        existing_nullable=True,
    )
    op.alter_column(
        "story_generations",
        "user_id",
        existing_type=UUID(as_uuid=True),
        nullable=False,
    )

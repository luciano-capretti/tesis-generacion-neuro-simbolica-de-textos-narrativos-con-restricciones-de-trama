"""story_pairs: client_fingerprint + is_evaluated

Revision ID: 20260514_0011
Revises: 20260512_0010
Create Date: 2026-05-14

- `story_pairs.client_fingerprint`: huella opcional por cliente (cabecera
  HTTP), para correlacionar abandonos/evaluaciones sin login.
- `story_pairs.is_evaluated`: true cuando existe fila en `pair_evaluations`
  (se escribe desde el backend al enviar scores).
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260514_0011"
down_revision: str | None = "20260512_0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_pairs",
        sa.Column("client_fingerprint", sa.Text(), nullable=True),
    )
    op.add_column(
        "story_pairs",
        sa.Column(
            "is_evaluated",
            sa.Boolean(),
            server_default="false",
            nullable=False,
        ),
    )
    op.execute(
        """
        UPDATE story_pairs sp
        SET is_evaluated = TRUE
        FROM pair_evaluations pe
        WHERE pe.pair_id = sp.id
        """
    )


def downgrade() -> None:
    op.drop_column("story_pairs", "is_evaluated")
    op.drop_column("story_pairs", "client_fingerprint")

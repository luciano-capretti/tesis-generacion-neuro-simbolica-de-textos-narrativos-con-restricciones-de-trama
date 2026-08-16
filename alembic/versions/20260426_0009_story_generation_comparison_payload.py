"""story_generations.comparison_payload (JSONB)

Revision ID: 20260426_0009
Revises: 20260425_0008
Create Date: 2026-04-26

Agrega `comparison_payload JSONB NULL` a `story_generations` para guardar
la comparacion completa de candidatos en modos 3 y 4 (Riedl/Propp): los 5
cuentos generados (uno por estrategia de interleaving), sus dimensiones del
juez, justificaciones, ranking y ganador. La fila representa al ganador;
la columna conserva todo el detalle para auditoria desde Admin.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision: str = "20260426_0009"
down_revision: str | None = "20260425_0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_generations",
        sa.Column("comparison_payload", JSONB(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("story_generations", "comparison_payload")

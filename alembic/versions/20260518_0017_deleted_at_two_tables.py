"""deleted_at + indice parcial en llm_text_suggestions + story_jobs

Revision ID: 20260518_0017
Revises: 20260518_0016
Create Date: 2026-05-18

Consistencia: las otras 8 tablas con soft-delete tienen `deleted_at` +
indice parcial `WHERE deleted_at IS NOT NULL` (rapida purga). Estas 2
quedaban afuera:

- llm_text_suggestions: usaba `status='rejected'` como pseudo-soft-delete
  pero los repos no filtraban. Ahora hay tombstone administrativo.
- story_jobs: sin politica clara. Agregar la columna deja la puerta
  abierta para purga eventual sin migracion adicional.

NOTA: los repositorios NO se modifican en este PR. La columna queda
NULL por defecto para todas las rows existentes y futuras. Cuando haya
caso de uso real para soft-delete en estas tablas, se introduce el
filtro `WHERE deleted_at IS NULL` (eso es follow-up).

Idempotente: add_column nullable + create_index condicional con
postgresql_where.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260518_0017"
down_revision: str | None = "20260518_0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


_TABLES = ("llm_text_suggestions", "story_jobs")


def upgrade() -> None:
    for table in _TABLES:
        op.add_column(table, sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
        op.create_index(
            f"ix_{table}_deleted_at",
            table,
            ["deleted_at"],
            postgresql_where=sa.text("deleted_at IS NOT NULL"),
        )


def downgrade() -> None:
    for table in _TABLES:
        op.drop_index(f"ix_{table}_deleted_at", table_name=table)
        op.drop_column(table, "deleted_at")

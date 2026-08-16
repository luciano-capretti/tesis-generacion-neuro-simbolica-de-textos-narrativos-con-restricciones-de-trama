"""updated_at TIMESTAMPTZ en story_generations + story_features + judge_evaluations

Revision ID: 20260518_0016
Revises: 20260518_0015
Create Date: 2026-05-18

Agrega columna `updated_at TIMESTAMPTZ NOT NULL` en 3 tablas que se
mutan (no son append-only):

- story_generations  (is_favorite UPDATE, persisted_to_disk UPDATE)
- story_features     (recalculo de features)
- judge_evaluations  (rerun con otro modelo juez)

Patron seguro para prod: ADD nullable -> backfill desde created_at ->
SET NOT NULL + DEFAULT now(). En dev no haria diferencia pero seguimos
la disciplina.

Backfill: `updated_at = created_at` para rows existentes (mantiene
semantica "ultima escritura conocida"). Si nunca se editaron, ambos
coinciden.

El `onupdate=func.now()` vive en el Model SQLAlchemy y se aplica en cada
flush() del ORM. No hay trigger PG (todo el repo pasa por ORM).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260518_0016"
down_revision: str | None = "20260518_0015"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


_TABLES = ("story_generations", "story_features", "judge_evaluations")


def upgrade() -> None:
    for table in _TABLES:
        op.add_column(table, sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True))
        op.execute(f"UPDATE {table} SET updated_at = created_at WHERE updated_at IS NULL")
        op.alter_column(
            table,
            "updated_at",
            nullable=False,
            server_default=sa.text("now()"),
        )


def downgrade() -> None:
    for table in _TABLES:
        op.drop_column(table, "updated_at")

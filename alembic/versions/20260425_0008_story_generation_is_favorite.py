"""story_generations.is_favorite + indice parcial

Revision ID: 20260425_0008
Revises: 20260423_0007
Create Date: 2026-04-25

Agrega `is_favorite BOOLEAN NOT NULL DEFAULT false` a `story_generations`
para permitir marcar cuentos como favoritos. El indice parcial cubre el
filtro tipico (lista del usuario favoritada) sin penalizar tablas con
mayoria de filas no-favoritas.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260425_0008"
down_revision: str | None = "20260423_0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_generations",
        sa.Column(
            "is_favorite",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    # Indice parcial: solo indexa filas favoritas, asi el listado
    # filtrado por favoritos pega lookup directo sin tocar la mayoria
    # de la tabla.
    op.create_index(
        "ix_story_generations_user_favorite",
        "story_generations",
        ["user_id"],
        postgresql_where=sa.text("is_favorite = true AND deleted_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_story_generations_user_favorite", table_name="story_generations")
    op.drop_column("story_generations", "is_favorite")

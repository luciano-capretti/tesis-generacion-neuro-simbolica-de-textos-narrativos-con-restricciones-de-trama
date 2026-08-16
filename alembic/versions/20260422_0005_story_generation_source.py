"""story_generations.source para separar contadores por origen (requerimiento / evaluadores)

Revision ID: 20260422_0005
Revises: 20260422_0004
Create Date: 2026-04-22

Agrega la columna `source VARCHAR(16) NULL` a `story_generations`. Los valores
válidos que la app genera son `requerimiento` y `evaluadores`; se deja
`NULL` para filas previas a esta migración (contadores antiguos = 0).

El índice parcial permite contar eficientemente por `(user_id, source)` sin
arrastrar filas soft-deleted ni las históricas sin origen.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260422_0005"
down_revision: str | None = "20260422_0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_generations",
        sa.Column("source", sa.String(length=16), nullable=True),
    )
    op.create_index(
        "ix_story_generations_user_source",
        "story_generations",
        ["user_id", "source"],
        postgresql_where=sa.text("deleted_at IS NULL AND source IS NOT NULL"),
    )
    op.create_index(
        "ix_story_generations_source",
        "story_generations",
        ["source"],
        postgresql_where=sa.text("deleted_at IS NULL AND source IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_story_generations_source", table_name="story_generations")
    op.drop_index("ix_story_generations_user_source", table_name="story_generations")
    op.drop_column("story_generations", "source")

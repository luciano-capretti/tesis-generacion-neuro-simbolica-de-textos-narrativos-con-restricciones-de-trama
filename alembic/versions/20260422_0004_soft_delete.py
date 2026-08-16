"""soft delete: deleted_at en tablas de dominio + unique parcial de email

Revision ID: 20260422_0004
Revises: 20260422_0003
Create Date: 2026-04-22

Agrega la columna `deleted_at TIMESTAMPTZ NULL` a las tablas donde vale la
pena poder revertir un "borrado" sin perder la data (todas las de dominio
que hoy dependen del usuario o de una generación).

**No se toca**:
- `sessions`: los tokens revocados deben desaparecer de verdad (seguridad).
- `story_revisions`: append-only por diseño (es historial).
- `api_request_audit`, `user_activity_events`: forensics / research data.
- `llm_text_suggestions`: ya tiene `status` con `rejected`/`superseded` que
  funcionan como soft-delete.

Además: el unique sobre `users.email` pasa a ser un índice **parcial** que
sólo exige unicidad sobre filas "vivas" (`deleted_at IS NULL`). Así un
usuario que "borra" su cuenta puede volver a registrarse con el mismo mail.

Los índices adicionales también son parciales, para que las queries del
listado (que filtran `deleted_at IS NULL`) sean óptimas sin crecer con las
filas borradas.

Nota sobre downgrade: si hay filas `users` soft-deleted que comparten email
con filas vivas, el downgrade falla al intentar restaurar el unique full.
Es intencional — mejor que falle a que destruya data. Para bajar en ese
escenario, limpiar antes:
    DELETE FROM users WHERE deleted_at IS NOT NULL
o cambiar el email de los duplicados.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260422_0004"
down_revision: str | None = "20260422_0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


SOFT_DELETE_TABLES: list[str] = [
    "users",
    "story_generations",
    "story_documents",
    "story_annotations",
    "human_evaluation_records",
    "story_features",
    "corpus_features",
    "judge_evaluations",
]


def upgrade() -> None:
    for table in SOFT_DELETE_TABLES:
        op.add_column(
            table,
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index(
            f"ix_{table}_deleted_at",
            table,
            ["deleted_at"],
            postgresql_where=sa.text("deleted_at IS NOT NULL"),
        )

    # Email único sólo entre filas vivas.
    op.drop_index("ix_users_email", table_name="users")
    op.create_index(
        "ix_users_email",
        "users",
        ["email"],
        unique=True,
        postgresql_where=sa.text("deleted_at IS NULL"),
    )


def downgrade() -> None:
    # Restaurar el unique full sobre `users.email` antes de quitar la columna.
    op.drop_index("ix_users_email", table_name="users")
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    for table in SOFT_DELETE_TABLES:
        op.drop_index(f"ix_{table}_deleted_at", table_name=table)
        op.drop_column(table, "deleted_at")

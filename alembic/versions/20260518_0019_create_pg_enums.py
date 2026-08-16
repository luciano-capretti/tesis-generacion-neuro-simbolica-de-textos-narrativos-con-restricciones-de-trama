"""CREATE TYPE para 4 PG ENUMs (story_source, story_mode, pair_type, revision_author_kind)

Revision ID: 20260518_0019
Revises: 20260518_0018
Create Date: 2026-05-18

Solo crea los 4 tipos PG (sin tocar columnas). La migration 0020 hace
el ALTER COLUMN ... TYPE pg_enum y la unificacion de judge_evaluations.source.

Sets cerrados y estables (regla del skill postgresql-table-design):
- story_source: 2 valores (origen del flow).
- story_mode: 5 valores (modos de la tesis, 0..4).
- pair_type: 3 valores (pares cross-modo en evaluator-public).
- revision_author_kind: 3 valores (user/llm/system).

Para statuses (job/suggestion) y annotation_kind se usa TEXT + CHECK
(eso es migration 0021) porque son "business logic-driven, evolving".

Idempotente: CREATE TYPE no es idempotente nativo en PG, por eso
envolvemos en DO $$ ... EXCEPTION WHEN duplicate_object para evitar
fallar si la migration corre 2 veces (raro pero defensivo).
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260518_0019"
down_revision: str | None = "20260518_0018"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


_ENUMS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("story_source", ("requerimiento", "evaluator_public")),
    ("story_mode", ("0", "1", "2", "3", "4")),
    ("pair_type", ("0v3", "0v4", "3v4")),
    ("revision_author_kind", ("user", "llm", "system")),
)


def upgrade() -> None:
    for name, values in _ENUMS:
        labels = ", ".join(f"'{v}'" for v in values)
        op.execute(
            f"""
            DO $$
            BEGIN
                CREATE TYPE {name} AS ENUM ({labels});
            EXCEPTION
                WHEN duplicate_object THEN NULL;
            END$$;
            """
        )


def downgrade() -> None:
    # Orden inverso por seguridad (aunque no hay dependencias entre ellos).
    for name, _ in reversed(_ENUMS):
        op.execute(f"DROP TYPE IF EXISTS {name}")

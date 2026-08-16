"""Add 'evaluadores' variant to story_source enum

Revision ID: 20260519_0042
Revises: 20260519_0041
Create Date: 2026-05-19

CO-23: el page admin `/evaluadores` (comparacion de interleavings) intentaba
insertar story_generations con source='evaluadores' pero el PG ENUM `story_source`
solo conocia 'requerimiento' y 'evaluator_public', asi que el INSERT reventaba
con InvalidTextRepresentation.

`ALTER TYPE ... ADD VALUE` no es destructivo. No requiere downgrade: una vez
que un enum tiene una variante, removerla en PG es muy costoso (hay que
recrear el tipo), asi que el downgrade se documenta como no-op.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260519_0042"
down_revision: str | None = "20260519_0041"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # COMMIT explicito porque ADD VALUE no corre dentro de un bloque tx
    # cuando es la primera operacion DDL del archivo en algunas versiones
    # de PG; usar autocommit_block para que alembic no lo envuelva.
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE story_source ADD VALUE IF NOT EXISTS 'evaluadores'")


def downgrade() -> None:
    # PG no soporta DROP VALUE en enum. El downgrade se deja como no-op
    # explicito: la variante queda en el tipo pero sin usarse en codigo.
    pass

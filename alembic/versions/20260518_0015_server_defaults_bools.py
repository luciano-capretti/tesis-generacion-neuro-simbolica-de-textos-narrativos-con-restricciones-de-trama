"""server_default explicito en booleanos (users + story_generations)

Revision ID: 20260518_0015
Revises: 20260517_0014
Create Date: 2026-05-18

Agrega `server_default` SQL a 3 booleanos que solo tenian `default` Python:

- users.is_active                       (true)
- story_generations.persisted_to_disk   (false)
- story_generations.is_favorite         (false)

Motivacion: sin server_default, un INSERT manual (psql, script de seed,
migration futura) que omita la columna FALLA con "null value violates
not-null constraint". El default Python solo se aplica si el INSERT pasa
por el ORM. Blindar la DB para que cualquier escritura externa tenga
default seguro.

NOTA: users.is_admin (server_default="false" ya), story_annotations.is_resolved
y story_pairs.is_evaluated (server_default="false" ya) NO se tocan — ya estaban
correctos.

Idempotente: alter_column con server_default sobre columna existente.
Downgrade: server_default=None (mantiene comportamiento, solo quita el blindaje SQL).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260518_0015"
down_revision: str | None = "20260517_0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("users", "is_active", server_default=sa.text("true"))
    op.alter_column("story_generations", "persisted_to_disk", server_default=sa.text("false"))
    op.alter_column("story_generations", "is_favorite", server_default=sa.text("false"))


def downgrade() -> None:
    op.alter_column("users", "is_active", server_default=None)
    op.alter_column("story_generations", "persisted_to_disk", server_default=None)
    op.alter_column("story_generations", "is_favorite", server_default=None)

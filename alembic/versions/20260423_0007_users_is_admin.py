"""users.is_admin + seed del admin principal

Revision ID: 20260423_0007
Revises: 20260422_0006
Create Date: 2026-04-23

Agrega la columna `is_admin BOOLEAN NOT NULL DEFAULT false` a la tabla
`users` y marca como admin al email semilla del sistema. Otros admins
se autorizan desde el panel `/admin` (PATCH /api/admin/users/{id}).
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260423_0007"
down_revision: str | None = "20260422_0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SEED_ADMIN_EMAIL = "lucho.capretti+tesis@gmail.com"


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "is_admin",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    # Seed del admin principal (si ya existe como usuario vivo).
    op.execute(
        sa.text(
            "UPDATE users SET is_admin = true WHERE lower(email) = lower(:email) AND deleted_at IS NULL"
        ).bindparams(email=SEED_ADMIN_EMAIL)
    )


def downgrade() -> None:
    op.drop_column("users", "is_admin")

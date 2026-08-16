"""Agregar telemetría de tiempos + IP a pair_evaluations

Revision ID: 20260526_0047
Revises: 20260526_0046
Create Date: 2026-05-26

5 columnas nuevas en `pair_evaluations` para la telemetría del evaluador público:
4 timestamps client-reported (config y lectura+evaluación) + `client_ip`
(server-side, tipo INET). Todas nullable (best-effort). Schema-only, sin backfill.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260526_0047"
down_revision: str | None = "20260526_0046"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        ALTER TABLE pair_evaluations
            ADD COLUMN client_ip INET,
            ADD COLUMN time_init_config TIMESTAMPTZ,
            ADD COLUMN time_finish_config TIMESTAMPTZ,
            ADD COLUMN time_init_readevaluate TIMESTAMPTZ,
            ADD COLUMN time_finish_readevaluate TIMESTAMPTZ
        """
    )


def downgrade() -> None:
    op.execute(
        """
        ALTER TABLE pair_evaluations
            DROP COLUMN IF EXISTS client_ip,
            DROP COLUMN IF EXISTS time_init_config,
            DROP COLUMN IF EXISTS time_finish_config,
            DROP COLUMN IF EXISTS time_init_readevaluate,
            DROP COLUMN IF EXISTS time_finish_readevaluate
        """
    )

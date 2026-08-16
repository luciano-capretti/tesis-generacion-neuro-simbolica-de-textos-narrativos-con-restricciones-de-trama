"""Widen story_generations.temperature from NUMERIC(3,2) to NUMERIC(5,4)

Revision ID: 20260519_0043
Revises: 20260519_0042
Create Date: 2026-05-19

Review del PR #63 item 3: los presets del estudio traen temperatura con 4
decimales (0.6666 y 1.3333 en interleaving_experiments.json). Con NUMERIC(3,2)
PG redondea a 2 decimales (0.67 / 1.33), lo que produce discrepancia entre la
columna escalar y el `request_json.temperature` original (que sigue siendo
0.6666).

NUMERIC(5,4) preserva los 4 decimales sin cambio de storage cost (sigue siendo
variable-length, en la practica unos pocos bytes mas si se llena la precision).
Refrescamos el backfill desde `request_json` para que las filas pre-fix queden
con la precision correcta.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260519_0043"
down_revision: str | None = "20260519_0042"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column(
        "story_generations",
        "temperature",
        type_=sa.Numeric(5, 4),
        existing_nullable=True,
        existing_type=sa.Numeric(3, 2),
    )
    # Re-backfill desde request_json: las filas existentes quedaron en 0.67 /
    # 1.33 por el cast a NUMERIC(3,2); ahora que la columna acepta 4 decimales
    # las refrescamos para que reflejen el valor real del preset.
    op.execute(
        """
        UPDATE story_generations
        SET temperature = (request_json->>'temperature')::numeric
        WHERE request_json ? 'temperature'
          AND jsonb_typeof(request_json->'temperature') = 'number'
          AND (request_json->>'temperature')::numeric BETWEEN 0 AND 2
        """
    )


def downgrade() -> None:
    op.alter_column(
        "story_generations",
        "temperature",
        type_=sa.Numeric(3, 2),
        existing_nullable=True,
        existing_type=sa.Numeric(5, 4),
    )

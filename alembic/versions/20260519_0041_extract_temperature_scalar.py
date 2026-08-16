"""Extract temperature scalar from request_json into story_generations.temperature

Revision ID: 20260519_0041
Revises: 20260519_0040
Create Date: 2026-05-19

Hasta ahora la temperatura efectiva del LLM se guardaba unicamente dentro de
`story_generations.request_json` (JSONB). Eso impide consultar/agrupar por
temperatura sin parsear el blob. Promovemos el campo a columna escalar
`NUMERIC(3,2)` con CHECK 0..2 (rango natural de OpenAI/Gemini), y backfileamos
desde el JSONB existente.

Misma idea que PR-NORM2/3/4: split escalar para queryability + integridad.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260519_0041"
down_revision: str | None = "20260519_0040"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_generations",
        sa.Column("temperature", sa.Numeric(3, 2), nullable=True),
    )
    op.create_check_constraint(
        "ck_story_generations_temperature_range",
        "story_generations",
        "temperature IS NULL OR (temperature >= 0 AND temperature <= 2)",
    )
    # Backfill desde request_json.temperature. Coerce a numeric con
    # `(request_json->>'temperature')::numeric` en filas donde el campo existe
    # y es numerico (filtramos por jsonb_typeof para no romper en valores no-num).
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
    op.drop_constraint("ck_story_generations_temperature_range", "story_generations", type_="check")
    op.drop_column("story_generations", "temperature")

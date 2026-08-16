"""Alinear judge_dimension_scores.score a SMALLINT

Revision ID: 20260518_0029
Revises: 20260518_0028
Create Date: 2026-05-18

Code review PR-NORM1: las nuevas tablas `pair_dimension_scores` y
`human_evaluation_dimension_scores` usan `SMALLINT` para `score` (suficiente
para 1..10, mas eficiente en disco). `judge_dimension_scores.score`
quedo en `INTEGER` (legacy del PR-DB3). Alineamos a `SMALLINT` para que
los 3 dim_scores tengan el mismo tipo SQL.

Compatible: SMALLINT representa todos los valores validos (1..10).
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260518_0029"
down_revision: str | None = "20260518_0028"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE judge_dimension_scores "
        "ALTER COLUMN score TYPE SMALLINT USING score::smallint"
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE judge_dimension_scores "
        "ALTER COLUMN score TYPE INTEGER USING score::integer"
    )

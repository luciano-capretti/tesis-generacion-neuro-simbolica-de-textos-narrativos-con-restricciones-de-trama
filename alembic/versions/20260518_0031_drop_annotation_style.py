"""Drop story_annotations.style_json (columna reservada sin uso real)

Revision ID: 20260518_0031
Revises: 20260518_0030
Create Date: 2026-05-18

PR-NORM2: auditoria confirma 0 writers/readers productivos. Se elimina sin
reemplazo; si en el futuro hace falta, se agrega con el shape verdadero.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260518_0031"
down_revision: str | None = "20260518_0030"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_column("story_annotations", "style_json")


def downgrade() -> None:
    op.add_column(
        "story_annotations",
        sa.Column(
            "style_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )

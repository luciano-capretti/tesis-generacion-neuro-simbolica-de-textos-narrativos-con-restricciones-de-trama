"""Replace story_revisions.change_summary_json con updated_fields TEXT[]

Revision ID: 20260518_0037
Revises: 20260518_0036
Create Date: 2026-05-18

PR-NORM2: change_summary_json era `{updated_fields: [...]}`. Se reduce al
unico key real y se persiste como TEXT[] nativo de PG (queryable con @>, &&).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260518_0037"
down_revision: str | None = "20260518_0036"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_revisions",
        sa.Column(
            "updated_fields",
            postgresql.ARRAY(sa.Text()),
            nullable=True,
        ),
    )
    op.drop_column("story_revisions", "change_summary_json")


def downgrade() -> None:
    op.add_column(
        "story_revisions",
        sa.Column(
            "change_summary_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.drop_column("story_revisions", "updated_fields")

"""Extract story_generations.artifact_paths_json a 4 columnas TEXT (cierra CO-9)

Revision ID: 20260518_0033
Revises: 20260518_0032
Create Date: 2026-05-18

PR-NORM2: artifact_paths_json tiene 4 keys cerradas (`story_txt`,
`features_json`, `meta_json`, `evaluation_json`), todos paths relativos al
repo. Pasamos a 4 columnas escalares TEXT NULL queryables. Cierra CO-9.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260518_0033"
down_revision: str | None = "20260518_0032"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "story_generations",
        sa.Column("artifact_story_txt_path", sa.Text(), nullable=True),
    )
    op.add_column(
        "story_generations",
        sa.Column("artifact_features_json_path", sa.Text(), nullable=True),
    )
    op.add_column(
        "story_generations",
        sa.Column("artifact_meta_json_path", sa.Text(), nullable=True),
    )
    op.add_column(
        "story_generations",
        sa.Column("artifact_evaluation_json_path", sa.Text(), nullable=True),
    )
    op.drop_column("story_generations", "artifact_paths_json")


def downgrade() -> None:
    op.add_column(
        "story_generations",
        sa.Column(
            "artifact_paths_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.drop_column("story_generations", "artifact_evaluation_json_path")
    op.drop_column("story_generations", "artifact_meta_json_path")
    op.drop_column("story_generations", "artifact_features_json_path")
    op.drop_column("story_generations", "artifact_story_txt_path")

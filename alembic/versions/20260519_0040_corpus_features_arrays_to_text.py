"""Convert corpus_features.{aoi_names,themes,characters}_json to TEXT[]

Revision ID: 20260519_0040
Revises: 20260519_0039
Create Date: 2026-05-19

PR-NORM3: mismo patron que 0039 aplicado a corpus_features.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260519_0040"
down_revision: str | None = "20260519_0039"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("corpus_features", sa.Column("aoi_names", postgresql.ARRAY(sa.Text()), nullable=True))
    op.add_column("corpus_features", sa.Column("themes", postgresql.ARRAY(sa.Text()), nullable=True))
    op.add_column("corpus_features", sa.Column("characters", postgresql.ARRAY(sa.Text()), nullable=True))
    op.drop_column("corpus_features", "aoi_names_json")
    op.drop_column("corpus_features", "themes_json")
    op.drop_column("corpus_features", "characters_json")
    # Ver justificacion de GINs en migration 0039 (mismo criterio): aoi_names
    # tiene vocabulario cerrado y uso esperado; themes/characters son especulativos.
    op.execute("CREATE INDEX ix_corpus_features_aoi_names_gin ON corpus_features USING GIN (aoi_names)")
    op.execute("CREATE INDEX ix_corpus_features_themes_gin ON corpus_features USING GIN (themes)")
    op.execute("CREATE INDEX ix_corpus_features_characters_gin ON corpus_features USING GIN (characters)")


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_corpus_features_characters_gin")
    op.execute("DROP INDEX IF EXISTS ix_corpus_features_themes_gin")
    op.execute("DROP INDEX IF EXISTS ix_corpus_features_aoi_names_gin")
    op.add_column(
        "corpus_features",
        sa.Column("characters_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "corpus_features",
        sa.Column("themes_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "corpus_features",
        sa.Column("aoi_names_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.drop_column("corpus_features", "characters")
    op.drop_column("corpus_features", "themes")
    op.drop_column("corpus_features", "aoi_names")

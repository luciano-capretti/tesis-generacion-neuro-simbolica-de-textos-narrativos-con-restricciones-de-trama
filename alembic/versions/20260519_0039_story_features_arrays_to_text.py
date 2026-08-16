"""Convert story_features.{aoi_names,themes,characters}_json to TEXT[]

Revision ID: 20260519_0039
Revises: 20260518_0038
Create Date: 2026-05-19

PR-NORM3: las 3 columnas son `list[str]` (auditoria confirmo 27/27 rows con
strings, 0 con dicts). Pasan a TEXT[] nativo de PG con indice GIN para
queries `@>` / `&&`. `payload_json` queda intacto como audit trail.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260519_0039"
down_revision: str | None = "20260518_0038"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("story_features", sa.Column("aoi_names", postgresql.ARRAY(sa.Text()), nullable=True))
    op.add_column("story_features", sa.Column("themes", postgresql.ARRAY(sa.Text()), nullable=True))
    op.add_column("story_features", sa.Column("characters", postgresql.ARRAY(sa.Text()), nullable=True))
    op.drop_column("story_features", "aoi_names_json")
    op.drop_column("story_features", "themes_json")
    op.drop_column("story_features", "characters_json")
    # GIN sobre `aoi_names`: vocabulario cerrado (~10 valores), uso esperado
    # en admin metrics (`WHERE aoi_names @> ARRAY['DONOR']`).
    op.execute("CREATE INDEX ix_story_features_aoi_names_gin ON story_features USING GIN (aoi_names)")
    # GIN sobre `themes` y `characters`: ESPECULATIVOS. Los strings son free-text
    # del LLM (e.g. "amistad", "protagonista: Ana"). GIN solo acelera membership
    # exacta (@>, &&), no LIKE. Revisar `pg_stat_user_indexes` en ~6 meses; si
    # `idx_scan = 0` se pueden DROPear sin perder feature.
    op.execute("CREATE INDEX ix_story_features_themes_gin ON story_features USING GIN (themes)")
    op.execute("CREATE INDEX ix_story_features_characters_gin ON story_features USING GIN (characters)")


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_story_features_characters_gin")
    op.execute("DROP INDEX IF EXISTS ix_story_features_themes_gin")
    op.execute("DROP INDEX IF EXISTS ix_story_features_aoi_names_gin")
    op.add_column(
        "story_features",
        sa.Column("characters_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "story_features",
        sa.Column("themes_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "story_features",
        sa.Column("aoi_names_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.drop_column("story_features", "characters")
    op.drop_column("story_features", "themes")
    op.drop_column("story_features", "aoi_names")

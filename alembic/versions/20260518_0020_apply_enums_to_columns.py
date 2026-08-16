"""Aplicar PG ENUMs a columnas + unificar judge_evaluations.source='app' -> 'requerimiento'

Revision ID: 20260518_0020
Revises: 20260518_0019
Create Date: 2026-05-18

Cambios:

1. UPDATE data: judge_evaluations.source = 'requerimiento' WHERE source = 'app'.
   Histórico: el flow auth escribía 'app' mientras que story_generations.source
   escribia 'requerimiento'. Unificamos para que el ENUM story_source aplique
   a ambas tablas con el mismo set de valores.

2. ALTER COLUMN ... TYPE <pg_enum> USING <col>::<pg_enum> para:
   - story_generations.source         -> story_source
   - story_generations.mode_id        -> story_mode (nullable preserved)
   - judge_evaluations.source         -> story_source (default 'requerimiento')
   - story_pairs.pair_type            -> pair_type
   - story_revisions.author_kind      -> revision_author_kind

Pre-condicion: 0 violaciones (audit hecho antes del PR). Si aparece un
valor inesperado, el ALTER falla con "invalid input value for enum" y
toda la migration rollback (transactional DDL de Alembic).

Downgrade: revierte cada columna a String(N) y restaura 'app' en
judge_evaluations.source (no perfecto: rows que ya eran 'requerimiento'
nativas quedan como 'requerimiento', no como 'app'; pero downgrade en
dev solo importa para round-trip y eso funciona).
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20260518_0020"
down_revision: str | None = "20260518_0019"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Unificar judge_evaluations.source: 'app' -> 'requerimiento'.
    op.execute("UPDATE judge_evaluations SET source = 'requerimiento' WHERE source = 'app'")

    # 2. Drop default text 'app' antes de cambiar el tipo a ENUM (PG no castea
    #    automaticamente un DEFAULT string a un ENUM). El nuevo default se set
    #    despues del ALTER TYPE.
    op.execute("ALTER TABLE judge_evaluations ALTER COLUMN source DROP DEFAULT")

    # 3. ALTER COLUMN TYPE <pg_enum> USING <col>::<pg_enum>.
    op.alter_column(
        "story_generations",
        "source",
        type_=sa.Enum("requerimiento", "evaluator_public", name="story_source", create_type=False),
        postgresql_using="source::story_source",
        existing_nullable=True,
    )
    op.alter_column(
        "story_generations",
        "mode_id",
        type_=sa.Enum("0", "1", "2", "3", "4", name="story_mode", create_type=False),
        postgresql_using="mode_id::story_mode",
        existing_nullable=True,
    )
    op.alter_column(
        "judge_evaluations",
        "source",
        type_=sa.Enum("requerimiento", "evaluator_public", name="story_source", create_type=False),
        postgresql_using="source::story_source",
        existing_nullable=False,
    )
    # 4. Set default usando el ENUM ya creado.
    op.execute("ALTER TABLE judge_evaluations ALTER COLUMN source SET DEFAULT 'requerimiento'::story_source")

    op.alter_column(
        "story_pairs",
        "pair_type",
        type_=sa.Enum("0v3", "0v4", "3v4", name="pair_type", create_type=False),
        postgresql_using="pair_type::pair_type",
        existing_nullable=False,
    )
    op.alter_column(
        "story_revisions",
        "author_kind",
        type_=sa.Enum("user", "llm", "system", name="revision_author_kind", create_type=False),
        postgresql_using="author_kind::revision_author_kind",
        existing_nullable=False,
    )


def downgrade() -> None:
    # Mismo patron inverso: drop default ENUM, ALTER TYPE -> text, set default text.
    op.execute("ALTER TABLE judge_evaluations ALTER COLUMN source DROP DEFAULT")

    op.alter_column(
        "story_revisions",
        "author_kind",
        type_=sa.String(length=16),
        postgresql_using="author_kind::text",
        existing_nullable=False,
    )
    op.alter_column(
        "story_pairs",
        "pair_type",
        type_=sa.String(length=8),
        postgresql_using="pair_type::text",
        existing_nullable=False,
    )
    op.alter_column(
        "judge_evaluations",
        "source",
        type_=sa.String(length=32),
        postgresql_using="source::text",
        existing_nullable=False,
    )
    op.alter_column(
        "story_generations",
        "mode_id",
        type_=sa.String(length=32),
        postgresql_using="mode_id::text",
        existing_nullable=True,
    )
    op.alter_column(
        "story_generations",
        "source",
        type_=sa.String(length=32),
        postgresql_using="source::text",
        existing_nullable=True,
    )

    # Revert data: 'requerimiento' -> 'app' en judge_evaluations.
    # NOTA: este revert es lossy si habia rows nativas con 'requerimiento'
    # antes del rename. En dev usamos round-trip solo para sanidad; en prod
    # esta migration deberia ser one-way (downgrade no se ejecuta).
    op.execute("UPDATE judge_evaluations SET source = 'app' WHERE source = 'requerimiento'")
    op.execute("ALTER TABLE judge_evaluations ALTER COLUMN source SET DEFAULT 'app'")

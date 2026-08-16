"""indices: 8 FKs sin indexar + mode_id parcial + composite revisions

Revision ID: 20260518_0018
Revises: 20260518_0017
Create Date: 2026-05-18

Auditoria sobre pg_constraint vs pg_index detecto 8 columnas FK SIN
indice explicito. PG no las auto-indexa: sin indice, un DELETE en la
tabla padre hace full scan en la hija (cost explota cuando la padre
crece). Regla del skill postgresql-table-design: TODA FK necesita
indice explicito.

FKs indexadas:
- story_documents.source_generation_id    -> ix_story_documents_source_generation_id
- story_revisions.parent_revision_id      -> ix_story_revisions_parent_revision_id
- story_annotations.created_by_user_id    -> ix_story_annotations_created_by_user_id
- story_annotations.revision_id           -> ix_story_annotations_revision_id
- llm_text_suggestions.resolved_revision_id -> ix_llm_text_suggestions_resolved_revision_id
- story_jobs.generation_id                -> ix_story_jobs_generation_id
- story_pairs.story_a_id                  -> ix_story_pairs_story_a_id
- story_pairs.story_b_id                  -> ix_story_pairs_story_b_id

Indices semanticos:
- story_generations.mode_id (partial WHERE deleted_at IS NULL AND mode_id IS NOT NULL):
  el admin filtra por mode_id sin indice -> full scan en cada query.
- story_revisions(story_document_id, revision DESC) composite:
  get_latest_revision() ordena DESC por revision; indice composite
  evita ordering manual.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260518_0018"
down_revision: str | None = "20260518_0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


_FK_INDEXES = [
    ("story_documents", "source_generation_id"),
    ("story_revisions", "parent_revision_id"),
    ("story_annotations", "created_by_user_id"),
    ("story_annotations", "revision_id"),
    ("llm_text_suggestions", "resolved_revision_id"),
    ("story_jobs", "generation_id"),
    ("story_pairs", "story_a_id"),
    ("story_pairs", "story_b_id"),
]


def upgrade() -> None:
    for table, column in _FK_INDEXES:
        op.create_index(f"ix_{table}_{column}", table, [column])

    op.create_index(
        "ix_story_generations_mode_id_partial",
        "story_generations",
        ["mode_id"],
        postgresql_where=sa.text("deleted_at IS NULL AND mode_id IS NOT NULL"),
    )

    op.create_index(
        "ix_story_revisions_doc_revision_desc",
        "story_revisions",
        ["story_document_id", sa.text("revision DESC")],
    )


def downgrade() -> None:
    op.drop_index("ix_story_revisions_doc_revision_desc", table_name="story_revisions")
    op.drop_index("ix_story_generations_mode_id_partial", table_name="story_generations")
    for table, column in _FK_INDEXES:
        op.drop_index(f"ix_{table}_{column}", table_name=table)

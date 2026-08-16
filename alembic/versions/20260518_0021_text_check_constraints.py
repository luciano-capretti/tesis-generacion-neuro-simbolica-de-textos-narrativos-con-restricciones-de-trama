"""TEXT + CHECK constraints para columnas de status/kind con set acotado pero evolutivo

Revision ID: 20260518_0021
Revises: 20260518_0020
Create Date: 2026-05-18

A diferencia de migration 0020 (PG ENUM nativo para sets cerrados de la tesis),
estas 3 columnas tienen set discreto pero plausiblemente evolutivo, asi que
guard con CHECK constraint sobre TEXT/VARCHAR en vez de promover a ENUM PG
(que requiere ALTER TYPE ... ADD VALUE para extender):

- story_jobs.status            in ('queued','running','completed','failed')
- llm_text_suggestions.status  in ('pending','accepted','rejected','superseded')
- story_annotations.kind       in ('highlight','underline','comment')

Pre-condicion: 0 violaciones (audit hecho: solo 'completed' en story_jobs,
las otras 2 estan vacias).
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260518_0021"
down_revision: str | None = "20260518_0020"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


_CHECKS: tuple[tuple[str, str, str, tuple[str, ...]], ...] = (
    (
        "story_jobs",
        "ck_story_jobs_status",
        "status",
        ("queued", "running", "completed", "failed"),
    ),
    (
        "llm_text_suggestions",
        "ck_llm_text_suggestions_status",
        "status",
        ("pending", "accepted", "rejected", "superseded"),
    ),
    (
        "story_annotations",
        "ck_story_annotations_kind",
        "kind",
        ("highlight", "underline", "comment"),
    ),
)


def upgrade() -> None:
    for table, name, column, values in _CHECKS:
        labels = ", ".join(f"'{v}'" for v in values)
        op.execute(
            f"ALTER TABLE {table} ADD CONSTRAINT {name} CHECK ({column} IN ({labels}))"
        )


def downgrade() -> None:
    for table, name, _column, _values in _CHECKS:
        op.execute(f"ALTER TABLE {table} DROP CONSTRAINT IF EXISTS {name}")

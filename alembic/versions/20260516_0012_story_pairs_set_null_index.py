"""story_pairs: FKs SET NULL + indice is_evaluated

Revision ID: 20260516_0012
Revises: 20260514_0011
Create Date: 2026-05-16

- FKs `story_a_id` y `story_b_id` pasan de `ON DELETE CASCADE` a
  `ON DELETE SET NULL`: si por alguna policy se borra un `story_generation`
  el par queda preservado (con cuento huerfano), pero la evaluacion humana
  asociada -dato mas caro del estudio- no desaparece sin auditoria.
- Columnas pasan a nullable=True (necesario para SET NULL).
- Indice en `is_evaluated` para acelerar filtros del admin
  ("pares pendientes" hacia full scan).

Los callers ya toleran story_a_id/story_b_id NULL:
- admin.py admin_get_pair maneja `gen_a is None` con valores None.
- story_generation_service.get_pair_public_view devuelve None -> 404.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260516_0012"
down_revision: str | None = "20260514_0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # FKs: drop + recreate con SET NULL.
    op.drop_constraint("story_pairs_story_a_id_fkey", "story_pairs", type_="foreignkey")
    op.drop_constraint("story_pairs_story_b_id_fkey", "story_pairs", type_="foreignkey")
    op.alter_column("story_pairs", "story_a_id", nullable=True)
    op.alter_column("story_pairs", "story_b_id", nullable=True)
    op.create_foreign_key(
        "story_pairs_story_a_id_fkey",
        "story_pairs",
        "story_generations",
        ["story_a_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_foreign_key(
        "story_pairs_story_b_id_fkey",
        "story_pairs",
        "story_generations",
        ["story_b_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # Index para filtros admin por estado.
    op.create_index(
        "ix_story_pairs_is_evaluated",
        "story_pairs",
        ["is_evaluated"],
    )


def downgrade() -> None:
    op.drop_index("ix_story_pairs_is_evaluated", table_name="story_pairs")

    op.drop_constraint("story_pairs_story_a_id_fkey", "story_pairs", type_="foreignkey")
    op.drop_constraint("story_pairs_story_b_id_fkey", "story_pairs", type_="foreignkey")
    # NOTE: el downgrade requiere que no haya rows con story_a_id/story_b_id
    # NULL. Si las hay, el ALTER COLUMN NOT NULL fallara y hay que limpiarlas
    # antes (DELETE FROM story_pairs WHERE story_a_id IS NULL OR ...).
    op.alter_column("story_pairs", "story_a_id", nullable=False)
    op.alter_column("story_pairs", "story_b_id", nullable=False)
    op.create_foreign_key(
        "story_pairs_story_a_id_fkey",
        "story_pairs",
        "story_generations",
        ["story_a_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_foreign_key(
        "story_pairs_story_b_id_fkey",
        "story_pairs",
        "story_generations",
        ["story_b_id"],
        ["id"],
        ondelete="CASCADE",
    )

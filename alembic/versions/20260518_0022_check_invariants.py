"""CHECK invariants: discriminator de story_generations + integridad de story_pairs

Revision ID: 20260518_0022
Revises: 20260518_0021
Create Date: 2026-05-18

Garantiza a nivel DB las invariantes que hasta hoy solo viven en codigo
Python (services / repos). El objetivo: que ningun INSERT pueda dejar
filas en estado incoherente, ni por bug ni por backfill manual.

1. story_generations (discriminator `source`):
   - source='requerimiento'    -> user_id NOT NULL AND mode_id NOT NULL
   - source='evaluator_public' -> user_id NULL
   El segundo se justifica por blindaje: el flow publico no debe vincular
   un cuento a un user real (privacidad + no contamina metricas auth).

2. story_pairs:
   - (story_a_id NULL) = (story_b_id NULL)
   Un par esta completo o esta vacio (caso de cancelacion). Nunca medio
   fantasma (un solo cuento sin su pareja).

Pre-condicion verificada: 0 violaciones en las 3 invariantes (audit
previo al PR). Si aparece una row violatoria, la migration falla y
se rollbackea entera (transactional DDL).
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260518_0022"
down_revision: str | None = "20260518_0021"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Discriminator: requerimiento exige user_id + mode_id.
    op.execute(
        "ALTER TABLE story_generations ADD CONSTRAINT ck_story_gen_requerimiento_requires_user "
        "CHECK (source <> 'requerimiento' OR (user_id IS NOT NULL AND mode_id IS NOT NULL))"
    )
    # Discriminator: evaluator_public prohibe user_id (blindaje).
    op.execute(
        "ALTER TABLE story_generations ADD CONSTRAINT ck_story_gen_public_no_user "
        "CHECK (source <> 'evaluator_public' OR user_id IS NULL)"
    )
    # Par completo o vacio, nunca medio fantasma.
    op.execute(
        "ALTER TABLE story_pairs ADD CONSTRAINT ck_story_pairs_both_or_neither "
        "CHECK ((story_a_id IS NULL) = (story_b_id IS NULL))"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE story_pairs DROP CONSTRAINT IF EXISTS ck_story_pairs_both_or_neither")
    op.execute("ALTER TABLE story_generations DROP CONSTRAINT IF EXISTS ck_story_gen_public_no_user")
    op.execute("ALTER TABLE story_generations DROP CONSTRAINT IF EXISTS ck_story_gen_requerimiento_requires_user")

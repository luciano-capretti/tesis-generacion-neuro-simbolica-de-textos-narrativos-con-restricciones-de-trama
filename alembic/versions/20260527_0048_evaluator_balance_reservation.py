"""Balanceo del evaluador público: reservas + config + modelo en story_pairs

Revision ID: 20260527_0048
Revises: 20260526_0047
Create Date: 2026-05-27

Tres cambios para el balanceador configurable del evaluador público:

1. `story_pairs.generation_model` (VARCHAR 120, nullable): denormaliza el modelo
   del par (uno solo, PR #96) para balancear la dimensión modelo sin JOIN.
   Backfill desde `story_generations` vía `story_a_id`.
2. `evaluator_preset_reservations`: reserva temporal (TTL) de la terna
   (preset_id, pair_type, generation_model) asignada en la landing. Índice
   parcial sobre las reservas "abiertas" (consumed_at IS NULL).
3. `evaluator_balance_config`: fila singleton (CHECK id=1) con la distribución
   objetivo (%) por dimensión. NULL = uniforme.

Reusa el PG ENUM `pair_type` existente. Reversible.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260527_0048"
down_revision: str | None = "20260526_0047"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Columna denormalizada del modelo del par + backfill desde el lado A.
    op.execute("ALTER TABLE story_pairs ADD COLUMN generation_model VARCHAR(120)")
    op.execute(
        """
        UPDATE story_pairs sp
        SET generation_model = sg.generation_model
        FROM story_generations sg
        WHERE sp.story_a_id = sg.id
          AND sp.generation_model IS NULL
          AND sg.generation_model IS NOT NULL
        """
    )

    # 2. Tabla de reservas.
    op.execute(
        """
        CREATE TABLE evaluator_preset_reservations (
            id UUID PRIMARY KEY,
            preset_id VARCHAR(64) NOT NULL,
            pair_type pair_type NOT NULL,
            generation_model VARCHAR(120) NOT NULL,
            client_fingerprint TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            expires_at TIMESTAMPTZ NOT NULL,
            consumed_at TIMESTAMPTZ,
            pair_id UUID REFERENCES story_pairs(id) ON DELETE SET NULL
        )
        """
    )
    op.execute("CREATE INDEX ix_evaluator_preset_reservations_created_at ON evaluator_preset_reservations (created_at)")
    op.execute("CREATE INDEX ix_evaluator_preset_reservations_expires_at ON evaluator_preset_reservations (expires_at)")
    op.execute("CREATE INDEX ix_evaluator_preset_reservations_pair_id ON evaluator_preset_reservations (pair_id)")
    # Índice parcial para la query caliente de "reservas abiertas".
    op.execute(
        "CREATE INDEX ix_evaluator_reservations_open "
        "ON evaluator_preset_reservations (expires_at) WHERE consumed_at IS NULL"
    )

    # 3. Config singleton de targets.
    op.execute(
        """
        CREATE TABLE evaluator_balance_config (
            id SMALLINT PRIMARY KEY,
            presets_target_json JSONB,
            pair_types_target_json JSONB,
            models_target_json JSONB,
            updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT ck_evaluator_balance_singleton CHECK (id = 1)
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS evaluator_balance_config")
    op.execute("DROP TABLE IF EXISTS evaluator_preset_reservations")
    op.execute("ALTER TABLE story_pairs DROP COLUMN IF EXISTS generation_model")

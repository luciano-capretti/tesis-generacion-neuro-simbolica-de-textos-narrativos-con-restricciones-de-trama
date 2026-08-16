"""Crear judge_dimension_scores + backfill desde payload_json y story_pairs blobs

Revision ID: 20260518_0023
Revises: 20260518_0022
Create Date: 2026-05-18

Normaliza los blobs de scoring del juez (LaaJ) en una tabla relacional:

1. CREATE TYPE `judge_dimension` AS ENUM (5 valores de la rubrica).
2. CREATE TABLE `judge_dimension_scores` con PK compuesta
   `(judge_evaluation_id, dimension)`, FK CASCADE, CHECK score 1..10.
3. BACKFILL judge_evaluations para los pares evaluator_public:
   hasta ahora los pares guardan el blob LaaJ en
   `story_pairs.judge_eval_a/b` (35 pares = 70 evaluaciones) sin row
   correspondiente en `judge_evaluations`. Esta migration inserta esos
   70 rows con `source='evaluator_public'` antes de poblar las
   dimension_scores. Mantiene 1:1 con `story_generations` (UNIQUE).
4. BACKFILL judge_dimension_scores con 5 filas por cada
   judge_evaluation (19 existentes + 70 nuevos = 89 * 5 = 445 filas).

Audit pre-backfill:
- los 19 judge_evaluations existentes tienen dimensions en uno de dos
  paths (`payload_json->'evaluation'->'dimensions'` o
  `payload_json->'winner_evaluation'->'dimensions'`).
- los 35 pairs.judge_eval_a/b tienen `dimensions` top-level con los 5
  keys completos (verificado por SQL antes de escribir esta migration).

Si alguna row tiene un set de dimensions incompleto (!= 5), la
migration ABORTA con `RAISE EXCEPTION` (transactional DDL, rollback
entero).
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20260518_0023"
down_revision: str | None = "20260518_0022"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


_DIMENSIONS = ("novelty", "sensicality", "pragmaticality", "cierre_resolucion", "desarrollo_personajes")


def upgrade() -> None:
    # 0. gen_random_uuid() vive en pgcrypto en PG<13 y es nativo en PG13+.
    # Asegurarse de tener la extension habilitada por las dudas (idempotente).
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")

    # 1. CREATE TYPE judge_dimension (idempotente).
    labels = ", ".join(f"'{d}'" for d in _DIMENSIONS)
    op.execute(
        f"DO $$ BEGIN CREATE TYPE judge_dimension AS ENUM ({labels}); "
        "EXCEPTION WHEN duplicate_object THEN NULL; END$$;"
    )

    # 2. CREATE TABLE.
    op.execute(
        """
        CREATE TABLE judge_dimension_scores (
            judge_evaluation_id UUID NOT NULL REFERENCES judge_evaluations(id) ON DELETE CASCADE,
            dimension judge_dimension NOT NULL,
            score INTEGER NOT NULL,
            explanation TEXT,
            missing_for_excellence TEXT,
            PRIMARY KEY (judge_evaluation_id, dimension),
            CONSTRAINT ck_judge_dimension_score_range CHECK (score BETWEEN 1 AND 10)
        )
        """
    )

    # 3. BACKFILL judge_evaluations desde story_pairs.judge_eval_a/b.
    #    Insertamos un row por cada (pair, side) que tenga blob no-nulo
    #    y que aun no tenga judge_evaluation correspondiente (UNIQUE en
    #    story_generation_id evita duplicar). El blob se guarda intacto
    #    en payload_json + evaluation_json (esta ultima sera dropped
    #    en migration 0025 pero la replicamos para audit).
    op.execute(
        """
        INSERT INTO judge_evaluations (
            id, story_generation_id, run_id, source, mode_id, judge_model,
            payload_json, evaluation_json, schema_version, created_at, updated_at
        )
        SELECT
            gen_random_uuid(),
            sg.id,
            sg.run_id,
            'evaluator_public'::story_source,
            sg.mode_id::text,
            COALESCE(sp.judge_eval_a -> 'metadata' ->> 'judge_model', 'gemini-3.1-pro-preview'),
            sp.judge_eval_a,
            sp.judge_eval_a,
            1,
            sp.created_at,
            sp.created_at
        FROM story_pairs sp
        JOIN story_generations sg ON sg.id = sp.story_a_id
        WHERE sp.judge_eval_a IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM judge_evaluations je WHERE je.story_generation_id = sg.id)
        """
    )
    op.execute(
        """
        INSERT INTO judge_evaluations (
            id, story_generation_id, run_id, source, mode_id, judge_model,
            payload_json, evaluation_json, schema_version, created_at, updated_at
        )
        SELECT
            gen_random_uuid(),
            sg.id,
            sg.run_id,
            'evaluator_public'::story_source,
            sg.mode_id::text,
            COALESCE(sp.judge_eval_b -> 'metadata' ->> 'judge_model', 'gemini-3.1-pro-preview'),
            sp.judge_eval_b,
            sp.judge_eval_b,
            1,
            sp.created_at,
            sp.created_at
        FROM story_pairs sp
        JOIN story_generations sg ON sg.id = sp.story_b_id
        WHERE sp.judge_eval_b IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM judge_evaluations je WHERE je.story_generation_id = sg.id)
        """
    )

    # 4. Audit pre-dimension-backfill: verificar que cada judge_evaluation
    #    tenga los 5 dimensions en al menos UNO de los 3 paths
    #    (evaluation.dimensions | winner_evaluation.dimensions | top-level
    #    dimensions). Si falla aborta toda la transaccion.
    op.execute(
        f"""
        DO $$
        DECLARE
            bad_count INTEGER;
        BEGIN
            SELECT COUNT(*) INTO bad_count
            FROM judge_evaluations je
            WHERE NOT (
                (je.payload_json -> 'evaluation' -> 'dimensions') ?& array[{",".join(repr(d) for d in _DIMENSIONS)}]
                OR (je.payload_json -> 'winner_evaluation' -> 'dimensions') ?& array[{",".join(repr(d) for d in _DIMENSIONS)}]
                OR (je.payload_json -> 'dimensions') ?& array[{",".join(repr(d) for d in _DIMENSIONS)}]
            );
            IF bad_count > 0 THEN
                RAISE EXCEPTION 'judge_evaluations rows con dimensions incompletas: %', bad_count;
            END IF;
        END$$;
        """
    )

    # 5. BACKFILL judge_dimension_scores. Por cada (judge_evaluation, dim)
    #    extraemos el score + rationale del primer path que matchee.
    for dim in _DIMENSIONS:
        op.execute(
            f"""
            INSERT INTO judge_dimension_scores (
                judge_evaluation_id, dimension, score, explanation, missing_for_excellence
            )
            SELECT
                je.id,
                '{dim}'::judge_dimension,
                COALESCE(
                    (je.payload_json -> 'evaluation' -> 'dimensions' ->> '{dim}')::int,
                    (je.payload_json -> 'winner_evaluation' -> 'dimensions' ->> '{dim}')::int,
                    (je.payload_json -> 'dimensions' ->> '{dim}')::int
                ),
                COALESCE(
                    je.payload_json -> 'evaluation' -> 'rationales' -> '{dim}' ->> 'explanation',
                    je.payload_json -> 'winner_evaluation' -> 'rationales' -> '{dim}' ->> 'explanation',
                    je.payload_json -> 'rationales' -> '{dim}' ->> 'explanation'
                ),
                COALESCE(
                    je.payload_json -> 'evaluation' -> 'rationales' -> '{dim}' ->> 'missing_for_excellence',
                    je.payload_json -> 'winner_evaluation' -> 'rationales' -> '{dim}' ->> 'missing_for_excellence',
                    je.payload_json -> 'rationales' -> '{dim}' ->> 'missing_for_excellence'
                )
            FROM judge_evaluations je
            WHERE NOT EXISTS (
                SELECT 1 FROM judge_dimension_scores ds
                WHERE ds.judge_evaluation_id = je.id AND ds.dimension = '{dim}'::judge_dimension
            )
            """
        )


def downgrade() -> None:
    # NOTA: el downgrade es lossy para los 70 judge_evaluations
    # backfilleados desde pair blobs: una vez creados no se distinguen
    # de rows "legitimos" sin un marker explicito. En dev usamos
    # round-trip solo para sanidad; en prod esta migration deberia ser
    # one-way (downgrade no se ejecuta).
    op.execute("DROP TABLE IF EXISTS judge_dimension_scores")
    op.execute("DROP TYPE IF EXISTS judge_dimension")
    # Eliminar los 70 judge_evaluations backfilleados (los que tienen
    # source='evaluator_public') es seguro porque hasta esta migration
    # no existian.
    op.execute("DELETE FROM judge_evaluations WHERE source = 'evaluator_public'::story_source")

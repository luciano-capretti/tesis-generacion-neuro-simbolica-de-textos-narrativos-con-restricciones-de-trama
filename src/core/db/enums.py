"""Enums Python espejando los PG ENUMs declarados en migration 0019.

Usar estos enums en signatures de dominio + schemas Pydantic + writes a la
DB en vez de strings libres. SQLAlchemy hace el cast `str ↔ enum` automatico
cuando el `Column` es `sa.Enum(MyEnum, name="pg_type_name", create_type=False)`.

`create_type=False` evita que SQLAlchemy intente recrear el tipo PG: solo
las migrations Alembic lo crean (idempotencia + control de versionado).

Ver `tests/unit/db/test_enums_pg_sync.py`: introspeccion verifica 1:1
entre estos enums y los PG types en cada test run.
"""

from __future__ import annotations

from enum import StrEnum

# ──────────────────────────────────────────────────────────────────────────────
# ENUMS · espejo de los PG ENUMs
# ──────────────────────────────────────────────────────────────────────────────


class StorySource(StrEnum):
    """Origen de una `story_generations` row.

    - `REQUERIMIENTO`: cuento generado por usuario autenticado vía /api/story.
    - `EVALUADORES`: cuento generado por usuario autenticado en el page admin
      `/evaluadores` (comparacion de interleavings con `comparison_payload`).
      Agregado en migration 0042 (CO-23).
    - `EVALUATOR_PUBLIC`: cuento generado en el flow del evaluator público
      (sin user_id; vive como mitad de un `story_pairs`).

    Tambien se usa en `judge_evaluations.source` para indicar el contexto en
    el que se ejecutó el juez (unificado en migration 0020; antes era 'app'
    para el flow autenticado).
    """

    REQUERIMIENTO = "requerimiento"
    EVALUADORES = "evaluadores"
    EVALUATOR_PUBLIC = "evaluator_public"


class StoryMode(StrEnum):
    """Modo de generación de cuento (0..4) — set fijo de la tesis.

    Comparte semántica con los 5 modos descritos en
    `src/story_engine/modes/` (mode0..mode4). Si se agrega un modo, hay
    que tocar tanto el ENUM PG (ALTER TYPE) como el modulo Python.
    """

    MODE_0 = "0"
    MODE_1 = "1"
    MODE_2 = "2"
    MODE_3 = "3"
    MODE_4 = "4"


class PairType(StrEnum):
    """Tipo de par cross-modo en evaluator-public.

    Set definido por la tesis (3 pares con sentido analitico: modo base 0
    vs modos 3/4 con interleaving, y 3 vs 4 entre interleavers).
    """

    ZERO_VS_THREE = "0v3"
    ZERO_VS_FOUR = "0v4"
    THREE_VS_FOUR = "3v4"


# Bounds del puntaje de la rubrica LaaJ (5 dimensiones, entero 1..10).
# Viven en core porque el CheckConstraint de `judge_dimension_scores`
# (en `evaluation_models.py`) los necesita y core no debe depender de
# domains. `src/domains/evaluation/judge_dimensions.py` los re-exporta
# para que el codigo de dominio los siga importando desde su lugar
# logico (LaaJ).
JUDGE_SCORE_MIN = 1
JUDGE_SCORE_MAX = 10


class JudgeDimension(StrEnum):
    """Dimension de la rubrica del juez LaaJ (5 valores cerrados de la tesis).

    Espeja `src/domains/evaluation/judge_dimensions.py:DIMENSIONS` y el PG
    ENUM `judge_dimension` creado en migration 0023. Es PK parcial de
    `judge_dimension_scores` (junto con `judge_evaluation_id`).
    """

    NOVELTY = "novelty"
    SENSICALITY = "sensicality"
    PRAGMATICALITY = "pragmaticality"
    CIERRE_RESOLUCION = "cierre_resolucion"
    DESARROLLO_PERSONAJES = "desarrollo_personajes"


class PairSide(StrEnum):
    """Lado del par en una `pair_evaluations` row (evaluator-public).

    `A` y `B` corresponden a `story_pairs.story_a_id` / `story_b_id`. Es PK
    parcial de `pair_dimension_scores` (junto con `pair_evaluation_id` y
    `dimension`). Espeja el PG ENUM `pair_side` creado en migration 0026.
    """

    A = "A"
    B = "B"


class RevisionAuthorKind(StrEnum):
    """Autor de una `story_revisions` row.

    - `USER`: edición manual del autor humano.
    - `LLM`: edición sugerida por el LLM (aceptada).
    - `SYSTEM`: revisión inicial creada por el sistema al persistir el cuento.
    """

    USER = "user"
    LLM = "llm"
    SYSTEM = "system"


def enum_values(enum_cls: type[StrEnum]) -> list[str]:
    """Helper para `sa.Enum(..., values_callable=...)`.

    Por default SQLAlchemy serializa el `.name` del enum (ej. `MODE_0`),
    no su `.value` (ej. `'0'`). PG ENUM espera el valor literal definido
    en `CREATE TYPE`, asi que necesitamos forzar el callable.
    """
    return [m.value for m in enum_cls]


__all__ = [
    "JUDGE_SCORE_MAX",
    "JUDGE_SCORE_MIN",
    "JudgeDimension",
    "PairSide",
    "PairType",
    "RevisionAuthorKind",
    "StoryMode",
    "StorySource",
    "enum_values",
]

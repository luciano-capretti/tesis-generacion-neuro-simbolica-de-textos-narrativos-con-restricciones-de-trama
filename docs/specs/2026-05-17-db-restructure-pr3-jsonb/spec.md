# Spec: PR-DB3 — Normalización JSONB del juez

## Objetivo

Eliminar el acoplamiento de "blob JSONB" en las evaluaciones del juez (LaaJ) y en `story_pairs.judge_eval_*`. Cada dimensión de la rúbrica (5 enteros 1..10 + 2 textos por dimensión) hoy vive dentro de `judge_evaluations.payload_json` y debe pasar a una tabla relacional `judge_dimension_scores` con FK + UNIQUE + CHECK. También consolidamos los dos canales paralelos de blob (`evaluation_json` + `multi_eval_payload_json`) y migramos `story_pairs.judge_eval_a` / `judge_eval_b` a FKs hacia `judge_evaluations` (no más blob duplicado por par).

Esto descontamina:
- queries del admin que hoy iteran 3 JSONBs distintos según el caso,
- correlación humano↔LaaJ (la usa la tesis), que va a poder hacerse con SQL JOIN puro,
- tipado: cada score deja de ser `int | None | str` (lo que venga del LLM) para ser `INT CHECK (score BETWEEN 1 AND 10)` con `NOT NULL`.

User story implícito: como investigador, quiero correr `SELECT dimension, AVG(score) FROM judge_dimension_scores GROUP BY dimension` sin escribir SQL `jsonb_array_elements`.

## Supuestos

1. **No se hace one-way migration destructiva del blob original.** `payload_json` se preserva como source-of-truth (audit trail del LLM) — sólo agregamos columnas/tablas derivadas. Confirmar si querés que en este PR ya droppee `evaluation_json` y `multi_eval_payload_json` (están vacíos / nullos según audit: 0 rows tienen `evaluation_json IS NOT NULL` o `multi_eval_payload_json` con objeto válido, todos son escalares `null`).
2. **Las 5 dimensiones son cerradas para la tesis** (`novelty`, `sensicality`, `pragmaticality`, `cierre_resolucion`, `desarrollo_personajes`). Ya viven en `src/domains/evaluation/judge_dimensions.py:DIMENSIONS`. Se promueven a PG ENUM `judge_dimension`.
3. **El backfill puede leer `payload_json['evaluation']['dimensions']` y `['rationales']`** (shape verificado en audit: rows recientes lo tienen así). Los 14 rows con `evaluation_type='multi'` viven en otro path (`winner_evaluation`); la migration audita ambos paths y aborta si encuentra shape inesperado.
4. **`story_pairs.judge_eval_a/b` ya no son blob LaaJ** — el flow del evaluator público ya escribe en `judge_evaluations` con `source='evaluator_public'`. Confirmar leyendo el código antes de droppear las 2 columnas JSONB.
5. **`story_generations.response_json` mete tokens + finish_reason + texto crudo** — los 3 primeros se extraen a columnas tipadas; `text` queda como blob.
6. **FE no se toca en este PR**: el admin dashboard lee del backend, y los endpoints siguen devolviendo el mismo shape (la fuente cambia de "leer JSONB" a "JOIN tabla normalizada", pero el response Pydantic queda igual).

## Stack

- **Python** 3.11+ — SQLAlchemy 2.x (`Mapped`, `mapped_column`, `relationship`), Pydantic 2.x.
- **PostgreSQL** 16 + **Alembic** para migrations incrementales (0023..0025).
- **PG ENUM** nativo para `judge_dimension` (set cerrado, ya hay precedente en PR-DB2 con `story_source`/`story_mode`/`pair_type`/`revision_author_kind`).
- **Pydantic 2.x** para validar el shape del blob antes del backfill / en la nueva ruta de write del repo.
- Sin dependencias nuevas.

## Comandos

```bash
# Levantar
docker compose up --build

# Tests (ephemeral DB)
docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q

# Migration round-trip
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web alembic upgrade head
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web alembic downgrade -1
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web alembic upgrade head

# Lint + typing
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format .
docker compose exec -T web mypy --config-file mypy.ini src/core src/domains/auth

# Audit pre-backfill (verifica shape del JSONB existente)
MSYS_NO_PATHCONV=1 docker compose exec -T -e PGPASSWORD=tesis db psql -U tesis -d tesis -c "SELECT jsonb_object_keys(payload_json) AS k, COUNT(*) FROM judge_evaluations WHERE jsonb_typeof(payload_json)='object' GROUP BY 1;"
```

## Estructura del proyecto

```
src/
  core/db/
    enums.py                       <- agregar JudgeDimension StrEnum
    models/
      evaluation_models.py         <- nueva clase JudgeDimensionScore + drop judge_eval_a/b en pairing_models
      pairing_models.py            <- drop judge_eval_a/b (FKs van vía story_a_id/b_id -> story_generations -> judge_evaluations 1:1)
      story_models.py              <- StoryGeneration: extraer prompt_tokens / completion_tokens / total_tokens / finish_reason
  domains/evaluation/
    repositories/judge_evaluations_repository.py   <- upsert ahora escribe N filas en judge_dimension_scores
    schemas.py                                      <- JudgeEvaluationResponse arma desde tabla normalizada
    judge_dimensions.py                             <- ya existe DIMENSIONS, reusar
  domains/stories/services/story/
    generation_service.py          <- extraer tokens del response del LLM al hacer upsert
    pairs.py                       <- leer score de judge_evaluations vía FK (sin blob)

alembic/versions/
  20260518_0023_create_judge_dimension_scores.py   <- CREATE TYPE + CREATE TABLE + backfill
  20260518_0024_extract_story_gen_tokens.py        <- ALTER + UPDATE backfill
  20260518_0025_drop_legacy_json_columns.py        <- DROP evaluation_json + multi_eval_payload_json + judge_eval_a/b (último — reversible)

tests/unit/
  db/test_judge_dimension_scores.py        <- round-trip + FK CASCADE + UNIQUE
  evaluation/test_judge_evaluations_repository.py  <- ya existe, ampliar para verificar la tabla normalizada
```

## Estilo de código

Sigue las convenciones del repo (CLAUDE.md + skills `postgresql-table-design`, `python-type-safety`, `python-code-style`, `pydantic`, `python-design-patterns`).

Ejemplo del modelo nuevo:

```python
class JudgeDimensionScore(Base):
    """Score por dimensión de una evaluación LaaJ. 5 filas por judge_evaluation
    (una por dimensión: novelty, sensicality, pragmaticality, cierre_resolucion,
    desarrollo_personajes). El blob original vive en
    `judge_evaluations.payload_json` como audit trail."""

    __tablename__ = "judge_dimension_scores"

    judge_evaluation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("judge_evaluations.id", ondelete="CASCADE"),
        primary_key=True,
    )
    dimension: Mapped[JudgeDimension] = mapped_column(
        Enum(JudgeDimension, name="judge_dimension", create_type=False,
             native_enum=True, values_callable=enum_values),
        primary_key=True,
    )
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    missing_for_excellence: Mapped[str | None] = mapped_column(Text, nullable=True)

    __table_args__ = (
        CheckConstraint(
            f"score >= {SCORE_MIN} AND score <= {SCORE_MAX}",
            name="ck_judge_dimension_score_range",
        ),
    )
```

- Identificadores Python en inglés; comentarios y docstrings en español.
- Comentarios solo cuando el WHY no es obvio.
- Excepciones tipadas (`openai.AuthenticationError`, `DomainError`); nunca `except Exception:` bare.
- Schemas Pydantic `Create`/`Update`/`Response` separados; importar `SCORE_MIN/SCORE_MAX` de `src.domains.evaluation.judge_dimensions`.

## Estrategia de testing

- **Migration round-trip** (`alembic upgrade head` + `downgrade -1` + `upgrade head`) en cada migration 0023/0024/0025.
- **Audit pre-backfill** dentro de la migration: cuenta rows con shape inesperado y aborta si > 0.
- **Tests unit nuevos** bajo `tests/unit/db/`:
  - `test_judge_dimension_scores.py`: round-trip CRUD (5 dims por eval), FK CASCADE al borrar judge_evaluation, UNIQUE (judge_evaluation_id, dimension) rechaza duplicados, CHECK score range rechaza 0 y 11.
- **Tests existentes**: ampliar `tests/unit/evaluation/test_judge_evaluations_repository.py` para que verifique que `upsert()` escribe 5 filas en `judge_dimension_scores`.
- **Smoke manual final**: generar 1 cuento mode 4 + 1 par evaluator-public; confirmar que `judge_dimension_scores` tiene 5 filas por cada `judge_evaluation` creada.
- mypy strict sigue verde en canarios (`src/core`, `src/domains/auth`); ruff limpio.

## Límites

- **Siempre**: aplicar `postgresql-table-design` (FK con CASCADE explícito, UNIQUE constraint, CHECK score range, ENUM nativo para `dimension`, índice en FK aunque PK compuesta ya lo dé); preservar `payload_json` como audit trail del LLM; round-trip de cada migration verificado antes de commit; ruff + tests verdes antes de cada commit.
- **Preguntar primero**: si el shape de `payload_json` legacy tiene dimensiones faltantes (ej. una run sólo tiene 4 dims), antes de skippear vs. abortar el backfill; si querés que el `response_json` extraído se renombre (`llm_response_json`) o no.
- **Nunca**: dropear `payload_json` (blob = audit trail, queda forever); tirar la DB local (`down -v` / `DROP DATABASE tesis`); aplicar migration en prod sin smoke (este PR queda en branch hasta que termine PR-DB4 y mergeemos todo a main); cambiar el FE en este PR (los endpoints devuelven el mismo shape Pydantic — el cambio es interno).

## Criterios de éxito

1. Tabla `judge_dimension_scores` creada con PK `(judge_evaluation_id, dimension)`, FK CASCADE, ENUM `judge_dimension`, CHECK 1..10.
2. Backfill: 100% de los `judge_evaluations` existentes que tengan dimensiones en su `payload_json` quedan con sus 5 filas. Audit pre-backfill confirma 0 shape-mismatch.
3. `story_generations` con columnas `prompt_tokens INT NULL`, `completion_tokens INT NULL`, `total_tokens INT NULL`, `finish_reason VARCHAR(32) NULL`. Backfill desde `response_json` (los que estén poblados).
4. `story_pairs.judge_eval_a` + `judge_eval_b` droppedas. `pairs.py` lee score vía `story_a_id`/`b_id` → `judge_evaluations` 1:1.
5. `judge_evaluations.evaluation_json` + `multi_eval_payload_json` droppedas. Sólo queda `payload_json` (audit) + columnas tipadas + tabla normalizada.
6. Repository `JudgeEvaluationsRepository.upsert()` escribe atómicamente la row + N filas en `judge_dimension_scores`.
7. `JudgeEvaluationResponse` Pydantic se arma desde la tabla normalizada (no más parse de blob).
8. Round-trip alembic OK en cada migration.
9. Tests: 202 baseline + ~6-8 nuevos verde.
10. mypy strict OK en canarios; ruff limpio.
11. Smoke manual: 1 cuento mode 4 + 1 par evaluator-public → DB tiene 5 + 10 filas nuevas en `judge_dimension_scores`.
12. CO-7 actualizado marcando PR-DB3 cerrado.

## Preguntas abiertas

1. ¿Querés que en este mismo PR también droppee `evaluation_json` y `multi_eval_payload_json` (están vacíos según audit), o las dejamos como columnas zombi por un PR más por las dudas?
2. ¿Renombrar `story_generations.response_json` → `llm_response_json` mientras estamos en eso, o queda como está? (Si renombramos, el FE no se entera porque no toca esa columna directamente — el dashboard lee del response Pydantic.)
3. La rama de este PR mergea de vuelta a `refactor/db-restructure` (no a `main`). Confirmado por chat. Mismo flujo para PR-DB4: nueva rama hija → merge a `refactor/db-restructure` → al final TODO se mergea junto a `main`.

# Spec: PR-NORM1 — Normalizar rúbricas humanas a tablas tipadas

## Objetivo

Normalizar las 3 columnas JSONB que guardan **rúbricas humanas con shape fijo de 5 dimensiones × 1-10 puntos** a tablas relacionales tipadas, replicando el patrón ya consolidado por `judge_dimension_scores` (PR-DB3).

**Columnas atacadas**:
1. `pair_evaluations.scores_a` (JSONB) + `pair_evaluations.scores_b` (JSONB) — rúbrica humana en evaluator-public (5 dims × 2 sides = 10 valores por eval).
2. `human_evaluation_records.payload_json.scores` (JSONB anidado) — rúbrica humana en el flow `/requerimiento` post-Paso 4 (5 dims).

**Resultado**:
- Dos tablas nuevas: `pair_dimension_scores` (PK compuesta `(pair_evaluation_id, side, dimension)`) y `human_evaluation_dimension_scores` (PK compuesta `(human_evaluation_id, dimension)`).
- CHECK constraints garantizan score ∈ [1,10] a nivel SQL (hoy validado solo en Python).
- PG ENUM `judge_dimension` reusado (5 valores, existe desde PR-DB3).
- PG ENUM nuevo `pair_side` (`A` | `B`).
- Backfill atómico de toda la data histórica con audit previo.
- `payload_json` en `human_evaluation_records` queda como **audit trail** (mantiene `document_snapshot`, `saved_at`, `source`); `scores_a`/`scores_b` se DROPean (no son audit, son data viva).
- Repositorios y schemas Pydantic alineados: validación al boundary HTTP, repos reciben modelos validados.
- `mypy --strict` activado en `src/domains/evaluation/*` (avance de CO-2).

## Supuestos

1. **Toda la data histórica de `pair_evaluations` tiene exactamente las 5 dims canónicas** (`novelty`, `sensicality`, `pragmaticality`, `cierre_resolucion`, `desarrollo_personajes`). El audit previo en la migration 0026 lo verifica — si encuentra rows con keys faltantes o nombres legacy (ej. `creativity`), aborta con mensaje claro para corrección manual antes de continuar.
2. **`human_evaluation_records.payload_json.scores` tiene la misma forma**. Misma verificación en migration 0027.
3. El FE de evaluator-public envía y consume `scores_a` y `scores_b` como dict `{dim: int}`. El endpoint POST `/api/public/pairs/{id}/evaluate` recibe ese shape; el GET `/api/admin/pair-evaluations/...` lo devuelve. **El contrato de la API NO cambia** — los routers reconstruyen el dict desde las filas relacionales.
4. El FE de `/requerimiento` envía `scores` como dict idéntico en el endpoint POST `/api/evaluation/save`. Mismo contrato preservado.
5. Tiempo del PR: ~6h (3h schema + backfill + tests, 2h refactor de repos + boundary, 1h mypy strict del dominio).
6. **No se pierde data NI campos**: backup SQL ya tomado en `backups/db-pre-normalization-2026-05-17.sql`; cada migration es reversible (downgrade reconstruye los JSONB desde las tablas nuevas). **Garantía explícita**: el universo real de keys que aparece en `scores_a`/`scores_b`/`payload_json.scores` se enumera con `SELECT jsonb_object_keys(...)` antes del backfill, y CADA key encontrada tiene destino (columna tipada o fila relacional). Si aparece un key fuera del set canónico → abortar y preguntar antes de continuar.

## Universo de campos a preservar (auditoría pre-backfill)

| Origen | Keys esperados | Destino | Cobertura |
|---|---|---|---|
| `pair_evaluations.scores_a` | `novelty`, `sensicality`, `pragmaticality`, `cierre_resolucion`, `desarrollo_personajes` (5 ints) | 5 filas en `pair_dimension_scores` con `side='A'` | 100% |
| `pair_evaluations.scores_b` | mismos 5 | 5 filas con `side='B'` | 100% |
| `human_evaluation_records.payload_json.scores` | mismos 5 | 5 filas en `human_evaluation_dimension_scores` | 100% |
| `human_evaluation_records.payload_json.{document_snapshot,saved_at,source,...}` | resto del JSON | **se preserva intacto en `payload_json`** (no se toca) | 100% |

Migration 0026/0027 corre `SELECT id, jsonb_object_keys(scores_a) ... EXCEPT VALUES (...canonical)` y aborta si el set no es exactamente el esperado. Esto garantiza que no se pierde ningún campo histórico.

## Stack

- PostgreSQL 16 + SQLAlchemy 2.x + Alembic.
- Pydantic 2.x para validación al boundary.
- pytest + pytest-asyncio para tests con DB ephemeral.
- mypy strict para `src/domains/evaluation`.
- ruff para lint/format.

## Comandos

```bash
# Migration round-trip (verificación pre-merge)
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -3
docker compose exec web alembic upgrade head

# Tests con bind mount (los cambios de tests no requieren rebuild)
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  --entrypoint "" web pytest tests/unit/ -q

# Mypy strict (canarios actuales + nuevo: src/domains/evaluation)
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation

# Ruff full
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  --entrypoint "" web ruff check .

# Smoke manual end-to-end
docker compose up --build
# 1. Generar 1 par evaluator-public via UI, evaluarlo humanamente (puntajes 1-10).
# 2. Generar 1 cuento /requerimiento (autenticado), evaluarlo humanamente (Paso 4).
# 3. Verificar en DB:
#    SELECT COUNT(*) FROM pair_dimension_scores WHERE pair_evaluation_id=<id>; -- 10
#    SELECT COUNT(*) FROM human_evaluation_dimension_scores WHERE human_evaluation_id=<id>; -- 5
#    \d pair_evaluations  -- no debe tener scores_a/scores_b
```

## Estructura del proyecto

Archivos nuevos:
```
alembic/versions/
  20260518_0026_create_pair_dimension_scores_with_backfill.py
  20260518_0027_create_human_eval_dim_scores_with_backfill.py
  20260518_0028_drop_legacy_pair_scores_columns.py
docs/specs/2026-05-17-db-normalization-pr1-human-rubrics/
  spec.md           (este archivo)
  plan.md
  tasks.md
tests/unit/evaluation/
  test_pair_evaluation_repository.py     (nuevo)
  test_human_evaluation_repository.py    (puede existir; expandir)
```

Archivos modificados:
```
src/core/db/enums.py
  + class PairSide(StrEnum): A, B
src/core/db/models/pairing_models.py
  + class PairDimensionScore(Base): PK compuesta + CHECK
src/core/db/models/evaluation_models.py
  + class HumanEvaluationDimensionScore(Base): PK compuesta + CHECK
src/domains/stories/repositories/pair_evaluation_repository.py
  + método upsert_scores(pair_eval_id, scores_a: dict, scores_b: dict) atómico
src/domains/evaluation/repositories/human_evaluation_repository.py
  + método upsert_scores(human_eval_id, scores: dict) atómico
  (mantiene payload_json existente sin tocar)
src/domains/evaluation/schemas.py
  + HumanEvaluationCreate, PairEvaluationCreate con Pydantic estricto
src/api/routers/public.py
  → POST /pairs/{id}/evaluate valida con PairEvaluationCreate antes de repo
src/api/routers/evaluation.py
  → POST /evaluation/save valida con HumanEvaluationCreate antes de repo
mypy.ini
  + sección [mypy-src.domains.evaluation.*] strict = True
docs/architecture/database.md
  + 2 tablas nuevas en el diagrama Mermaid
  + actualizar tabla de JSONB legítimos (-2 columnas)
```

## Estilo de código

Reusar el patrón consolidado por PR-DB3 (`_build_dimension_scores` en `judge_evaluations_repository.py`). Ejemplo del shape esperado:

```python
def upsert_scores(
    self,
    db: Session,
    *,
    pair_evaluation_id: UUID,
    scores_a: dict[JudgeDimension, int],
    scores_b: dict[JudgeDimension, int],
) -> None:
    """Reemplaza atomicamente las 10 filas (5 dims × 2 sides) del pair eval.

    Idempotente: DELETE existing + INSERT con SCORE_MIN/MAX validation.
    El CHECK score BETWEEN 1 AND 10 es la red de seguridad a nivel DB.
    """
    db.execute(
        delete(PairDimensionScore).where(
            PairDimensionScore.pair_evaluation_id == pair_evaluation_id
        )
    )
    rows = [
        PairDimensionScore(
            pair_evaluation_id=pair_evaluation_id,
            side=PairSide.A,
            dimension=dim,
            score=score,
        )
        for dim, score in scores_a.items()
    ] + [
        PairDimensionScore(
            pair_evaluation_id=pair_evaluation_id,
            side=PairSide.B,
            dimension=dim,
            score=score,
        )
        for dim, score in scores_b.items()
    ]
    db.add_all(rows)
    db.flush()
```

- Mapped[T] + mapped_column() (sin Column() viejo).
- Identifiers en inglés, comentarios en español.
- Sin Co-Authored-By en commits.

## Estrategia de testing

- Framework: pytest + pytest-asyncio, DB ephemeral (cada test arranca con TRUNCATE).
- Cobertura por archivo nuevo:
  - **`test_pair_evaluation_repository.py`**:
    - `test_upsert_scores_inserts_10_rows`: 5 dims × A + 5 dims × B = 10 filas, FK CASCADE elimina al borrar pair_evaluation.
    - `test_upsert_scores_replaces_on_reupsert`: 2 upserts seguidos → 10 filas finales con valores del segundo.
    - `test_check_score_out_of_range_raises_integrity_error`: INSERT score=0 o 11 levanta IntegrityError.
    - `test_check_side_invalid_raises_integrity_error`: side='C' rechazado por PG ENUM.
    - Test del router via httpx ASGI: POST `/api/public/pairs/{id}/evaluate` con body válido devuelve 200; GET admin devuelve mismo shape que antes.
  - **`test_human_evaluation_repository.py`**:
    - `test_upsert_scores_inserts_5_rows`: 1 fila por dim.
    - `test_payload_json_preserves_audit_fields`: `document_snapshot`, `saved_at`, `source` siguen en `payload_json` post-refactor.
    - `test_check_score_out_of_range_raises`: igual.
- **No mockear DB**: tests pegan a la DB ephemeral real (patrón consolidado).
- LLM client mockeado por fixture global existente (no aplica aquí pero se mantiene).

## Límites

**Siempre**:
- DB backup antes del primer commit (ya hecho).
- Audit previo en cada migration que dropee columna (verifica que el backfill no perderá data).
- Mantener contrato HTTP idéntico (FE no se entera del cambio).
- Reutilizar `JudgeDimension` enum y `JUDGE_SCORE_MIN/MAX` constantes — no redefinir.
- Migrations reversibles (downgrade reconstruye JSONB desde tablas nuevas).
- `mypy --strict` 0 errors en `src/domains/evaluation` antes de cerrar.
- Ruff clean.
- Tests pasan al 100% antes de cada commit.

**Preguntar primero**:
- Si el audit previo encuentra >5 rows con dims inválidas o nombres legacy en JSONB existente (decisión de cómo limpiar).
- Si hay que cambiar el shape del endpoint público (debería no ser necesario, pero confirmar si surge).
- Si la migration 0028 (DROP) requiere downtime (no debería; cambio en cols nullable).

**Nunca**:
- `DROP TABLE` ni `TRUNCATE` sobre tablas con data viva.
- Dropear columna `payload_json` (es audit trail; sólo dropeamos `scores_a`/`scores_b`).
- Bypassear el CHECK 1-10 desde Python (la red SQL es la fuente de verdad).
- Hardcodear strings de dim/side — usar StrEnums.
- Commitear sin `ruff check` + `mypy strict` + tests verde.
- Saltar el ciclo SDD (SPECIFY → PLAN → TASKS → IMPLEMENT) sin OK explícito en cada gate.

## Criterios de éxito

- [ ] Migrations 0026/0027/0028 corren `upgrade head` + `downgrade -3` + `upgrade head` limpio sin warnings.
- [ ] `\d pair_evaluations` no muestra `scores_a` ni `scores_b`; `\d pair_dimension_scores` muestra PK compuesta + 2 CHECKs + FK CASCADE.
- [ ] `\d human_evaluation_dimension_scores` ídem.
- [ ] Backfill: `SELECT COUNT(*) FROM pair_dimension_scores` = `10 × COUNT(*) FROM pair_evaluations`.
- [ ] Backfill: `SELECT COUNT(*) FROM human_evaluation_dimension_scores` = `5 × COUNT(*) FROM human_evaluation_records WHERE payload_json ? 'scores'`.
- [ ] Tests 220+ verde (los actuales + nuevos sin regresiones).
- [ ] `mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation` → 0 errors.
- [ ] `ruff check .` clean.
- [ ] Smoke manual: 1 par humano evaluado + 1 human eval Paso 4 generan las filas relacionales esperadas; FE muestra los scores sin cambios visuales.
- [ ] `docs/architecture/database.md` actualizada con las 2 tablas nuevas + Mermaid + tabla JSONB legítimos shrinks por 2 (queda en 17).
- [ ] PR descripción incluye: link al spec, lista de migrations, comandos de verificación, smoke evidence.

## Preguntas abiertas

- Ninguna inicial. El plan macro ya fue validado por el usuario (opción "profundo pero pragmático" + "mypy strict en cada PR").

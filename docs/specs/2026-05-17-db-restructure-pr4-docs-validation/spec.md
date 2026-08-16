# Spec: PR-DB4 — Doc + validation boundary + tests de integración

## Objetivo

Cerrar el refactor integral de la DB (CO-7) con 3 frentes que no son cambios de schema sino higiene de código y documentación:

1. **Reescribir `docs/architecture/database.md`** para reflejar el schema post-PR-DB1/2/3 (16 tablas, ENUMs nativos, CHECK invariants, tabla normalizada `judge_dimension_scores`, columnas tipadas de tokens, soft-delete policy unificada).
2. **Mover validación Pydantic JSONB al boundary HTTP**: hoy los repos hacen `JudgeEvaluationPayload.model_validate(payload)` adentro del repo (acoplamiento incorrecto). El router debe validar el payload y pasarle al repo un modelo Pydantic ya validado.
3. **Tests de integración carry-over de PR-DB3**: `JudgeEvaluationsRepository.upsert` end-to-end, `pairs.generate_evaluator_pair` end-to-end, `extract_token_info` 4 casos, `_judge_avgs_by_story` con lista vacía.

User story: como desarrollador del repo, quiero leer `docs/architecture/database.md` y entender el schema actual sin tener que descubrirlo a la fuerza desde los models o las migrations.

## Supuestos

1. **El doc se reescribe entero**, no se actualiza incrementalmente. El doc actual cubre 10/16 tablas y está desactualizado en varios puntos (no menciona ENUMs, no menciona `judge_dimension_scores`, soft-delete fragmentado).
2. **Diagrama Mermaid sí o sí** — entity relationship diagram simple (16 nodos, FKs principales) que se renderiza en GitHub.
3. **Validación boundary**: la firma del repo `upsert(db, *, story_generation_id, run_id, payload: dict[str, Any])` cambia a `payload: JudgeEvaluationPayload` (Pydantic ya validado). El router hace `JudgeEvaluationPayload.model_validate(raw_dict)` antes de llamar al repo. Idem para `FeaturesPayload` en `StoryFeaturesRepository` + `CorpusFeaturesRepository`.
4. **Sin cambios de schema** — 0 migrations nuevas.
5. **Sin tocar el FE** — endpoints siguen recibiendo el mismo JSON.
6. **Rama**: `refactor/db-restructure-pr4` sale de `refactor/db-restructure` y mergea de vuelta a esa rama. Después de mergear PR-DB4 → cerramos el ciclo CO-7 mergeando `refactor/db-restructure` → `main`.

## Stack

- **Python** 3.11+, FastAPI, SQLAlchemy 2.x, Pydantic 2.x.
- **Mermaid** en markdown nativo para el diagrama ER (GitHub lo renderiza automáticamente).
- **pytest** + DB ephemeral existente (mismo patrón de `tests/unit/conftest.py`).
- Sin dependencias nuevas.

## Comandos

```bash
# Levantar
docker compose up --build

# Tests
docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q

# Lint + typing
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .
docker compose exec -T web mypy --config-file mypy.ini src/core src/domains/auth

# Smoke manual final (con refactor completo: PR-DB1+2+3+4):
# - 1 cuento /requerimiento mode 4
# - 1 par evaluator-public
# - Verificar admin /pairs y /generations
```

## Estructura del proyecto

```
src/
  api/routers/
    story.py                       <- valida JudgeEvaluationPayload + FeaturesPayload antes de pasar al repo
    evaluator_public.py            <- idem para pairs
  core/schemas/jsonb.py            <- siguen viviendo aca los Pydantic models (compartidos repo+router)
  domains/evaluation/repositories/judge_evaluations_repository.py
                                    <- signature: upsert(*, payload: JudgeEvaluationPayload)
  domains/stories/repositories/{story_features_repository,corpus_features_repository}.py
                                    <- signature: upsert(*, payload: FeaturesPayload)
docs/architecture/
  database.md                      <- reescrito al 100%
tests/unit/
  evaluation/test_judge_evaluations_repository.py   <- ampliar end-to-end
  stories/test_pairs.py                              <- ampliar (verificar 2 evals + 10 dims)
  stories/test_helpers.py                            <- nuevo (extract_token_info 4 casos)
  admin/test_metrics_repository.py                   <- agregar test de _judge_avgs_by_story con []
```

## Estilo de código

- Mismas convenciones del repo (CLAUDE.md + skills instaladas).
- Doc en español, código en inglés, comentarios solo cuando el WHY no es obvio.
- Tests siguen el patrón existente: `db_session`, `user_factory`, `story_generation_factory` (factories ya consolidadas).
- Diagrama Mermaid ASCII-friendly: una entidad por línea, FKs como flechas, sin styling fancy (legibilidad sobre estética).

Ejemplo de la nueva signature del repo:

```python
# Antes (acoplamiento: repo valida)
def upsert(self, db, *, story_generation_id, run_id, payload: dict[str, Any]):
    validated = JudgeEvaluationPayload.model_validate(payload)
    ...

# Despues (boundary: router valida, repo recibe modelo)
def upsert(self, db, *, story_generation_id, run_id, payload: JudgeEvaluationPayload):
    # No re-validation needed; el caller (router) ya garantizo el shape.
    ...
```

Router:

```python
# Antes
repo.upsert(db, story_generation_id=gid, run_id=rid, payload=raw_dict)

# Despues
validated = JudgeEvaluationPayload.model_validate(raw_dict)  # raises 422 si invalido
repo.upsert(db, story_generation_id=gid, run_id=rid, payload=validated)
```

## Estrategia de testing

- **Tests de integración nuevos** (~5 tests):
  - `test_judge_evaluations_repository.py::test_upsert_creates_one_eval_plus_five_dims` — happy path con payload válido, verifica 1 row en `judge_evaluations` + 5 en `judge_dimension_scores`.
  - `test_judge_evaluations_repository.py::test_upsert_replaces_dims_on_reupsert` — segunda upsert con scores distintos reemplaza atómicamente.
  - `test_pairs.py::test_generate_evaluator_pair_persists_two_judge_evals_with_dims` — post-call: 2 evals + 10 dims, vinculados via story_a_id/b_id.
  - `test_helpers.py::test_extract_token_info_handles_all_shapes` — parametrizado por shape (`llm_completion` / `llm_generation.usage` / ambos None / valores no-numéricos).
  - `test_metrics_repository.py::test_judge_avgs_by_story_empty_list` — early-return defendido.
- **mypy strict** sigue verde en canarios.
- **ruff** limpio.
- **Smoke manual end-to-end** post-merge a `refactor/db-restructure`.

## Límites

- **Siempre**: doc cubre las 16 tablas con su FK source/target; validation boundary respeta el patrón existente; tests con DB ephemeral; ruff + mypy verde antes de cada commit.
- **Preguntar primero**: si querés que también promueva strict a más módulos (CO-2 carry-over) en este mismo PR — yo voto NO, scope creep.
- **Nunca**: cambiar el schema (0 migrations); tocar el FE; mergear a main antes de cerrar el ciclo entero (`refactor/db-restructure` → main al final).

## Criterios de éxito

1. `docs/architecture/database.md` reescrito: cubre las 16 tablas + ENUMs nativos + CHECK constraints + tabla normalizada + soft-delete policy + diagrama Mermaid.
2. `JudgeEvaluationsRepository.upsert(payload: JudgeEvaluationPayload)` (no dict). Router `/api/story` valida antes de llamar.
3. Idem para `StoryFeaturesRepository.upsert(payload: FeaturesPayload)` y `CorpusFeaturesRepository.upsert(payload: FeaturesPayload)`.
4. 5 tests nuevos verde. Total post-PR: 214+ verde (209 baseline + 5).
5. mypy strict canarios OK; ruff full clean.
6. CO-7 cerrado en `docs/process/carry-over.md` con el refactor entero (PR-DB1..DB4).
7. PR-DB4 mergeado a `refactor/db-restructure`. Después: smoke + merge `refactor/db-restructure` → `main`.

## Preguntas abiertas

1. ¿Querés que el doc tenga también una sección de **migration history** (links a las migrations 0015..0025 con resumen 1-liner)? Útil para auditoría futura, pero duplica info que vive en `alembic/versions/`. Mi voto: link simple a `alembic/versions/` + comentario en cada tabla mencionando la migration que la introdujo.
2. ¿`extract_token_info` se mueve a algún lado más visible (ej. exportado desde el package `domains/stories/services/story/__init__.py`)? Por ahora vive en `helpers.py`; si lo testeamos, queda implicitamente "API". Mi voto: dejarlo en `helpers.py`, importar desde tests con full path.
3. PR-DB4 cierra CO-7. ¿Después mergeamos `refactor/db-restructure` → main en un único commit/PR final, o lo dejás en review?

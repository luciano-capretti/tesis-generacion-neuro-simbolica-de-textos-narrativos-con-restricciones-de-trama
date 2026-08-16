# Plan: PR-DB4 — Doc + validation boundary + tests de integración

Plan técnico para implementar el [spec](./spec.md). Cierra el ciclo CO-7. Sin migrations nuevas; sólo código + doc + tests.

## Decisiones cerradas (vía chat)

1. **`extract_token_info` queda en `helpers.py`** (no se promueve a package `__init__`). Tests lo importan con full path.
2. **Doc** con refs inline a las migrations 0015..0025 (sin sección dedicada de history; redundaría con `alembic/versions/`).
3. **Post-PR-DB4**: `refactor/db-restructure` → `main` en un único PR final que cierra CO-7.
4. **`artifact_paths_json` normalization**: NO se hace en este PR (queda como CO-9 carry-over, ROI bajo).

## Skills aplicadas

- `postgresql-table-design` — refleja en el doc el estado post-refactor (ENUMs, CHECK, partial indexes, normalización justificada).
- `pydantic` — modelos como contrato de boundary entre HTTP y dominio.
- `python-design-patterns` — separation of concerns: router valida, repo persiste; quita acoplamiento.
- `python-type-safety` — repos pasan a tipar `payload: JudgeEvaluationPayload` en lugar de `dict[str, Any]`. Mejora signature y mypy.
- `python-code-style` — ruff limpio antes de cada commit.
- `fastapi-templates` — el patrón de validación en el boundary es estándar FastAPI/Pydantic.
- `requesting-code-review` — al cerrar PR-DB4 disparar code review final antes del merge a main.
- `simplify` — pase final antes de cerrar el PR.

## Orden de implementación

5 pasos (G0..G5), cada uno = 1 commit. Cada paso es self-contained y verificable.

```
G0  SDD bundle (spec + plan + tasks) + push branch + draft PR
G1  Validation boundary: cambiar firma del repo + actualizar routers
    - JudgeEvaluationsRepository.upsert(payload: JudgeEvaluationPayload)
    - StoryFeaturesRepository.upsert(payload: FeaturesPayload)
    - CorpusFeaturesRepository.upsert(payload: FeaturesPayload)
    - Callers (routers + services) validan antes de llamar
G2  Tests de integracion (5 nuevos)
    - upsert e2e (1 + 5 dims)
    - upsert re-replace dims
    - pairs.generate_evaluator_pair (2 + 10 dims)
    - extract_token_info parametrizado (4 casos)
    - _judge_avgs_by_story con lista vacia
G3  Reescribir docs/architecture/database.md
    - 16 tablas con FK source/target + comentario "introducida en migration 00XX"
    - Seccion ENUMs nativos (story_source, story_mode, pair_type, revision_author_kind, judge_dimension)
    - Seccion CHECK constraints + invariantes (discriminator, pair both-or-neither, score range)
    - Seccion soft-delete policy unificada
    - Diagrama Mermaid ER
G4  Cierre CO-7 en carry-over + actualizar CLAUDE.md si hace falta
G5  Body del PR + push final + smoke manual end-to-end
```

## Detalle por paso

### G1 — Validation boundary

**Antes:**
```python
# repo
def upsert(self, db, *, story_generation_id, run_id, payload: dict[str, Any]) -> JudgeEvaluation:
    validated = JudgeEvaluationPayload.model_validate(payload)
    # ... usa validated
```

**Después:**
```python
# repo
def upsert(self, db, *, story_generation_id, run_id, payload: JudgeEvaluationPayload) -> JudgeEvaluation:
    # No re-validation. El caller (router) garantiza el shape.
    # ... usa payload directamente
```

**Callers que cambian (grep `JudgeEvaluationPayload\|FeaturesPayload\|judge_evaluations_repository\.upsert\|features_repository\.upsert`):**

- `src/api/routers/story.py` — donde se hace el upsert del juez en el flow `/api/story`.
- `src/domains/stories/services/story/generation_service.py` — donde llama al repo.
- `src/domains/stories/services/story/pairs.py` — el upsert que agregamos en PR-DB3 (líneas ~492).
- `src/domains/stories/services/story_disk.py` / scripts batch (si llaman directo al repo).

En cada caller: `validated = JudgeEvaluationPayload.model_validate(raw_dict)` antes de pasarle al repo. Si la validación falla, el router devuelve 422 automático; el service interno levanta `ValidationError`.

**Risk**: si algún caller pasaba un dict que NO matcheaba el schema y antes silenciosamente lo aceptaba, ahora rompe. Mitigación: tests existentes deberían fallar; si no fallan, no había mismatch.

### G2 — Tests integración (5)

Archivos:

- `tests/unit/evaluation/test_judge_evaluations_repository.py` (nuevo o ampliar):
  - `test_upsert_creates_one_eval_plus_five_dims` — payload con 5 dims → 1 row en `judge_evaluations` + 5 en `judge_dimension_scores`, scores correctos.
  - `test_upsert_replaces_dims_on_reupsert` — primera upsert con scores X, segunda con scores Y → `judge_dimension_scores` queda con Y (no X).
- `tests/unit/stories/test_pairs.py` (ampliar): `test_generate_evaluator_pair_persists_judge_evals` — usa `mock_llm_client` con response que devuelve scores válidos; post-call: 2 evals en `judge_evaluations` + 10 rows en `judge_dimension_scores`, linkeadas via `story_a_id`/`story_b_id`.
- `tests/unit/stories/test_helpers.py` (nuevo): `test_extract_token_info_handles_all_shapes` parametrizado:
  - `llm_completion` con tokens → extrae correcto.
  - `llm_generation.usage` con tokens → extrae correcto.
  - ambos None → todos los campos NULL.
  - valores no-numéricos en `prompt_tokens` (string) → ese campo NULL, otros OK.
- `tests/unit/admin/test_metrics_repository.py` (ampliar): `test_judge_avgs_by_story_empty_list` — `_judge_avgs_by_story(db, [])` devuelve `{}` sin tocar DB.

### G3 — Reescribir database.md

Estructura del doc:

```markdown
# Database — schema actual (post-CO-7)

## Overview
Stack + filosofía + referencia rápida.

## Diagrama ER (Mermaid)
[16 entidades + FKs principales]

## Dominios y tablas
### Auth — `users`, `sessions`
### Stories — `story_generations`, `story_documents`, `story_revisions`, `story_annotations`, `llm_text_suggestions`, `story_features`, `corpus_features`, `story_jobs`
### Evaluation — `human_evaluation_records`, `judge_evaluations`, `judge_dimension_scores`
### Pairing — `story_pairs`, `pair_evaluations`
### Admin/Audit — `user_activity_events`, `api_request_audit`

Por cada tabla:
- Propósito (1 oración).
- Columnas críticas (PK, FKs, discriminator).
- Constraints relevantes (CHECK, UNIQUE).
- Política soft-delete (sí/no, índice parcial).
- Migration de origen.

## ENUMs nativos (PG)
- `story_source`, `story_mode`, `pair_type`, `revision_author_kind`, `judge_dimension`

## CHECK constraints + invariantes
- Discriminator de `story_generations`.
- Integridad de `story_pairs` (both-or-neither).
- Range de `judge_dimension_scores.score`.
- Status sets (story_jobs, llm_text_suggestions, story_annotations).

## Soft-delete policy
Tabla unificada: qué tablas tienen `deleted_at`, índices parciales, behavior en queries.

## Migrations
Link a `alembic/versions/`. Resumen: cuáles migrations introdujo CO-7 (0015..0025).
```

### G4 — Cierre CO-7

`docs/process/carry-over.md`:
- CO-7 marcado ✅ completo.
- CO-9 nuevo: normalización pendiente de `story_generations.artifact_paths_json` (2 columnas tipadas, ROI bajo, hacer cuando se toque algo cercano).

CLAUDE.md: revisar si el bullet sobre "decisiones de diseño vivas" sigue apuntando a `docs/architecture/database.md`. Sí.

### G5 — Body PR + smoke

Body del PR resume los 4 frentes (validation, doc, tests, carry-over close). Smoke end-to-end final (con TODO el refactor aplicado):
- 1 cuento `/requerimiento` mode 4 → verifica `judge_dimension_scores` (5) + tokens + `judge_evaluations.payload_json`.
- 1 par evaluator-public → 2 evals + 10 dims.
- Admin `/pairs` y `/generations` responden con la nueva data normalizada.

## Riesgos y mitigaciones

- **R1 — Algún caller no testeado pasa dict malformado**: tests existentes + smoke manual lo cubren. Mitigación: mover validation incrementalmente (1 repo a la vez), correr tests entre cada cambio.
- **R2 — Diagrama Mermaid no renderiza bien en GitHub**: usar sintaxis básica (sólo entidades + FKs), no styling. Preview en VSCode antes de commit.
- **R3 — Doc se vuelve doc-stale rápido cuando agreguemos nuevas tablas**: el doc menciona "migration de origen" por tabla → cualquier diff futuro se detecta vs `alembic/versions/`.
- **R4 — Tests de integración requieren `mock_llm_client`**: el fixture global ya existe. Lo configuramos con response canned por test.

## Archivos a tocar

| Archivo | Cambio | Step |
|---|---|---|
| `docs/specs/2026-05-17-db-restructure-pr4-docs-validation/*.md` | SDD bundle | G0 |
| `src/domains/evaluation/repositories/judge_evaluations_repository.py` | signature change | G1 |
| `src/domains/stories/repositories/{story_features,corpus_features}_repository.py` | signature change | G1 |
| `src/api/routers/story.py` | validar antes de upsert | G1 |
| `src/domains/stories/services/story/generation_service.py` | validar antes de upsert | G1 |
| `src/domains/stories/services/story/pairs.py` | validar antes de upsert | G1 |
| `tests/unit/evaluation/test_judge_evaluations_repository.py` | 2 tests | G2 |
| `tests/unit/stories/test_pairs.py` | 1 test ampliado | G2 |
| `tests/unit/stories/test_helpers.py` | nuevo, parametrizado | G2 |
| `tests/unit/admin/test_metrics_repository.py` | 1 test | G2 |
| `docs/architecture/database.md` | reescrito 100% | G3 |
| `docs/process/carry-over.md` | CO-7 ✅, CO-9 nuevo | G4 |

## Verificación end-to-end

```bash
# Por cada commit:
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .
MSYS_NO_PATHCONV=1 docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
docker compose exec -T web mypy --config-file mypy.ini src/core src/domains/auth

# Smoke manual (G5):
# - generar /requerimiento mode 4
# - generar par /api/public/pairs
# - admin /pairs y /generations
```

## Acción inmediata (al salir de PLAN)

1. Tu OK al plan → avanzo a TASKS.
2. TASKS → tu OK → IMPLEMENT (G0 = commit SDD + push + abrir draft PR contra `refactor/db-restructure`).

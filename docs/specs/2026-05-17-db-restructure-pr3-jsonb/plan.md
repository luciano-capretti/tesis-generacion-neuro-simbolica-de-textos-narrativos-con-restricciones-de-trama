# Plan: PR-DB3 — Normalización JSONB del juez

Plan técnico para implementar el [spec](./spec.md). Decisiones cerradas vía chat:
1. **DROP** `evaluation_json` + `multi_eval_payload_json` en este PR (audit: 0 rows útiles).
2. **RENAME** `story_generations.response_json` → `llm_response_json` (claridad semántica).
3. Branch mergea de vuelta a `refactor/db-restructure` (no a main).

## Skills aplicadas

- `postgresql-table-design` — PK compuesta, FK CASCADE, UNIQUE implícita por PK, CHECK score range, ENUM nativo para set cerrado, índice automático por PK compuesta cubre `(judge_evaluation_id, dimension)`.
- `pydantic` — schemas Create/Response para el repo nuevo.
- `python-design-patterns` — separation of concerns: el repo expone `upsert(payload) → JudgeEvaluation` y persiste row + 5 dimension_scores en una sola transacción.
- `python-type-safety` — `JudgeDimension` StrEnum tipa el column del modelo; mypy strict sigue verde en canarios.
- `python-code-style` — ruff limpio antes de cada commit.

## Estrategia de migrations

3 migrations secuenciales. Cada una es **reversible**, **auditada pre-cambio** y **commiteada por separado** (commits chicos, fáciles de revertir si algo se rompe en smoke).

### Migration 0023 — `create_judge_dimension_scores`

**Upgrade**:
1. `CREATE TYPE judge_dimension AS ENUM ('novelty','sensicality','pragmaticality','cierre_resolucion','desarrollo_personajes')` (idempotente con `DO $$ ... EXCEPTION duplicate_object`).
2. `CREATE TABLE judge_dimension_scores`:
   - `judge_evaluation_id UUID NOT NULL REFERENCES judge_evaluations(id) ON DELETE CASCADE`
   - `dimension judge_dimension NOT NULL`
   - `score INT NOT NULL CHECK (score BETWEEN 1 AND 10)`
   - `explanation TEXT NULL`
   - `missing_for_excellence TEXT NULL`
   - `PRIMARY KEY (judge_evaluation_id, dimension)` (cubre UNIQUE + índice automático)
3. **Backfill** desde `payload_json`:
   - Pre-check: contar rows con `payload_json` que tienen `evaluation.dimensions` (path single) o `winner_evaluation.dimensions` (path multi). Loguear el count.
   - Abort si encuentra un row con dimensions parciales (ej. 3 de 5). Lo manejamos a mano si aparece.
   - Inserción atómica por row vía `INSERT ... SELECT jsonb_each` (SQL puro, sin Python en la migration).

**Downgrade**: `DROP TABLE judge_dimension_scores`, `DROP TYPE judge_dimension`.

### Migration 0024 — `extract_story_gen_tokens_and_rename_response`

**Upgrade**:
1. `ALTER TABLE story_generations ADD COLUMN prompt_tokens INT NULL, ADD COLUMN completion_tokens INT NULL, ADD COLUMN total_tokens INT NULL, ADD COLUMN finish_reason VARCHAR(32) NULL`.
2. **Backfill** desde `response_json` (los keys reales hay que confirmar mirando un row; spec asume `prompt_tokens` / `completion_tokens` / `total_tokens` / `finish_reason` dentro de `response_json.usage` o `response_json` plano — auditar antes de escribir el UPDATE).
3. `ALTER TABLE story_generations RENAME COLUMN response_json TO llm_response_json`.

**Downgrade**: rename inverso + drop de las 4 columnas nuevas. Backfill no se revierte (no hay forma sin perder los blobs originales — pero los blobs siguen en `llm_response_json` → `response_json`, así que la info no se pierde).

**Code change acompañante** (commit junto):
- `src/core/db/models/story_models.py` — `response_json` → `llm_response_json` + columnas tipadas.
- `src/domains/stories/services/story/generation_service.py` — al hacer upsert, extraer `prompt_tokens` / etc. del response del LLM.
- Repositorios y queries del admin que lean `response_json` → renombrar a `llm_response_json`.

### Migration 0025 — `drop_legacy_jsonb_columns`

**Upgrade**:
1. `ALTER TABLE judge_evaluations DROP COLUMN evaluation_json, DROP COLUMN multi_eval_payload_json`.
2. `ALTER TABLE story_pairs DROP COLUMN judge_eval_a, DROP COLUMN judge_eval_b`.

**Downgrade**: re-create las 4 columnas como JSONB nullable (sin backfill — quedan NULL; es lossy pero acceptable para round-trip en dev).

**Code change acompañante**:
- `src/core/db/models/evaluation_models.py` — drop `evaluation_json`, `multi_eval_payload_json`.
- `src/core/db/models/pairing_models.py` — drop `judge_eval_a`, `judge_eval_b`.
- `src/domains/evaluation/repositories/judge_evaluations_repository.py` — upsert ya no escribe blobs paralelos.
- `src/domains/stories/services/story/pairs.py` — lee score del par vía `story_a_id`/`b_id` → `judge_evaluations` 1:1 (JOIN), no del blob.
- Schemas Pydantic: `JudgeEvaluationResponse` se arma desde la tabla normalizada (query helper en el repo).

## Orden de implementación

Estricto, con verificación entre pasos:

```
E0  SDD bundle (spec + plan + tasks) + push branch + draft PR  (this commit)
E1  src/core/db/enums.py — agregar JudgeDimension StrEnum + actualizar __all__
E2  Migration 0023 (CREATE TYPE + CREATE TABLE + backfill)
    - audit pre-backfill por SQL
    - round-trip alembic
    - tests db nuevos (round-trip CRUD, FK CASCADE, UNIQUE, CHECK)
E3  Code: src/core/db/models/evaluation_models.py — JudgeDimensionScore + relationship
    - upsert del repo escribe N filas en la nueva tabla
    - tests existentes (test_judge_payload_parsing, etc.) verdes
E4  Migration 0024 (extract tokens + rename response_json)
    - audit shape del response_json antes de escribir UPDATE
    - round-trip alembic
    - tests verdes
E5  Code: models + generation_service + admin queries renombran response_json
E6  Migration 0025 (drop legacy JSONB columns)
    - drop evaluation_json / multi_eval_payload_json / judge_eval_a / judge_eval_b
    - round-trip alembic
E7  Code: drop refs a las 4 columnas droppedas
    - JudgeEvaluationResponse desde tabla normalizada
    - pairs.py lee vía JOIN no blob
    - tests verdes
E8  Cierre: mypy + ruff + smoke manual + CO-7 update
E9  Push final + body del nuevo PR
```

Cada paso E2..E8 es un commit. Si algo rompe, sólo se revierte ese commit.

## Riesgos y mitigaciones

- **R1** — Shape del `payload_json` no es uniforme entre rows (algunas con `evaluation.dimensions`, otras con `winner_evaluation.dimensions`).
  **Mitigación**: la migration 0023 audita ambos paths antes de insertar. Si encuentra rows que no matchean ninguno de los dos, ABORTA con `RAISE EXCEPTION` y se debuggea a mano.

- **R2** — Algún caller del backend lee `judge_eval_a/b` directo y queda colgado al droppear las columnas (migration 0025).
  **Mitigación**: antes de E6, grep exhaustivo de `judge_eval_a`, `judge_eval_b`, `evaluation_json`, `multi_eval_payload_json`, `response_json` en todo `src/` y migrar cada caller a la nueva ruta. Hacer el grep PRIMERO en E5 antes de droppear.

- **R3** — `response_json` rename rompe queries SQL crudo (no parseadas por SQLAlchemy ORM).
  **Mitigación**: grep `response_json` en todo `src/` y `tools/`. Las queries en `admin/repositories/*` que lean este field deben renombrarse en E5 (mismo commit que la migration 0024 o inmediatamente después).

- **R4** — Tests existentes asumen blob en `payload_json` y se rompen.
  **Mitigación**: ampliar `tests/unit/evaluation/test_judge_evaluations_repository.py` para que use la API nueva del repo (que ya escribe en `judge_dimension_scores`); no hay tests que lean directo del blob — verificar con grep.

- **R5** — El `is_evaluated` flag de `story_pairs` se setea cuando hay submit humano (no LaaJ). Asegurarse de NO tocar esa lógica al droppear `judge_eval_a/b`.
  **Mitigación**: leer `src/domains/stories/services/story/pairs.py` antes de E7; la lógica de `is_evaluated` es ortogonal al juez.

- **R6** — Smoke manual (`/requerimiento` + `/api/public/pairs`) post-merge falla porque alguien dejó refs viejas a columnas droppedas.
  **Mitigación**: smoke obligatorio en E8 antes de marcar PR ready. Si rompe, se revierte E6/E7 (drop) y se vuelve a hacer con más auditoría.

## Archivos a tocar

| Archivo | Cambio | Step |
|---|---|---|
| `src/core/db/enums.py` | + `JudgeDimension` StrEnum | E1 |
| `alembic/versions/20260518_0023_*.py` | nuevo (CREATE TYPE + TABLE + backfill) | E2 |
| `src/core/db/models/evaluation_models.py` | + `JudgeDimensionScore` clase + `relationship`; drop `evaluation_json`/`multi_eval_payload_json` | E3 + E7 |
| `src/domains/evaluation/repositories/judge_evaluations_repository.py` | `upsert` escribe N filas; `get` arma response desde tabla normalizada | E3 + E7 |
| `src/domains/evaluation/schemas.py` | `JudgeEvaluationResponse` desde tabla | E7 |
| `alembic/versions/20260518_0024_*.py` | nuevo (extract tokens + rename) | E4 |
| `src/core/db/models/story_models.py` | rename + tokens cols; drop blob cols (post-0025) | E5 |
| `src/domains/stories/services/story/generation_service.py` | extraer tokens al upsert | E5 |
| `src/domains/admin/repositories/*.py` | refs a `response_json` → `llm_response_json` (grep first) | E5 |
| `alembic/versions/20260518_0025_*.py` | nuevo (drop 4 cols) | E6 |
| `src/core/db/models/pairing_models.py` | drop `judge_eval_a/b` | E7 |
| `src/domains/stories/services/story/pairs.py` | leer score vía JOIN no blob | E7 |
| `tests/unit/db/test_judge_dimension_scores.py` | nuevo (round-trip + FK + UNIQUE + CHECK) | E2 |
| `tests/unit/evaluation/test_judge_evaluations_repository.py` | ampliar para tabla normalizada | E3/E7 |
| `docs/process/carry-over.md` | cerrar PR-DB3 | E8 |

## Verificación end-to-end

```bash
# Después de cada migration:
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web alembic upgrade head
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web alembic downgrade -1
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web alembic upgrade head

# Después de cada code change:
MSYS_NO_PATHCONV=1 docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q

# Cierre (E8):
docker compose exec -T web mypy --config-file mypy.ini src/core src/domains/auth
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .

# Smoke manual (E8):
# - POST /requerimiento mode 4 → verificar judge_dimension_scores tiene 5 filas
# - POST /api/public/pairs → verificar 2 evals con 5 filas c/u (10 totales)
# - SELECT * FROM judge_dimension_scores WHERE judge_evaluation_id = '<id>' debe devolver 5 filas
```

## Acción inmediata (al salir de PLAN)

1. Tu OK a este plan → avanzo a TASKS.
2. TASKS → tu OK → IMPLEMENT (push branch + draft PR cuando arranquemos E1).

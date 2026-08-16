# Tasks: PR-DB3 — Normalización JSONB del juez

Tasks accionables derivadas del [plan](./plan.md). Cada una con Acceptance + Verify + Files. Una task = un commit. Si la verificación falla, se vuelve atrás antes de avanzar.

---

- [ ] **F0 — SDD bundle + push branch + draft PR**
  - Acceptance: spec.md + plan.md + tasks.md commiteados en `refactor/db-restructure-pr3`; rama pusheada a origin; draft PR abierto contra `refactor/db-restructure` (no contra main).
  - Verify: `gh pr view <num> --json baseRefName,headRefName,isDraft` → base=`refactor/db-restructure`, head=`refactor/db-restructure-pr3`, isDraft=true.
  - Files: `docs/specs/2026-05-17-db-restructure-pr3-jsonb/{spec,plan,tasks}.md`.

- [ ] **F1 — `JudgeDimension` StrEnum en `src/core/db/enums.py`**
  - Acceptance: `JudgeDimension` agregado con los 5 valores de `judge_dimensions.DIMENSIONS` (`novelty`, `sensicality`, `pragmaticality`, `cierre_resolucion`, `desarrollo_personajes`); incluido en `__all__`; mypy strict OK.
  - Verify: `docker compose exec -T web mypy --config-file mypy.ini src/core` → 0 errors; `pytest tests/unit/ -q` → 202 verde (no rompe nada).
  - Files: `src/core/db/enums.py`.

- [ ] **F2 — Migration 0023 `create_judge_dimension_scores` + backfill**
  - Acceptance:
    - `CREATE TYPE judge_dimension AS ENUM (...)` idempotente.
    - `CREATE TABLE judge_dimension_scores` con PK `(judge_evaluation_id, dimension)`, FK CASCADE, `score INT CHECK (1..10)`, `explanation TEXT NULL`, `missing_for_excellence TEXT NULL`.
    - Backfill desde `payload_json` (`evaluation.dimensions` path single + `winner_evaluation.dimensions` path multi).
    - Audit pre-backfill: `RAISE EXCEPTION` si encuentra row con dimensions parciales (≠ 5) o shape inesperado.
    - Round-trip alembic limpio.
  - Verify: `alembic upgrade head` + `downgrade -1` + `upgrade head` sin errores; `SELECT COUNT(*) FROM judge_dimension_scores` ≈ `5 * (rows con dimensiones backfilleables)`.
  - Files: `alembic/versions/20260518_0023_create_judge_dimension_scores.py`.

- [ ] **F3 — Modelo `JudgeDimensionScore` + repo upsert N filas + tests db**
  - Acceptance:
    - Clase `JudgeDimensionScore` en `evaluation_models.py` con `__tablename__='judge_dimension_scores'`, FK CASCADE a `judge_evaluations.id`, `dimension` mapped con `JudgeDimension` + `values_callable=enum_values`, `CheckConstraint(score 1..10)`, PK compuesta.
    - `JudgeEvaluation.dimension_scores` relationship `back_populates`.
    - `JudgeEvaluationsRepository.upsert(payload)` escribe atómicamente la row + 5 filas en `judge_dimension_scores` (transacción única).
    - Nuevos tests: `tests/unit/db/test_judge_dimension_scores.py` (round-trip CRUD, FK CASCADE elimina las 5 filas, UNIQUE rechaza duplicado de `(eval_id, dim)`, CHECK rechaza score=0 y score=11).
  - Verify: `pytest tests/unit/ -q` → 202+N verde; tests existentes de `test_judge_evaluations_repository.py` siguen verdes.
  - Files: `src/core/db/models/evaluation_models.py`, `src/domains/evaluation/repositories/judge_evaluations_repository.py`, `tests/unit/db/test_judge_dimension_scores.py`.

- [ ] **F4 — Migration 0024 `extract_story_gen_tokens_and_rename_response`**
  - Acceptance:
    - Audit previo de `response_json` shape (qué keys hay) hecho a mano antes de escribir el UPDATE.
    - `ALTER TABLE story_generations` agrega `prompt_tokens INT NULL`, `completion_tokens INT NULL`, `total_tokens INT NULL`, `finish_reason VARCHAR(32) NULL`.
    - Backfill desde keys identificados.
    - `RENAME COLUMN response_json TO llm_response_json`.
    - Round-trip alembic OK.
  - Verify: `alembic` round-trip; `SELECT COUNT(*) FROM story_generations WHERE total_tokens IS NOT NULL` > 0 (algunos rows backfilleados); el resto NULL (no había info).
  - Files: `alembic/versions/20260518_0024_extract_story_gen_tokens_and_rename_response.py`.

- [ ] **F5 — Code rename + extracción tokens en `generation_service`**
  - Acceptance:
    - `grep -rn response_json src/ tools/` → 0 matches (todo renombrado a `llm_response_json`).
    - `StoryGeneration` model: `response_json` → `llm_response_json` + 4 columnas tipadas.
    - `generation_service.upsert` (o el lugar equivalente) extrae `prompt_tokens` / `completion_tokens` / `total_tokens` / `finish_reason` del response del LLM al persistir.
    - Repos del admin que lean este field renombrados.
  - Verify: `pytest tests/unit/ -q` verde; smoke manual de `/requerimiento` mode 4 → en DB el nuevo cuento tiene `total_tokens > 0`.
  - Files: `src/core/db/models/story_models.py`, `src/domains/stories/services/story/generation_service.py`, `src/domains/admin/repositories/*.py` (los que apliquen).

- [ ] **F6 — Migration 0025 `drop_legacy_jsonb_columns`**
  - Acceptance:
    - `DROP COLUMN evaluation_json` + `DROP COLUMN multi_eval_payload_json` en `judge_evaluations`.
    - `DROP COLUMN judge_eval_a` + `DROP COLUMN judge_eval_b` en `story_pairs`.
    - Downgrade re-crea las 4 columnas JSONB nullable (lossy: no backfill).
    - Round-trip alembic OK.
  - Verify: `\d judge_evaluations` sin las 2 cols; `\d story_pairs` sin las 2 cols; round-trip clean.
  - Files: `alembic/versions/20260518_0025_drop_legacy_jsonb_columns.py`.

- [ ] **F7 — Code drop refs a 4 cols + Response desde tabla + pairs.py JOIN**
  - Acceptance:
    - `grep -rn -E "evaluation_json|multi_eval_payload_json|judge_eval_a|judge_eval_b" src/ tests/ tools/` → 0 matches.
    - `evaluation_models.py`: drop las 2 cols de `JudgeEvaluation`.
    - `pairing_models.py`: drop `judge_eval_a/b` de `StoryPair`.
    - `JudgeEvaluationResponse` Pydantic se arma desde `judge_dimension_scores` (no más blob parsing).
    - `src/domains/stories/services/story/pairs.py` lee score por par vía JOIN `story_pairs → story_generations → judge_evaluations` (no del blob).
  - Verify: `pytest tests/unit/ -q` verde; smoke `/api/public/pairs` devuelve score correcto.
  - Files: `src/core/db/models/{evaluation_models,pairing_models}.py`, `src/domains/evaluation/{schemas,repositories/judge_evaluations_repository}.py`, `src/domains/stories/services/story/pairs.py`.

- [ ] **F8 — Cierre: mypy + ruff + smoke + CO-7**
  - Acceptance:
    - `mypy --config-file mypy.ini src/core src/domains/auth` 0 errors.
    - `ruff check .` clean.
    - Smoke manual: 1 cuento mode 4 + 1 par evaluator-public → DB tiene 5 filas en `judge_dimension_scores` por el cuento, 10 filas por el par. `total_tokens` poblado en el cuento.
    - `docs/process/carry-over.md` actualizado: PR-DB3 marcado ✅ con resumen de migrations 0023..0025 + tabla nueva + 4 cols droppedas.
  - Verify: comandos en `## Comandos` del spec; psql cuenta filas post-smoke.
  - Files: `docs/process/carry-over.md`.

- [ ] **F9 — Body del PR + push final**
  - Acceptance: PR de `refactor/db-restructure-pr3 → refactor/db-restructure` con body que enumera las 3 migrations + cambios de código + verificación + scope/out-of-scope (PR-DB4 sigue siendo nueva rama hija).
  - Verify: `gh pr view <num>` muestra el body actualizado.
  - Files: ninguno (sólo `gh pr edit`).

---

## Resumen de archivos a tocar

| Archivo | Step |
|---|---|
| `docs/specs/2026-05-17-db-restructure-pr3-jsonb/*.md` | F0 |
| `src/core/db/enums.py` | F1 |
| `alembic/versions/20260518_0023_*.py` | F2 |
| `src/core/db/models/evaluation_models.py` | F3 + F7 |
| `src/domains/evaluation/repositories/judge_evaluations_repository.py` | F3 + F7 |
| `tests/unit/db/test_judge_dimension_scores.py` | F3 |
| `alembic/versions/20260518_0024_*.py` | F4 |
| `src/core/db/models/story_models.py` | F5 |
| `src/domains/stories/services/story/generation_service.py` | F5 |
| `src/domains/admin/repositories/*.py` | F5 |
| `alembic/versions/20260518_0025_*.py` | F6 |
| `src/core/db/models/pairing_models.py` | F7 |
| `src/domains/evaluation/schemas.py` | F7 |
| `src/domains/stories/services/story/pairs.py` | F7 |
| `docs/process/carry-over.md` | F8 |

## Verificación cruzada con plan

- E0 ↔ F0
- E1 ↔ F1
- E2 ↔ F2
- E3 ↔ F3
- E4 ↔ F4
- E5 ↔ F5
- E6 ↔ F6
- E7 ↔ F7
- E8 ↔ F8
- E9 ↔ F9

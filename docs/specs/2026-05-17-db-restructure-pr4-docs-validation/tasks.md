# Tasks: PR-DB4 — Doc + validation boundary + tests de integración

Tasks accionables derivadas del [plan](./plan.md). Una task = un commit. Verificación entre cada una.

---

- [ ] **G0 — SDD bundle + push branch + draft PR**
  - Acceptance: spec.md + plan.md + tasks.md commiteados en `refactor/db-restructure-pr4`; rama pusheada a origin; draft PR contra `refactor/db-restructure`.
  - Verify: `gh pr view <num> --json baseRefName,headRefName,isDraft` → base=`refactor/db-restructure`, head=`refactor/db-restructure-pr4`, isDraft=true.
  - Files: `docs/specs/2026-05-17-db-restructure-pr4-docs-validation/{spec,plan,tasks}.md`.

- [ ] **G1 — Validation boundary: 3 repos + callers**
  - Acceptance:
    - `JudgeEvaluationsRepository.upsert(payload: JudgeEvaluationPayload)` (no más `dict`). Repo NO llama `model_validate`.
    - `StoryFeaturesRepository.upsert(payload: FeaturesPayload)`.
    - `CorpusFeaturesRepository.upsert(payload: FeaturesPayload)`.
    - Routers + services llaman `Payload.model_validate(raw_dict)` antes de pasar al repo.
    - mypy strict canarios verde.
  - Verify: `grep -rn "model_validate" src/domains/.../repositories/` → 0 matches (la validación se movió afuera); `pytest tests/unit/ -q` 209 verde (sin regresión); smoke manual /requerimiento + par.
  - Files: `src/domains/evaluation/repositories/judge_evaluations_repository.py`, `src/domains/stories/repositories/story_features_repository.py`, `src/domains/stories/repositories/corpus_features_repository.py`, `src/api/routers/story.py`, `src/domains/stories/services/story/generation_service.py`, `src/domains/stories/services/story/pairs.py`.

- [ ] **G2 — 5 tests de integración (carry-over PR-DB3)**
  - Acceptance:
    - `tests/unit/evaluation/test_judge_evaluations_repository.py::test_upsert_creates_one_eval_plus_five_dims` — payload válido → 1 row + 5 dims con scores correctos.
    - `tests/unit/evaluation/test_judge_evaluations_repository.py::test_upsert_replaces_dims_on_reupsert` — segunda upsert reemplaza atómicamente.
    - `tests/unit/stories/test_pairs.py::test_generate_evaluator_pair_persists_judge_evals` — post-call: 2 evals + 10 dims linkeados vía story_a_id/b_id.
    - `tests/unit/stories/test_helpers.py::test_extract_token_info_handles_all_shapes` parametrizado: 4 casos (`llm_completion` / `llm_generation.usage` / ambos None / valores no-numéricos).
    - `tests/unit/admin/test_metrics_repository.py::test_judge_avgs_by_story_empty_list` — `_judge_avgs_by_story(db, [])` → `{}` sin tocar DB.
  - Verify: `pytest tests/unit/ -q` → 214+ verde (209 baseline + 5 nuevos).
  - Files: los 4 archivos de tests mencionados.

- [ ] **G3 — Reescribir `docs/architecture/database.md`**
  - Acceptance:
    - Sección Overview (stack + filosofía).
    - Diagrama Mermaid ER (16 entidades + FKs principales). Renderiza en GitHub.
    - 1 sección por dominio (Auth / Stories / Evaluation / Pairing / Admin).
    - Por cada tabla: propósito (1 oración) + columnas críticas + constraints + soft-delete sí/no + comentario `(migration 00XX)`.
    - Sección ENUMs nativos (5).
    - Sección CHECK constraints + invariantes.
    - Sección soft-delete policy unificada (tabla).
    - Link a `alembic/versions/` con resumen 0015..0025.
  - Verify: leer el doc en preview de GitHub local (VSCode preview Mermaid OK); confirmar 16 tablas mencionadas vía grep.
  - Files: `docs/architecture/database.md`.

- [ ] **G4 — Cierre CO-7 + abrir CO-9**
  - Acceptance:
    - CO-7 en `docs/process/carry-over.md` movido a sección "Completados" con resumen final (PR-DB1+2+3+4, 11 migrations, tabla nueva, ENUMs, CHECK, drops).
    - CO-9 nuevo en "Pendientes": normalización de `story_generations.artifact_paths_json` (split a 2 columnas tipadas `features_saved_path` + `judge_saved_path`).
  - Verify: leer carry-over.md.
  - Files: `docs/process/carry-over.md`.

- [ ] **G5 — Body PR + smoke end-to-end + push final**
  - Acceptance:
    - `gh pr edit` con body resumiendo los 4 frentes (validation, doc, tests, carry-over close).
    - Smoke manual end-to-end: 1 cuento `/requerimiento` mode 4 + 1 par `/api/public/pairs` + admin `/pairs` + `/generations`. Todo verde con la nueva data normalizada (5 dims/cuento + tokens + validación correcta).
    - mypy strict canarios + ruff full clean.
    - 214+ tests verde.
  - Verify: `gh pr view <num>` + curl smoke + comandos del spec.
  - Files: ninguno (sólo `gh pr edit`).

---

## Resumen de archivos a tocar

| Archivo | Step |
|---|---|
| `docs/specs/2026-05-17-db-restructure-pr4-docs-validation/*.md` | G0 |
| `src/domains/evaluation/repositories/judge_evaluations_repository.py` | G1 |
| `src/domains/stories/repositories/{story_features,corpus_features}_repository.py` | G1 |
| `src/api/routers/story.py` | G1 |
| `src/domains/stories/services/story/{generation_service,pairs}.py` | G1 |
| `tests/unit/evaluation/test_judge_evaluations_repository.py` | G2 |
| `tests/unit/stories/test_pairs.py` | G2 |
| `tests/unit/stories/test_helpers.py` (nuevo) | G2 |
| `tests/unit/admin/test_metrics_repository.py` | G2 |
| `docs/architecture/database.md` | G3 |
| `docs/process/carry-over.md` | G4 |

## Verificación cruzada con plan

- G0 ↔ G0 (commit SDD)
- G1 ↔ G1 (validation boundary)
- G2 ↔ G2 (tests integración)
- G3 ↔ G3 (doc)
- G4 ↔ G4 (cierre carry-over)
- G5 ↔ G5 (body + smoke)

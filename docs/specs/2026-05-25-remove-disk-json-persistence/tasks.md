# Tasks: Eliminar la persistencia a disco de artefactos de generación

> Fase 3 (TASKS) · rama `refactor/remove-disk-json-persistence` · ver [`./plan.md`](./plan.md)

Orden por dependencia: **T1 → T2 → T3 → (T4, T5, T6) → T7 → T8 → T9 → T10**.
Comandos de verificación: ver `Comandos` en [`./spec.md`](./spec.md) (recordar `-e PYTHONPATH=/app`).

---

- [ ] **T1 — Helper puro de payloads para DB (reemplazo sin I/O de `persist_app_run`)**
  - Acceptance: existe una función (p. ej. `build_db_payloads(...)` en `services/story/persistence.py`)
    que corre `extract_features_for_story` y arma `judge_payload` (misma lógica que `story_disk.py:98-109`),
    devolviendo `{features_payload, judge_payload}`. **No** hace `mkdir`/`write_text`, no maneja paths.
  - Verify: `py_compile` del nuevo módulo; import OK. (Sin tests aún; se ejercita en T2.)
  - Files: `src/domains/stories/services/story/persistence.py` (nuevo).

- [ ] **T2 — Migrar los 3 call-sites de generación al helper + quitar campos de disco**
  - Acceptance: en `generation_service.py` los 3 `persist_app_run` (líneas ~222, ~332, ~725) usan
    el helper de T1; `add_generation(...)` ya no recibe `artifact_paths_json`/`persisted_to_disk`/
    `persist_error`; `_features.upsert` y `_judge_evals.upsert` ya no reciben `saved_path`. El
    `response` no incluye `artifact_paths`/`persisted`/`persist_error`. `story_features` y
    `judge_evaluations` se siguen poblando.
  - Verify: `pytest tests/unit/stories/ -q` verde (con T8 aún pendiente puede requerir tocar tests;
    si rompe por asserts de disco, anotarlo para T9). `ruff check`.
  - Files: `src/domains/stories/services/story/generation_service.py`.

- [ ] **T3 — Limpiar `helpers.py` y eliminar `story_disk.py`**
  - Acceptance: `_PERSIST_INTERNAL_KEYS` y `response_fields_from_persist` eliminados si quedan sin
    uso (grep confirma 0 usos); `story_disk.py` borrado; import en `generation_service.py:57` quitado;
    entrada `story_disk.py` removida del `per-file-ignore` de `pyproject.toml:55`.
  - Verify: grep `story_disk|persist_app_run|response_fields_from_persist` en `src/` = 0 (salvo docs/specs).
    `ruff check` + `pytest tests/unit/stories/`.
  - Files: `services/story/helpers.py`, `services/story_disk.py` (borrar), `generation_service.py`, `pyproject.toml`.

- [ ] **T4 — Router: quitar `sync_document_save_to_disk`**
  - Acceptance: `story.py` ya no llama ni importa `sync_document_save_to_disk`; el patch de documento
    sigue persistiendo a DB (doc + revision). Sin cambios de comportamiento observables salvo que ya
    no se escriben `_document_state.json`/`_revisions.jsonl`.
  - Verify: `pytest tests/unit/stories/ -q`; smoke de patch de documento si hay test. `ruff check`.
  - Files: `src/api/routers/story.py`.

- [ ] **T5 — Rúbrica humana: quitar write a disco**
  - Acceptance: `human_evaluation_service.save()` no escribe a `data/evaluations/human/`; constantes
    `DATA_DIR`/`EVALUATIONS_HUMAN_DIR` y el `saved_path=rel` removidos; el `record` se guarda en DB
    (`payload_json` + dimension_scores) igual. Verificado por grep que el **FE no consume `path`** del
    response (R3); si lo consume, dejar `path: null` o ajustar el FE en esta misma tarea. Ya no se
    tira 500 por fallo de disco.
  - Verify: `pytest tests/unit/evaluation/ -q`; grep en `frontend/src` del consumo de la respuesta
    de la rúbrica humana. `ruff check`.
  - Files: `human_evaluation_service.py`, `human_evaluation_repository.py` (quitar param `saved_path`),
    (+ `frontend/...` solo si R3 lo exige).

- [ ] **T6 — Repos de la app: quitar `saved_path`**
  - Acceptance: `story_features_repository.create` y `judge_evaluations_repository.upsert` ya no
    aceptan `saved_path`. `corpus_features_repository` **intacto**.
  - Verify: `py_compile` + `ruff check`; `pytest tests/unit/stories/ tests/unit/evaluation/ -q`.
  - Files: `story_features_repository.py`, `judge_evaluations_repository.py`.

- [ ] **T7 — Modelos: drop columnas + property + `add_generation`**
  - Acceptance: en `story_models.py` se eliminan las 6 columnas de `StoryGeneration`, la property
    `artifact_paths_json`, y `StoryFeatures.saved_path`; en `evaluation_models.py` se eliminan
    `JudgeEvaluation.saved_path` y `HumanEvaluation.saved_path`. `CorpusFeatures.saved_path`
    **intacto**. `story_repository.add_generation` ya no descompone `artifact_paths_json` ni recibe
    esos params.
  - Verify: `py_compile`; grep de las columnas eliminadas en `src/` = 0. (La DB todavía las tiene
    hasta T8; tests corren tras T8.)
  - Files: `story_models.py`, `evaluation_models.py`, `story_repository.py`.

- [ ] **T8 — Migración Alembic: DROP de las 9 columnas**
  - Acceptance: nueva migración `00XX_drop_disk_artifact_columns.py` con `down_revision` = head actual
    (`alembic heads`); `upgrade()` dropea las 9 columnas; `downgrade()` las re-crea nullable.
  - Verify: `alembic upgrade head` && `alembic downgrade -1` && `alembic upgrade head` sin error.
    Luego `pytest tests/unit/ -q` (DB ephemeral aplica `upgrade head`). mypy canarios.
  - Files: `alembic/versions/00XX_drop_disk_artifact_columns.py` (nuevo).

- [ ] **T9 — Tests: actualizar asserts de disco**
  - Acceptance: ningún test referencia `persisted_to_disk`/`artifact_*_path`/`saved_path` (app) ni
    espera archivos en `data/`. Se agrega/ajusta un test que confirma que `story_features` se sigue
    poblando tras generar (R2).
  - Verify: `pytest tests/unit/ -q` verde completo. `ruff check`.
  - Files: `tests/unit/stories/*`, `tests/unit/evaluation/*` (los que apliquen).

- [ ] **T10 — Borrar `data/` de app + docs**
  - Acceptance: borrado el contenido de `data/generated-LaaJ/generated/`, `data/features/app/`,
    `data/evaluations/app/`, `data/evaluations/human/` (corpus intacto). `database.md` y
    `evaluator-data.md` sin las filas de las columnas dropeadas.
  - Verify: `find data -type f` no lista artefactos de app; `git status` (data/ está gitignoreado,
    no debería aparecer). Render de los docs OK.
  - Files: `data/...` (borrado en disco), `docs/architecture/database.md`, `docs/architecture/evaluator-data.md`.

---

## Checkpoint final (antes de commitear)

- `pytest tests/unit/ -q` verde · `ruff check .` limpio · `ruff format .` · mypy canarios OK.
- `alembic upgrade head` aplicado en la DB de dev (`tesis`) — solo dropea columnas de path, data-safe.
- Grep `write_text|json.dump|open(|data/` en `src/domains/{stories,evaluation}` = cero writes a `data/`.
- Smoke opcional: generar un cuento + guardar rúbrica → sin archivos nuevos en `data/`, filas DB completas.
- Commit único con `spec.md` + `plan.md` + `tasks.md` + el código (convención SDD del repo).

# Plan: Eliminar la persistencia a disco de artefactos de generación

> Fase 2 (PLAN) · rama `refactor/remove-disk-json-persistence` · ver [`./spec.md`](./spec.md)

## Idea central del refactor

`persist_app_run()` (en `story_disk.py`) hace **tres** trabajos mezclados:

1. **Computar features** (`extract_features_for_story`) → `features_payload` (alimenta `story_features` en DB).
2. **Armar `judge_payload`** desde `judge_evaluation` / `multi_eval_payload` (alimenta `judge_evaluations` en DB).
3. **Escribir archivos** a `data/` y devolver los paths.

El refactor **preserva (1) y (2), elimina (3)**. La función se reemplaza por un helper **sin I/O**
que devuelve `{features_payload, judge_payload}`; los call-sites siguen persistiendo a DB igual,
pero sin paths ni flags de disco.

## Componentes y orden de implementación

El orden importa: **primero sacar el código que escribe a disco y a las columnas**, recién
después dropear las columnas (si se dropea primero, el código que las setea rompe). Todo va en
**un PR** (con la convención SDD: spec+plan+tasks en el commit final).

### Fase A — Flujo de generación (sacar I/O, preservar features/judge en DB)

- **A1.** Nuevo helper puro `build_db_payloads(...)` (en `services/story/`, p. ej. `persistence.py`
  o dentro de `generation_service`): corre `extract_features_for_story` y arma `judge_payload`
  con la misma lógica de `story_disk.py:98-109`. Devuelve `{features_payload, judge_payload}`.
  Sin `mkdir`, sin `write_text`, sin paths.
- **A2.** `generation_service.py` — 3 call-sites de `persist_app_run` (líneas **222**, **332**, **725**):
  - reemplazar por el helper A1;
  - en `add_generation(...)` (**354-370**) quitar `artifact_paths_json`, `persisted_to_disk`,
    `persist_error`;
  - en `_features.upsert(...)` (**382**) quitar `saved_path`;
  - en `_judge_evals.upsert(...)` (**404**, **821**) quitar `saved_path`.
- **A3.** `services/story/helpers.py` — eliminar `_PERSIST_INTERNAL_KEYS` (**29-36**) y
  `response_fields_from_persist` / `response_fields...` (lo que quede sin uso). El `response` ya
  no lleva `artifact_paths`/`persisted`/`persist_error`.
- **A4.** Eliminar `src/domains/stories/services/story_disk.py` por completo; quitar su import en
  `generation_service.py:57`. Quitar la entrada `story_disk.py` del `per-file-ignore` en
  `pyproject.toml:55`.

### Fase B — Router de edición de documentos

- **B1.** `src/api/routers/story.py` — quitar la llamada a `sync_document_save_to_disk(...)`
  (**~849-861**) y su import (**23**). El estado del documento y el historial ya se persisten en DB
  vía `add_document` / `add_revision` (tablas `story_documents` / `story_revisions`); el JSONL/JSON
  de disco era solo espejo.

### Fase C — Rúbrica humana

- **C1.** `human_evaluation_service.py` — `save()`: quitar el `write_text` a `EVALUATIONS_HUMAN_DIR`
  (**61, 78-88**), las constantes `DATA_DIR`/`EVALUATIONS_HUMAN_DIR` (**24-25**) y el `saved_path=rel`
  del `repo.create` (**96**). El `record` se sigue guardando en DB (`payload_json` +
  `dimension_scores`). **Mejora colateral:** ya no se tira 500 si el disco falla.
  - Revisar el return `{"saved": True, "path": rel}` (**114**) y el `metadata_json={"path": rel}`
    del audit (**111**): el `path` ya no aplica. Verificar que el **FE no dependa** de `path` en la
    respuesta antes de cambiar el shape (riesgo R3).
- **C2.** `human_evaluation_repository.py` — `create(...)`: quitar el param `saved_path` (**22, 30**).

### Fase D — Repos: quitar `saved_path` (solo los de la app)

- **D1.** `story_features_repository.py` — `create(...)`: quitar `saved_path` (**22, 50**).
- **D2.** `judge_evaluations_repository.py` — `upsert(...)`: quitar `saved_path` (**119, 147**).
- **NO tocar** `corpus_features_repository.py` (**21, 46**) — pipeline de corpus, fuera de alcance.

### Fase E — Modelos + migración Alembic

- **E1.** `story_models.py`:
  - `StoryGeneration`: drop `artifact_story_txt_path`, `artifact_features_json_path`,
    `artifact_meta_json_path`, `artifact_evaluation_json_path` (**48-51**), `persisted_to_disk`
    (**52**), `persist_error` (**53**); eliminar la property `artifact_paths_json` (**92-106**).
  - `StoryFeatures`: drop `saved_path` (**294**).
  - **NO** tocar `CorpusFeatures.saved_path` (**323**).
- **E2.** `evaluation_models.py`: drop `JudgeEvaluation.saved_path` (**162**) y
  `HumanEvaluation.saved_path` (**40**).
- **E3.** `story_repository.py` — `add_generation(...)`: quitar params + la descomposición de
  `artifact_paths_json` en las 4 columnas (**~57-110**, el bloque del comentario CO-9 en **82**).
- **E4.** **Migración Alembic nueva** (`alembic/versions/00XX_drop_disk_artifact_columns.py`):
  - `upgrade()`: `DROP COLUMN` de las 9 columnas.
  - `downgrade()`: re-crea las 9 como nullable (no recupera data — era solo paths; es reversibilidad
    de schema, aceptable).
  - `down_revision` = la head actual (verificar con `alembic heads`).

### Fase F — Borrar data/, tests y docs

- **F1.** Borrar el contenido de los 4 subdirs de app: `data/generated-LaaJ/generated/`,
  `data/features/app/`, `data/evaluations/app/`, `data/evaluations/human/`. (Corpus intacto.)
- **F2.** Tests: actualizar cualquiera en `tests/unit/stories/` y `tests/unit/evaluation/` que
  asserte `persisted_to_disk`, `artifact_*_path`, `saved_path`, o que mockee/espere archivos.
  Grep previo para encontrarlos.
- **F3.** Docs: `docs/architecture/database.md` y `docs/architecture/evaluator-data.md` — quitar las
  filas de las columnas dropeadas (en evaluator-data.md ya figuran como "NULL / no se persiste").

## Riesgos y mitigación

| # | Riesgo | Mitigación |
|---|---|---|
| R1 | Dropear columnas rompe el ORM si el código aún las setea | Orden A–D antes de E; todo en el mismo PR. Tests con DB ephemeral corren `upgrade head`. |
| R2 | Perder el cómputo de features → `story_features` deja de poblarse | A1 preserva `extract_features_for_story`; test que verifica que `story_features` se crea tras generar. |
| R3 | El FE depende de `path` en la respuesta de la rúbrica humana | Grep en `frontend/` por el consumo del response de `/evaluation` humana antes de cambiar el shape; si lo usa, mantener `path: null` o ajustar el FE. |
| R4 | La DB de dev (`tesis`, con tus cuentos) necesita la migración | `alembic upgrade head` solo dropea columnas de **path** (no contenido) — data-safe. NUNCA `down -v`/`DROP DB` ([[feedback_db_safety]]). |
| R5 | `response_fields_from_persist` u otra util usada en más lados | Grep de usos antes de borrar. |

## Secuencial vs paralelo

- **Secuencial:** A → (B, C, D en paralelo entre sí) → E → F. A debe ir primero (define el helper);
  E depende de que A–D ya no seteen las columnas; F2 (tests) se ajusta al final.
- **Paralelizable:** B, C, D son independientes entre sí. F3 (docs) en cualquier momento.

## Checkpoints de verificación

1. **Tras A–D** (modelo aún con columnas): `py_compile` + `ruff` + `pytest tests/unit/stories/
   tests/unit/evaluation/`. Verde sin tocar el schema todavía.
2. **Tras E** (modelo + migración): `alembic upgrade head` && `alembic downgrade -1` && `upgrade head`;
   `pytest tests/unit/` completo (la DB ephemeral aplica `upgrade head`). mypy canarios.
3. **Tras F**: suite completa verde + grep `write_text|json.dump|open(|data/` en
   `src/domains/{stories,evaluation}` = cero writes a `data/` del flujo app. `data/` de app borrado.
4. **Smoke manual** (opcional, con docker up): generar un cuento y guardar una rúbrica → verificar
   que NO aparecen archivos nuevos bajo `data/` y que las filas en DB están completas.

## Estimación de superficie

~12 archivos de código + 1 migración + tests + 2 docs. Cambio acotado (un subsistema concentrado),
pero toca modelos + migración → revisión cuidadosa de tests y del shape de respuesta de la rúbrica humana.

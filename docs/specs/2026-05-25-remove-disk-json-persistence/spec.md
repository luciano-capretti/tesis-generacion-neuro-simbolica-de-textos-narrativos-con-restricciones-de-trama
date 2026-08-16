# Spec: Eliminar la persistencia a disco de artefactos de generación

> Fase 1 (SPECIFY) · rama `refactor/remove-disk-json-persistence` · 2026-05-25

## Objetivo

Hoy, además de PostgreSQL, la app escribe cada generación y cada edición de cuento como
archivos `.txt` / `.json` / `.jsonl` bajo `data/`. Desde que la DB es la fuente de verdad,
esos archivos son un **espejo redundante** que **nadie lee de forma operativa** (export PDF,
routers y API leen solo de DB) y que ensucia el repo con datos regenerables.

**Qué construimos:** dejar de escribir esos artefactos a disco en el flujo de la app y en la
rúbrica humana, eliminar las columnas de DB que solo apuntaban a esos archivos, y borrar el
`data/` ya generado de la app — **sin perder ningún dato** (todo vive en DB).

**Quién se beneficia:** el deploy (no depende de un filesystem persistente para no perder
nada), y el mantenimiento (un subsistema menos, sin duplicación DB↔disco).

### Criterios de aceptación (resumen)
- Generar un cuento (modos 0–4, single y multi-candidate) y editarlo: **no se crea ningún
  archivo** bajo `data/generated-LaaJ/generated/`, `data/features/app/`, `data/evaluations/app/`.
- Guardar una rúbrica humana: **no se crea** `data/evaluations/human/*.json`; el registro sí
  queda en `human_evaluation_records` + `human_evaluation_dimension_scores`.
- `story_features` se sigue poblando en DB (el cómputo de features se preserva).
- La migración dropea las columnas huérfanas y `alembic upgrade head` + `downgrade` corren OK.

## Stack

- Backend: Python 3.11, FastAPI, SQLAlchemy 2.0, Alembic, psycopg3, PostgreSQL 16.
- Tests: pytest + pytest-asyncio, DB ephemeral por sesión (`tests/unit/conftest.py`).
- Lint/format: ruff. Type-check: mypy (canarios strict en `src/core`, `src/domains/auth`).

## Comandos

```bash
# Levantar
docker compose up --build

# Verificación backend (correr desde la raíz; PowerShell evita el mangle de /app de Git Bash)
docker compose exec -T -e PYTHONPATH=/app web python -m py_compile <archivo.py>
docker compose exec -T web ruff check . && docker compose exec -T web ruff format .
docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/stories/ tests/unit/evaluation/ -q
docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q          # suite completa

# Migración (ida y vuelta)
docker compose exec -T web alembic upgrade head
docker compose exec -T web alembic downgrade -1
```

## Estructura del proyecto (archivos en juego)

```
src/domains/stories/services/
  story_disk.py                      # ELIMINAR (o vaciar): persist_app_run + sync_document_save_to_disk
  story/generation_service.py        # 3 call-sites de persist_app_run (222-235, 332-345, 695-821)
  story/helpers.py                   # lista de keys *_saved_path a limpiar (33,35)
src/api/routers/story.py             # call-site de sync_document_save_to_disk (~849-861)
src/domains/evaluation/services/human_evaluation_service.py   # quitar write a data/evaluations/human/
src/domains/evaluation/repositories/human_evaluation_repository.py  # quitar param saved_path
src/domains/stories/repositories/story_features_repository.py # quitar param saved_path
src/domains/evaluation/repositories/judge_evaluations_repository.py # quitar param saved_path
src/core/db/models/story_models.py   # drop cols story_generations (6) + story_features.saved_path + property artifact_paths_json
src/core/db/models/evaluation_models.py # drop judge_evaluations.saved_path + human_evaluation_records.saved_path
alembic/versions/00XX_*.py           # NUEVA migración: DROP COLUMN
tests/unit/stories/, tests/unit/evaluation/  # actualizar fixtures/asserts que tocan estas cols
data/                                # borrar artefactos ya generados de la app (NO corpus)
docs/architecture/{database,evaluator-data}.md  # actualizar la referencia de columnas
```

## Estilo de código

- Comentarios solo donde el *porqué* no es obvio (convención del repo).
- Importar `SCORE_MIN/SCORE_MAX` de `judge_dimensions` si hiciera falta (no aplica acá).
- Logs estructurados con `logger.exception(..., extra={...})`.

## Estrategia de testing

- **Unit** (`tests/unit/stories/`, `tests/unit/evaluation/`): actualizar cualquier test que
  asserte `persisted_to_disk`, `artifact_*_path`, `saved_path` o que dependa de archivos en disco.
- **Migración**: test/ smoke de `upgrade head` sobre DB ephemeral (ya lo corre el fixture
  `test_database_url`) + `downgrade -1` manual.
- **mypy canarios** siguen verdes (las cols dropeadas no están en módulos strict, pero el
  `artifact_paths_json` property sí se va — verificar imports).
- Nada de tests nuevos de "no se escribió a disco" salvo que sea barato (mock del FS); preferir
  asserts sobre el shape del response/DB.

## Límites

- **Siempre:** todo dato del archivo debe existir en DB antes de borrar su write (auditar por
  archivo, regla [[feedback_no_field_loss]]). Migración con `downgrade` que re-crea las columnas.
- **Preguntar primero:** tocar `corpus_features` o cualquier cosa del pipeline de corpus/experimentos.
- **Nunca:** tirar la DB local (`down -v`, `DROP DATABASE`, `TRUNCATE` — [[feedback_db_safety]]).
  Borrar `data/corpus*` o `tools/experiments/results/` (fuera de alcance).

## Criterios de éxito

1. Grep `data/` / `write_text` / `json.dump` / `open(` en `src/domains/stories` y
   `src/domains/evaluation`: **cero writes a `data/`** del flujo app + rúbrica humana.
2. `story_disk.py` eliminado (o sin writes), sus 4 call-sites actualizados; feature extraction
   preservada (story_features se sigue poblando — test verde).
3. Migración Alembic dropea: `story_generations`.{artifact_story_txt_path,
   artifact_features_json_path, artifact_meta_json_path, artifact_evaluation_json_path,
   persisted_to_disk, persist_error}, `story_features.saved_path`,
   `judge_evaluations.saved_path`, `human_evaluation_records.saved_path`.
   `alembic upgrade head` y `downgrade -1` OK.
4. Property `artifact_paths_json` y `RESPONSE_*` keys (`features_saved_path`, `judge_saved_path`)
   eliminados sin romper imports.
5. `data/generated-LaaJ/generated/`, `data/features/app/`, `data/evaluations/app/`,
   `data/evaluations/human/` borrados del disco (corpus intacto).
6. `pytest tests/unit/` verde · `ruff` limpio · mypy canarios OK.
7. Docs (`database.md`, `evaluator-data.md`) actualizados.

## Decisiones resueltas (ex-preguntas abiertas)

1. **Pipeline de corpus/research se MANTIENE.** Es el flujo que extrae features de cuentos del
   corpus para regenerar el mismo cuento (evaluación). No se toca: ni el código (`tools/cli/`),
   ni la tabla `corpus_features`, ni su columna `saved_path`.
2. **`story_disk.py` se ELIMINA por completo.** Verificado: el módulo (`persist_app_run`,
   `sync_document_save_to_disk`) lo usan SOLO `generation_service.py` (3 call-sites) y el router
   `story.py`; el pipeline de corpus NO lo importa. El cómputo de features
   (`extract_features_for_story`) se mueve a `generation_service` (o helper sin I/O) para seguir
   poblando `story_features`. También hay que quitar la entrada de `story_disk.py` en el
   `per-file-ignore` de `pyproject.toml:55`.
3. **Borrar el contenido de los 4 subdirs de app** (no importa el método): `data/generated-LaaJ/generated/`
   (376 arch.), `data/features/app/` (149), `data/evaluations/app/` (81), `data/evaluations/human/`
   (58). En disco hoy NO hay data de corpus (`data/generated-LaaJ/corpus/` no existe, y todos los
   features están bajo `features/app/`), así que el corpus no corre riesgo; aun así se borran solo
   esos subdirs explícitos.

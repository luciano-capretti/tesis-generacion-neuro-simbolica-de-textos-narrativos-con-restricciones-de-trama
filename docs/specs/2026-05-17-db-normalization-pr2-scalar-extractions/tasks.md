# Tasks: PR-NORM2 — Extracciones escalares

Cada task tiene **Acceptance** + **Verify** + **Files**. Orden = dependencia. Marcar `[x]` al cerrar.

---

## Bloque A — Auditoría previa

- [ ] **A1**: Grep exhaustivo de writers/readers de `style_json` en todo el repo.
  - **Acceptance**: 0 hits productivos (sólo el modelo SQLAlchemy y la migration de creación). Si aparece un writer activo, abortar 0031 y replantear.
  - **Verify**: `grep -r "style_json"` en `src/`, `tools/`, `tests/` → confirmar que sólo aparece en `story_models.py` + migración original.
  - **Files**: ninguno (solo lectura).

---

## Bloque B — Migrations (0030..0037)

- [ ] **B1**: Migration 0030 — `story_annotations.anchor_json` → `anchor_start`, `anchor_end`.
  - **Acceptance**: `upgrade` agrega 2 cols `INT NOT NULL`, DROPea `anchor_json`. `downgrade` restaura `anchor_json JSONB NOT NULL` y dropea las 2 cols.
  - **Verify**: round-trip up/down/up limpio.
  - **Files**: `alembic/versions/20260518_0030_extract_annotation_anchor.py`.

- [ ] **B2**: Migration 0031 — DROP `story_annotations.style_json`.
  - **Acceptance**: `upgrade` DROPea la columna. `downgrade` la re-crea (`JSONB NULL`).
  - **Verify**: round-trip limpio + verificar que A1 pasó.
  - **Files**: `alembic/versions/20260518_0031_drop_annotation_style.py`.

- [ ] **B3**: Migration 0032 — `llm_text_suggestions.target_anchor_json` → `anchor_start`, `anchor_end`.
  - **Acceptance**: ADD 2 cols `INT NOT NULL`, DROP `target_anchor_json`.
  - **Verify**: round-trip limpio.
  - **Files**: `alembic/versions/20260518_0032_extract_suggestion_anchor.py`.

- [ ] **B4**: Migration 0033 — `story_generations.artifact_paths_json` → 4 cols TEXT NULL (cierra CO-9).
  - **Acceptance**: ADD `artifact_story_txt_path`, `artifact_features_json_path`, `artifact_meta_json_path`, `artifact_evaluation_json_path` (todas TEXT NULL); DROP `artifact_paths_json`.
  - **Verify**: round-trip limpio + `\d story_generations` muestra las 4 cols.
  - **Files**: `alembic/versions/20260518_0033_extract_artifact_paths.py`.

- [ ] **B5**: Migration 0034 — `story_documents.body_aux_json` → `body_notes TEXT`, `body_marks_json JSONB`.
  - **Acceptance**: ADD 2 cols NULL, DROP `body_aux_json`.
  - **Verify**: round-trip limpio.
  - **Files**: `alembic/versions/20260518_0034_split_body_aux.py`.

- [ ] **B6**: Migration 0035 — `story_revisions.snapshot_aux_json` → `snapshot_notes TEXT`, `snapshot_marks_json JSONB`.
  - **Acceptance**: idem B5 para revisions.
  - **Verify**: round-trip limpio.
  - **Files**: `alembic/versions/20260518_0035_split_snapshot_aux.py`.

- [ ] **B7**: Migration 0036 — `story_pairs.payload_overrides` → `plot_override TEXT`, `characters_override_json JSONB`.
  - **Acceptance**: ADD 2 cols NULL, DROP `payload_overrides`.
  - **Verify**: round-trip limpio.
  - **Files**: `alembic/versions/20260518_0036_split_payload_overrides.py`.

- [ ] **B8**: Migration 0037 — `story_revisions.change_summary_json` → `updated_fields TEXT[] NULL`.
  - **Acceptance**: ADD `updated_fields TEXT[] NULL`, DROP `change_summary_json`.
  - **Verify**: round-trip limpio + `SELECT pg_typeof(updated_fields)` devuelve `text[]`.
  - **Files**: `alembic/versions/20260518_0037_change_summary_to_text_array.py`.

- [ ] **B9**: Round-trip completo `upgrade head` + `downgrade -8` + `upgrade head` end-to-end.
  - **Acceptance**: 0 errores en los 3 pasos.
  - **Verify**: ver comando en sección Verificación del plan.
  - **Files**: ninguno.

---

## Bloque C — Modelos SQLAlchemy

- [ ] **C1**: Update `StoryAnnotation` en `story_models.py`.
  - **Acceptance**: drop `anchor_json` + `style_json`; add `anchor_start`, `anchor_end` como `Mapped[int]` (`Integer NOT NULL`).
  - **Verify**: `py_compile` + import en tests pasa.
  - **Files**: `src/core/db/models/story_models.py`.

- [ ] **C2**: Update `LlmTextSuggestion`: drop `target_anchor_json`, add `anchor_start`/`anchor_end`.
  - **Acceptance**: idem patrón.
  - **Verify**: `py_compile`.
  - **Files**: `src/core/db/models/story_models.py`.

- [ ] **C3**: Update `StoryGeneration`: drop `artifact_paths_json`, add 4 cols `Mapped[str | None]`.
  - **Acceptance**: 4 cols TEXT NULL declaradas.
  - **Verify**: `py_compile`.
  - **Files**: `src/core/db/models/story_models.py`.

- [ ] **C4**: Update `StoryDocument`: drop `body_aux_json`, add `body_notes`, `body_marks_json` (JSONB).
  - **Acceptance**: split aplicado.
  - **Verify**: `py_compile`.
  - **Files**: `src/core/db/models/story_models.py`.

- [ ] **C5**: Update `StoryRevision`: drop `snapshot_aux_json` + `change_summary_json`; add `snapshot_notes`, `snapshot_marks_json`, `updated_fields` (ARRAY(Text)).
  - **Acceptance**: 3 cols nuevas declaradas.
  - **Verify**: `py_compile`.
  - **Files**: `src/core/db/models/story_models.py`.

- [ ] **C6**: Update `StoryPair`: drop `payload_overrides`, add `plot_override`, `characters_override_json`.
  - **Acceptance**: 2 cols nuevas declaradas.
  - **Verify**: `py_compile`.
  - **Files**: `src/core/db/models/pairing_models.py`.

---

## Bloque D — Schemas Pydantic

- [ ] **D1**: Definir `AnchorRange(BaseModel)` con `start: int`, `end: int`, validator `end >= start`.
  - **Acceptance**: schema importable + 422 cuando `end < start`.
  - **Verify**: test unitario de pydantic (`AnchorRange(start=5, end=3)` → ValidationError).
  - **Files**: `src/api/global_schemas.py` (o `src/domains/stories/schemas.py` si conviene local).

---

## Bloque E — Repositorios + services

- [ ] **E1**: `StoryRepository.add_generation(...)` recibe 4 paths sueltos.
  - **Acceptance**: signature nueva `story_txt_path: str | None = None, features_json_path: str | None = None, meta_json_path: str | None = None, evaluation_json_path: str | None = None`. Llamadas en `story_disk.py` actualizadas.
  - **Verify**: grep `add_generation(` → 0 callers con `artifact_paths=`.
  - **Files**: `src/domains/stories/repositories/story_repository.py`, `src/domains/stories/services/story_disk.py`.

- [ ] **E2**: `StoryRepository.create_revision(...)` recibe `notes/marks/updated_fields` en vez de los 2 dicts.
  - **Acceptance**: signature nueva, callers actualizados.
  - **Verify**: grep callers + tests verde.
  - **Files**: `src/domains/stories/repositories/story_repository.py` + callers (revisions service/router).

- [ ] **E3**: Router de annotations — request acepta `AnchorRange`, descompone a `anchor_start/end` al persistir; response re-empaqueta el dict `{start, end}`.
  - **Acceptance**: POST devuelve mismo shape que antes, GET idem.
  - **Verify**: test boundary HTTP.
  - **Files**: router de annotations (`src/api/routers/story.py` o subdoc).

- [ ] **E4**: POST `/api/my/generations/{id}/refine` — descompone `target_anchor` → cols escalares al insertar; serializa al FE re-empaquetado.
  - **Acceptance**: contrato HTTP intacto.
  - **Verify**: test boundary.
  - **Files**: `src/api/routers/story.py`.

- [ ] **E5**: Router de documents (GET) — reconstruye `body_aux_json = {marks: ..., notes: ...}` desde las cols escalares antes de devolver al FE.
  - **Acceptance**: shape recibido por FE no cambia.
  - **Verify**: test boundary GET document.
  - **Files**: `src/api/routers/story.py` (o documents router si está splitteado).

- [ ] **E6**: POST `/api/public/pairs` — descompone `payload_overrides` request en `plot_override` + `characters_override_json` al persistir.
  - **Acceptance**: pair se crea con cols nuevas pobladas.
  - **Verify**: smoke manual + assertion en test existente del flow.
  - **Files**: `src/domains/stories/services/story/pairs.py` + router público.

---

## Bloque F — Tests

- [ ] **F1**: Tests de `StoryAnnotation` con anchor tipado (insert + read + 422 si end<start).
  - **Acceptance**: 3+ tests verdes.
  - **Verify**: pytest.
  - **Files**: `tests/unit/stories/test_annotation_repository.py` (nuevo o extender).

- [ ] **F2**: Tests de `StoryRepository.add_generation` con 4 paths sueltos.
  - **Acceptance**: round-trip valida los 4 fields.
  - **Verify**: pytest.
  - **Files**: `tests/unit/stories/test_story_repository.py`.

- [ ] **F3**: Tests de `StoryRepository.create_revision` con splits (notes/marks/updated_fields).
  - **Acceptance**: round-trip ok + `updated_fields` como `list[str]`.
  - **Verify**: pytest.
  - **Files**: `tests/unit/stories/test_story_repository.py`.

- [ ] **F4**: Tests de `StoryDocument` split body.
  - **Acceptance**: `body_notes` y `body_marks_json` persisten independientes.
  - **Verify**: pytest.
  - **Files**: `tests/unit/stories/test_document_repository.py` (nuevo o existente).

- [ ] **F5**: Tests de `StoryPair` con `plot_override` + `characters_override_json`.
  - **Acceptance**: pair persiste cols nuevas.
  - **Verify**: pytest.
  - **Files**: `tests/unit/pairing/test_pair_repository.py` (o donde corresponda).

- [ ] **F6**: 2 tests HTTP boundary clave (POST anotación + GET document) confirman contrato FE intacto.
  - **Acceptance**: shape de request/response sin cambios.
  - **Verify**: pytest.
  - **Files**: `tests/unit/stories/test_*_http.py`.

---

## Bloque G — mypy strict `src/llm/*`

- [ ] **G1**: Agregar `[mypy-src.llm.*]` con `strict = True` en `mypy.ini`.
  - **Acceptance**: config aplicada.
  - **Verify**: `mypy --config-file mypy.ini src/llm` corre (puede tener errores iniciales).
  - **Files**: `mypy.ini`.

- [ ] **G2**: Resolver errores hasta 0 en `src/llm/factory.py` + clientes.
  - **Acceptance**: `mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation src/llm` → 0 errors.
  - **Verify**: comando mypy.
  - **Files**: `src/llm/factory.py`, `src/llm/clients/*.py`.

---

## Bloque H — Docs + cierre

- [ ] **H1**: Actualizar `docs/architecture/database.md`: tabla de JSONB baja de ~17 a ~10; documentar las 7 extracciones.
  - **Acceptance**: doc refleja el schema post-NORM2.
  - **Verify**: lectura manual.
  - **Files**: `docs/architecture/database.md`.

- [ ] **H2**: Cerrar **CO-9** en `docs/process/carry-over.md`.
  - **Acceptance**: item movido a "Completados" con resumen (migration 0033, 4 cols `artifact_*_path`).
  - **Verify**: lectura manual.
  - **Files**: `docs/process/carry-over.md`.

- [ ] **H3**: Smoke manual end-to-end (los 5 flows del spec).
  - **Acceptance**: cada flow popula las cols escalares correctamente y el FE muestra todo igual.
  - **Verify**: ejecución manual + `psql` queries.
  - **Files**: ninguno.

- [ ] **H4**: Ruff clean + tests 250+ verde + mypy 0 errors.
  - **Acceptance**: 3 comandos verde.
  - **Verify**: ver Verificación del plan.
  - **Files**: ninguno.

- [ ] **H5**: Commit + push + abrir PR contra `refactor/db-normalization`.
  - **Acceptance**: PR abierta con resumen del cambio + link al spec.
  - **Verify**: `gh pr view`.
  - **Files**: ninguno.

---

## Criterios de paso a fase IMPLEMENT

- [x] Spec aprobado.
- [x] Plan aprobado.
- [x] Tasks listadas en orden de dependencia, cada una con Acceptance/Verify/Files.
- [ ] **OK del usuario para arrancar IMPLEMENT.**

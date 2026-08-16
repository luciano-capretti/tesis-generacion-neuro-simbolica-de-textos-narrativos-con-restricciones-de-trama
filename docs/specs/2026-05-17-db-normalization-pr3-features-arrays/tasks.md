# Tasks: PR-NORM3 — Features arrays a `TEXT[]` + GIN + mypy stories

Cada task tiene **Acceptance** + **Verify** + **Files**. Orden = dependencia.

---

## Bloque A — Migrations

- [ ] **A1**: Migration 0039 — `story_features` 3 cols JSONB → `TEXT[]` + 3 GIN indexes.
  - **Acceptance**: ADD `aoi_names`, `themes`, `characters` (`ARRAY(Text), NULL`); DROP `aoi_names_json`, `themes_json`, `characters_json`; CREATE INDEX GIN sobre cada array. Downgrade inverso.
  - **Verify**: `upgrade head` + `downgrade -1` + `upgrade head` limpio.
  - **Files**: `alembic/versions/20260519_0039_story_features_arrays_to_text.py`.

- [ ] **A2**: Migration 0040 — `corpus_features` mismo patrón.
  - **Acceptance**: idéntico a A1 en `corpus_features`.
  - **Verify**: round-trip limpio.
  - **Files**: `alembic/versions/20260519_0040_corpus_features_arrays_to_text.py`.

- [ ] **A3**: Round-trip completo `upgrade head` + `downgrade -2` + `upgrade head`.
  - **Acceptance**: 0 errores.
  - **Verify**: ejecutar la secuencia.
  - **Files**: ninguno.

---

## Bloque B — Modelos SQLAlchemy

- [ ] **B1**: Update `StoryFeatures`: drop 3 cols JSONB, add 3 cols `Mapped[list[str] | None]` con `ARRAY(Text)`.
  - **Acceptance**: import + py_compile OK; comentario WHY referencia migration 0039.
  - **Verify**: `python -c "from src.core.db.models import StoryFeatures; print(StoryFeatures.__table__.c.keys())"`.
  - **Files**: `src/core/db/models/story_models.py`.

- [ ] **B2**: Update `CorpusFeatures`: idem.
  - **Acceptance**: mismo patrón.
  - **Verify**: py_compile.
  - **Files**: `src/core/db/models/story_models.py`.

---

## Bloque C — Repos

- [ ] **C1**: `story_features_repository.upsert()` — rename 3 keys del dict `fields` (`characters_json → characters`, `themes_json → themes`, `aoi_names_json → aoi_names`).
  - **Acceptance**: signature pública sin cambios; el `payload.characters` / `.themes` / `.aoi_names` se pasa directo a las cols nuevas.
  - **Verify**: tests existentes de stories siguen verde.
  - **Files**: `src/domains/stories/repositories/story_features_repository.py`.

- [ ] **C2**: `corpus_features_repository.upsert()` — idem.
  - **Acceptance**: idem.
  - **Verify**: tests.
  - **Files**: `src/domains/stories/repositories/corpus_features_repository.py`.

---

## Bloque D — Tests

- [ ] **D1**: `test_story_features_upsert_persists_arrays_as_text`: round-trip con `aoi_names=["DONOR","CONFLICT"]`, verifica orden + tipo `list[str]`.
  - **Acceptance**: test verde.
  - **Files**: `tests/unit/stories/test_norm3_features_arrays.py` (nuevo).

- [ ] **D2**: `test_corpus_features_upsert_persists_arrays_as_text`: idem para corpus.
  - **Acceptance**: test verde.
  - **Files**: mismo archivo.

- [ ] **D3**: `test_features_payload_json_audit_trail_intact`: post-upsert `payload_json` contiene los 3 arrays + campos extras (verifica audit completo, no perdimos info por el split).
  - **Acceptance**: test verde.
  - **Files**: mismo archivo.

- [ ] **D4**: `test_gin_index_supports_contains_query`: SQL nativo `WHERE aoi_names @> ARRAY['DONOR']::TEXT[]` devuelve la row insertada.
  - **Acceptance**: test verde (no verifica plan EXPLAIN, solo que el operador funciona).
  - **Files**: mismo archivo.

- [ ] **D5**: `test_features_arrays_nullable_when_omitted`: upsert con `payload.aoi_names=None` → columna NULL en DB.
  - **Acceptance**: test verde.
  - **Files**: mismo archivo.

---

## Bloque E — mypy strict `src/domains/stories/*` (time-boxed 2h)

- [ ] **E1**: Agregar `[mypy-src.domains.stories.*]` con `strict = True` en `mypy.ini`.
  - **Acceptance**: config aplicada.
  - **Verify**: `mypy --config-file mypy.ini src/domains/stories` corre (puede tener errores iniciales).
  - **Files**: `mypy.ini`.

- [ ] **E2**: Resolver errores hasta 0 (time-boxed 2h). Estrategia: anotar return types, reemplazar `Any` por TypedDict donde el shape sea estable, dejar `Any` explícito donde sea dinámico (LLM response).
  - **Acceptance**: `mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation src/domains/stories src/llm` → 0 errors.
  - **Verify**: comando mypy.
  - **Files**: `src/domains/stories/**/*.py`.

- [ ] **E2-fallback**: Si E2 excede 2h con >10 errores irreductibles → splittear: dejar `[mypy-src.domains.stories.*]` en lax, abrir sub-task explícito en carry-over, NO bloquear el PR (la parte DB sigue siendo válida).
  - **Acceptance**: documentado en carry-over.md si aplica.
  - **Files**: `docs/process/carry-over.md`.

---

## Bloque F — Docs + cierre

- [ ] **F1**: Actualizar `docs/architecture/database.md`: `story_features` + `corpus_features` reflejan cols `TEXT[]` + GIN indexes. Tabla JSONB baja a ~4 cols audit (legítimos).
  - **Acceptance**: doc refleja schema post-NORM3.
  - **Files**: `docs/architecture/database.md`.

- [ ] **F2**: Cerrar **CO-2** en `docs/process/carry-over.md` (si E2 cerró completo) o actualizar a "parcial" listando módulos restantes (si E2 cayó al fallback).
  - **Acceptance**: estado claro.
  - **Files**: `docs/process/carry-over.md`.

- [ ] **F3**: Smoke manual end-to-end.
  - **Acceptance**: generar cuento `/requerimiento` → `SELECT aoi_names, themes, characters FROM story_features ORDER BY created_at DESC LIMIT 1` muestra arrays poblados; query GIN `WHERE aoi_names @> ARRAY['DONOR']::TEXT[]` devuelve la row.
  - **Verify**: ejecución manual.
  - **Files**: ninguno.

- [ ] **F4**: Ruff clean + tests 250+ verde + mypy 0 errors.
  - **Acceptance**: 3 comandos verde.
  - **Files**: ninguno.

- [ ] **F5**: Commit + push + PR contra `refactor/db-normalization`.
  - **Acceptance**: PR abierta con resumen + link al spec.
  - **Files**: ninguno.

---

## Criterios de paso a fase IMPLEMENT

- [x] Spec + plan aprobados.
- [x] Tasks en orden de dependencia, cada una con Acceptance/Verify/Files.
- [x] mypy stories time-boxed con fallback explícito (E2-fallback).
- [ ] **OK del usuario para arrancar IMPLEMENT.**

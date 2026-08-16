# Tasks: PR-NORM4 — Cierre

Cada task con **Acceptance** + **Verify** + **Files**. Orden = dependencia.

---

## Bloque A — mypy strict en `src/domains/admin/*`

- [ ] **A1**: Auditar `int(callable)` × 5 (metrics_repository.py:309-312, audit_query_repository.py:53). Leer contexto, decidir bug real vs falsa alarma.
  - **Acceptance**: Cada sitio clasificado como (a) bug real o (b) falsa alarma; decisión documentada.
  - **Verify**: lectura manual + git blame si hace falta.
  - **Files**: lectura solo.

- [ ] **A2**: Aplicar Patrón A (variance) — `list[ColumnElement[bool]]` en vez de `list[BinaryExpression]`.
  - **Acceptance**: 10 errores de `append` resueltos en metrics, audit_query, users.
  - **Verify**: `mypy src/domains/admin` baja 10 errores.
  - **Files**: `src/domains/admin/repositories/{metrics,audit_query,users}_repository.py`.

- [ ] **A3**: Aplicar fix de `int(callable)` segun resultado de A1 (bug real → fix runtime + test; falsa alarma → rename/cast).
  - **Acceptance**: 5 errores de `int(callable)` resueltos. Si hubo bug real, test de regresión nuevo.
  - **Verify**: `mypy` + tests si aplica.
  - **Files**: `src/domains/admin/repositories/{metrics,audit_query}_repository.py` + (opcional) `tests/unit/admin/`.

- [ ] **A4**: Aplicar Patrón C (`Sequence[Row]` casts) + anotación `job_counts`.
  - **Acceptance**: 5 errores resueltos.
  - **Verify**: `mypy src/domains/admin` → 0 errors.
  - **Files**: `src/domains/admin/repositories/metrics_repository.py`.

- [ ] **A5**: Agregar `[mypy-src.domains.admin.*]` con strict en `mypy.ini`.
  - **Acceptance**: config aplicada.
  - **Verify**: `mypy --config-file mypy.ini src/core src/domains src/llm` → 0 errors.
  - **Files**: `mypy.ini`.

---

## Bloque B — Tests de invariants

- [ ] **B1**: `test_normalization_invariants.py` nuevo en `tests/unit/db/`.
  - **Acceptance**: 5 tests verde:
    1. CHECK score 1..10 rechaza 0/11 en `judge_dimension_scores`
    2. idem en `pair_dimension_scores`
    3. idem en `human_evaluation_dimension_scores`
    4. CHECK `anchor_end > anchor_start` rechaza inverso en `story_annotations` y `llm_text_suggestions`
    5. FK CASCADE: borrar `pair_evaluations` row → `pair_dimension_scores` se borra
  - **Verify**: `pytest tests/unit/db/test_normalization_invariants.py -v`.
  - **Files**: `tests/unit/db/test_normalization_invariants.py` (nuevo).

- [ ] **B2**: `test_enums_coverage.py` nuevo. Parametrizado sobre los 6 PG ENUMs (`story_source`, `story_mode`, `pair_type`, `revision_author_kind`, `judge_dimension`, `pair_side`).
  - **Acceptance**: 6 cases verde — `pg_enum.enumlabel` = `{e.value for e in py_enum}`.
  - **Verify**: `pytest tests/unit/db/test_enums_coverage.py -v`.
  - **Files**: `tests/unit/db/test_enums_coverage.py` (nuevo).

---

## Bloque C — Docs

- [ ] **C1**: Reescribir `docs/architecture/database.md` reflejando schema post-NORM completo.
  - **Acceptance**: doc incluye:
    - 2 tablas nuevas (`pair_dimension_scores`, `human_evaluation_dimension_scores`)
    - 7 cols escalares de NORM2 (anchor, artifact_paths × 4, body_notes, snapshot_notes, plot_override, updated_fields)
    - 6 cols TEXT[] de NORM3 con GIN
    - 8 CHECK constraints nuevos (3 score + 2 anchor)
    - 6 PG ENUMs (incluye `pair_side`)
    - Lista de JSONB legítimos restantes con justificación
    - Sección "Política de normalización" con criterios.
  - **Verify**: lectura manual.
  - **Files**: `docs/architecture/database.md`.

- [ ] **C2**: Cerrar **CO-2** en `docs/process/carry-over.md`: mover a Completados con resumen (5 módulos strict).
  - **Acceptance**: CO-2 en Completados con lista de módulos cerrados.
  - **Verify**: lectura manual.
  - **Files**: `docs/process/carry-over.md`.

---

## Bloque D — Cierre

- [ ] **D1**: Ruff clean + tests 263+ verde + mypy 0 errors full.
  - **Acceptance**: 3 comandos verde.
  - **Verify**:
    - `pytest tests/unit/ -q` → 263+ passed
    - `mypy --config-file mypy.ini src/core src/domains src/llm` → 0 errors
    - `ruff check .` → All checks passed
  - **Files**: ninguno.

- [ ] **D2**: Smoke (sin migrations nuevas, solo confirma boot OK).
  - **Acceptance**: `/api/health` → 200; admin metrics endpoint responde sin error.
  - **Verify**: `docker compose up --build` + curl.
  - **Files**: ninguno.

- [ ] **D3**: Commit + push + PR contra `refactor/db-normalization`.
  - **Acceptance**: PR abierta con resumen del cierre + link al spec.
  - **Verify**: `gh pr view`.
  - **Files**: ninguno.

---

## Criterios de paso a fase IMPLEMENT

- [x] Spec + plan aprobados.
- [x] Tasks ordenadas por dependencia (A → B → C → D); time-boxes definidos.
- [x] A1 (auditoría `int(callable)`) es prerequisito de A3 — separados explícitamente.
- [ ] **OK del usuario para arrancar IMPLEMENT.**

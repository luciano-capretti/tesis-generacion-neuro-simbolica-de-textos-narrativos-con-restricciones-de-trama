# Tasks: PR-DB2 — ENUMs nativos + CHECK constraints

Lista accionable derivada de [`./plan.md`](./plan.md). Orden estricto: E0 → E8.

Cada migration (E2..E5): primero escribir migration + enums.py/model edits → `upgrade head` → round-trip → verificar en psql → tests → commit.

---

- [ ] **E0 — Commit SDD del PR-DB2 + push (PR #40 sigue draft)**
  - **Acceptance**: bundle SPECIFY/PLAN/TASKS versionado bajo `docs/specs/2026-05-17-db-restructure-pr2-enums/`.
  - **Verify**: `git log --oneline -1` muestra el commit; `gh pr view 40` lista el commit.
  - **Files**:
    - `git add docs/specs/2026-05-17-db-restructure-pr2-enums/`
    - Commit: `docs(specs): SDD del PR-DB2 ENUMs + CHECK constraints`
    - `git push`

---

- [ ] **E1 — `src/core/db/enums.py` (4 StrEnum) + import check**
  - **Acceptance**: archivo nuevo con las 4 clases `StorySource`, `StoryMode`, `PairType`, `RevisionAuthorKind`. Importable desde `python -c "from src.core.db.enums import StorySource"`.
  - **Verify**:
    ```bash
    docker compose up -d --build web
    docker compose exec -T -e PYTHONPATH=/app web python -c "from src.core.db.enums import StorySource, StoryMode, PairType, RevisionAuthorKind; print(list(StorySource), list(StoryMode))"
    # Esperado: [<StorySource.REQUERIMIENTO: 'requerimiento'>, ...] + 5 modos
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    # 191 passed (sin cambios funcionales)
    ```
  - **Files**: `src/core/db/enums.py` (NUEVO).
  - Commit: `feat(db): src/core/db/enums.py con StrEnum para los 4 PG ENUMs futuros`

---

- [ ] **E2 — Migration 0019: `CREATE TYPE` para 4 PG ENUMs**
  - **Acceptance**: 4 tipos PG creados (`story_source`, `story_mode`, `pair_type`, `revision_author_kind`), cada uno con sus valores correctos. NO se tocan columnas todavía.
  - **Verify**:
    ```bash
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT t.typname, e.enumlabel FROM pg_type t
      JOIN pg_enum e ON t.oid = e.enumtypid
      WHERE t.typnamespace = '\''public'\''::regnamespace
      ORDER BY t.typname, e.enumsortorder;"'
    # Esperado: 4 typnames con sus values
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    ```
  - **Files**:
    - `alembic/versions/20260518_0019_create_pg_enums.py` (NUEVO, solo `op.execute("CREATE TYPE ...")` x 4; downgrade `DROP TYPE` x 4 en orden inverso).
  - Commit: `refactor(db): CREATE TYPE para 4 PG ENUMs (story_source, story_mode, pair_type, revision_author_kind)`

---

- [ ] **E3 — Migration 0020: aplicar ENUMs a columnas + unificar `judge_evaluations.source`**
  - **Acceptance**:
    - `judge_evaluations.source`: 18 rows con `'app'` actualizados a `'requerimiento'`.
    - `story_generations.source` ahora es tipo `story_source`.
    - `story_generations.mode_id` ahora es tipo `story_mode` (nullable preservado).
    - `judge_evaluations.source` ahora es tipo `story_source` (NOT NULL, default `requerimiento`).
    - `story_pairs.pair_type` ahora es tipo `pair_type`.
    - `story_revisions.author_kind` ahora es tipo `revision_author_kind`.
    - Models con `sa.Enum(..., name="...", create_type=False)`.
    - Sites de código que usaban `"app"` actualizados a `StorySource.REQUERIMIENTO.value`.
  - **Verify**:
    ```bash
    docker compose exec web alembic upgrade head
    # Verificar tipos en psql
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT column_name, udt_name FROM information_schema.columns
      WHERE table_name = '\''story_generations'\'' AND column_name IN ('\''source'\'', '\''mode_id'\'');"'
    # Esperado: source = story_source, mode_id = story_mode

    # Verificar el rename data
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT source, COUNT(*) FROM judge_evaluations GROUP BY source;"'
    # Esperado: requerimiento | 18  (NO debe aparecer 'app')

    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    # 191 passed (asumiendo que ningún test rompe)
    ```
  - **Files**:
    - `alembic/versions/20260518_0020_apply_enums_to_columns.py` (NUEVO).
      - Patrón: `op.execute("UPDATE judge_evaluations SET source='requerimiento' WHERE source='app'")` + `op.alter_column(..., type_=sa.Enum(..., name="...", create_type=False), postgresql_using="<col>::<pg_type>")` x 5.
      - Downgrade: revert columnas a `String(N)` + `UPDATE judge_evaluations SET source='app'`.
    - `src/core/db/models/story_models.py`: tipos `source`, `mode_id`, `author_kind`, `kind` (último queda String — eso es E4) → `sa.Enum(..., create_type=False)`.
    - `src/core/db/models/evaluation_models.py`: `source` → `sa.Enum(StorySource, name="story_source", create_type=False)`, default `StorySource.REQUERIMIENTO`.
    - `src/core/db/models/pairing_models.py`: `pair_type` → `sa.Enum(PairType, name="pair_type", create_type=False)`.
    - `src/core/schemas/jsonb.py:50`: `source: str | None = "app"` → `source: StorySource | None = StorySource.REQUERIMIENTO`.
    - `src/domains/evaluation/repositories/judge_evaluations_repository.py:37`: `or "app"` → `or StorySource.REQUERIMIENTO.value`.
    - `src/domains/stories/services/story/generation_service.py:282, 707`: `"source": "app"` → `"source": StorySource.REQUERIMIENTO.value`.
    - `src/domains/stories/services/story_disk.py:101`: `"source": "app"` → `"source": StorySource.REQUERIMIENTO.value`.
    - `src/domains/stories/services/story/pairs.py:43,186-190`: `PAIR_TYPES = tuple(t.value for t in PairType)`; comparaciones `pair_type == PairType.ZERO_VS_THREE.value` (o `pair_type == "0v3"` sigue ok ya que StrEnum compara igual; preferir enum).
    - `src/domains/evaluation/schemas.py:37`: `PairType = Literal["0v3","0v4","3v4"]` → `from src.core.db.enums import PairType` (mismo nombre, override). Cuidado con colisión.
  - Commit: `refactor(db): aplicar ENUMs a columnas + unificar judge_evaluations.source a requerimiento`

---

- [ ] **E4 — Migration 0021: TEXT + CHECK para 3 columnas evolving (statuses + kind)**
  - **Acceptance**: 3 CHECK constraints añadidos con nombre `ck_<tabla>_<columna>_allowed_values` para:
    - `story_jobs.status` ∈ {queued, running, completed, failed}
    - `llm_text_suggestions.status` ∈ {pending, accepted, rejected, superseded}
    - `story_annotations.kind` ∈ {highlight, underline, comment}
    - `server_default` agregado donde el código usa default Python.
  - **Verify**:
    ```bash
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT conname, conrelid::regclass FROM pg_constraint
      WHERE conname LIKE '\''ck_%_allowed_values'\'';"'
    # 3 constraints listados

    # Test manual de violacion
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      BEGIN; UPDATE story_jobs SET status = '\''foo'\'' WHERE id = (SELECT id FROM story_jobs LIMIT 1); ROLLBACK;"'
    # ERROR check constraint violation
    ```
  - **Files**:
    - `alembic/versions/20260518_0021_text_check_for_statuses_and_kind.py` (NUEVO).
    - `src/core/db/models/story_models.py`: agregar `server_default` a `status` (`'queued'` y `'pending'`); kind queda sin default.
  - Commit: `refactor(db): TEXT + CHECK para job_status, suggestion_status, annotation_kind`

---

- [ ] **E5 — Migration 0022: CHECK constraints invariants (discriminator + pair)**
  - **Acceptance**: 3 CHECK constraints sobre `story_generations` y `story_pairs`:
    - `ck_story_gen_requerimiento_invariant`: `source <> 'requerimiento' OR (user_id IS NOT NULL AND mode_id IS NOT NULL)`
    - `ck_story_gen_public_invariant`: `source <> 'evaluator_public' OR (user_id IS NULL AND mode_id IS NOT NULL)`
    - `ck_story_pairs_both_or_neither`: `(story_a_id IS NULL) = (story_b_id IS NULL)`
  - **Verify**:
    ```bash
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT conname FROM pg_constraint WHERE conname LIKE '\''ck_story_gen_%_invariant'\'' OR conname = '\''ck_story_pairs_both_or_neither'\'';"'
    # 3 constraints listados

    # Test invariant
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      BEGIN; INSERT INTO story_generations (id, run_id, request_json, response_json, source, user_id)
        VALUES (gen_random_uuid(), '\''test-violation'\'', '\''{}'\''::jsonb, '\''{}'\''::jsonb, '\''requerimiento'\''::story_source, NULL);
      ROLLBACK;"'
    # ERROR check constraint violation
    ```
  - **Files**:
    - `alembic/versions/20260518_0022_check_constraints_invariants.py` (NUEVO).
  - Commit: `refactor(db): CHECK invariants (story_gen discriminator + story_pairs both-or-neither)`

---

- [ ] **E6 — Tests nuevos en `tests/unit/db/`**
  - **Acceptance**: 3 archivos de test verdes:
    - `test_enums_pg_sync.py` — introspection: `pg_enum` labels == `list(StorySource)`.
    - `test_check_constraints.py` — INSERT con `source='requerimiento'+user_id=NULL` levanta `IntegrityError`.
    - `test_pair_invariant.py` — INSERT con `story_a_id NULL, story_b_id NOT NULL` levanta `IntegrityError`.
  - **Verify**:
    ```bash
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/db/ -v
    # 3 nuevos passing
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    # 194 passed total
    ```
  - **Files**:
    - `tests/unit/db/__init__.py` (NUEVO si pytest no descubre el subdir)
    - `tests/unit/db/test_enums_pg_sync.py` (NUEVO)
    - `tests/unit/db/test_check_constraints.py` (NUEVO)
    - `tests/unit/db/test_pair_invariant.py` (NUEVO)
  - Commit: `test(db): tests para PG ENUM sync + CHECK constraints invariants`

---

- [ ] **E7 — Cierre: mypy + ruff + smoke manual + carry-over update**
  - **Acceptance**:
    - `mypy --config-file mypy.ini src/core src/domains/auth` → 0 errors (incluyendo `src/core/db/enums.py`).
    - `ruff check .` → clean.
    - Smoke manual: 1 cuento `/requerimiento` + 1 par público generan correctamente con los tipos nuevos.
    - `docs/process/carry-over.md` CO-7 actualizado marcando PR-DB2 como ✅.
  - **Verify**:
    ```bash
    docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
    docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .
    # Manual: levantar UI, generar, verificar persistencia
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT id, source, mode_id, pg_typeof(source), pg_typeof(mode_id) FROM story_generations ORDER BY created_at DESC LIMIT 3;"'
    # Esperado: pg_typeof devuelve story_source y story_mode
    ```
  - **Files**:
    - `docs/process/carry-over.md` (actualizar CO-7: marcar PR-DB2 como ✅, PR-DB3/DB4 pendientes).
    - Eventual fix de mypy/ruff si algo cae.
  - Commit: `docs: marcar PR-DB2 cerrado en CO-7 (carry-over)`

---

- [ ] **E8 — Actualizar body del PR #40 + push final del PR-DB2**
  - **Acceptance**: PR #40 (draft) body refleja PR-DB1 + PR-DB2 con changelog completo; PR sigue draft hasta cerrar DB3+DB4.
  - **Verify**:
    ```bash
    git push
    gh pr view 40
    # Body muestra ambas fases
    ```
  - **Files**: ninguno editado, solo `gh pr edit 40 --body "..."`.

---

## Convenciones aplicables

- Conventional Commits sin `Co-Authored-By`.
- 1 migration = 1 commit (puede incluir model edits + code edits del mismo cambio).
- Migrations con docstring de 2-4 líneas explicando WHY.
- `upgrade()` + `downgrade()` ambos verificados con round-trip.
- Aplicar skill `postgresql-table-design` en cada decisión.
- Aplicar skill `python-type-safety` al introducir `StrEnum` (signatures + Mapped[...]).
- Aplicar skill `pydantic` en `src/core/schemas/jsonb.py` (StorySource en lugar de str).

## Out of scope (recordatorio)

- Normalización JSONB (judge_dimension_scores, response_json cleanup) → PR-DB3.
- Reescribir docs (database.md) → PR-DB4.
- Mover validación al boundary HTTP → PR-DB4.
- Frontend.
- Borrar columnas, renombrar tablas.
- Merge del PR.

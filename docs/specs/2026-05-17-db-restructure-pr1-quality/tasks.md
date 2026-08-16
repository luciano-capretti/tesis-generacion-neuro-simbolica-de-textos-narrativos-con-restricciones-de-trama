# Tasks: PR-DB1 — Quality of life del schema

Lista accionable derivada de [`./plan.md`](./plan.md). Orden estricto: Q0 → Q7.

Por cada migration (Q2..Q5): primero escribir migration + edit del model → `upgrade head` → round-trip `downgrade -1` + `upgrade head` → verificar en psql → commit. Si round-trip falla, fixear antes de avanzar.

---

- [ ] **Q0 — Commit SDD + push + abrir PR draft**
  - **Acceptance**: SDD versionado, rama pusheada, PR draft contra `main` abierto con link al spec/plan/tasks.
  - **Verify**: `gh pr view` muestra el PR; el body linkea a `docs/specs/2026-05-17-db-restructure-pr1-quality/`.
  - **Files**:
    - `git add docs/specs/2026-05-17-db-restructure-pr1-quality/{spec,plan,tasks}.md`
    - Commit: `docs(specs): SDD del PR-DB1 quality of life del schema`
    - `git push -u origin refactor/db-restructure`
    - `gh pr create --base main --draft --title "refactor(db): PR-DB1 quality of life (server_defaults + updated_at + deleted_at + indexes)" --body "<linkea spec/plan/tasks + scope acotado>"`

---

- [ ] **Q1 — Verificar baseline antes de tocar la DB**
  - **Acceptance**: tests + mypy + ruff verdes en `HEAD` actual; alembic apunta a `0014`; DB en estado conocido (backup ya existe en `backups/`).
  - **Verify**:
    ```bash
    docker compose exec web alembic current
    # debe mostrar 20260517_0014_cleanup_dead_pipeline_keys
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    # 191 passed
    docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
    docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .
    ```
  - **Files**: ninguno editado.

---

- [ ] **Q2 — Migration 0015: `server_default` en 4 booleanos**
  - **Acceptance**: migration aplica, downgrade revierte, `\d+` muestra los 4 defaults nuevos. Models reflejan el cambio.
  - **Verify**:
    ```bash
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d+ users" -c "\d+ story_generations"'
    # is_active y is_admin con "default true/false"; persisted_to_disk e is_favorite con "default false"
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    # 191 passed
    ```
  - **Files**:
    - `alembic/versions/20260518_0015_server_defaults_bools.py` (nueva)
    - `src/core/db/models/auth_models.py` (`is_active`, `is_admin` agregan `server_default=text(...)`)
    - `src/core/db/models/story_models.py` (`story_generations.persisted_to_disk`, `is_favorite` agregan `server_default=text("false")`)
  - Commit: `refactor(db): server_default explicito en booleanos (users + story_generations)`

---

- [ ] **Q3 — Migration 0016: `updated_at` en 3 tablas con backfill desde `created_at`**
  - **Acceptance**: columna `updated_at TIMESTAMPTZ NOT NULL` agregada en `story_generations`, `story_features`, `judge_evaluations`. Rows existentes con `updated_at = created_at`. Models con `onupdate=func.now()`.
  - **Verify**:
    ```bash
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT COUNT(*) FILTER (WHERE updated_at = created_at) AS backfilled, COUNT(*) AS total
      FROM story_generations;"'
    # backfilled = total (todas las rows existentes)
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    ```
  - **Files**:
    - `alembic/versions/20260518_0016_updated_at_3_tables.py` (nueva)
      - Patrón: `add_column nullable=True` → `UPDATE x SET updated_at = created_at` → `ALTER COLUMN SET NOT NULL` + `SET DEFAULT now()`.
    - `src/core/db/models/story_models.py` (`story_generations`, `story_features`: agregar `updated_at` Column)
    - `src/core/db/models/evaluation_models.py` (`judge_evaluations`: agregar `updated_at` Column)
  - Commit: `refactor(db): agregar updated_at en story_generations + story_features + judge_evaluations`

---

- [ ] **Q4 — Migration 0017: `deleted_at` + índice parcial en `llm_text_suggestions` y `story_jobs`**
  - **Acceptance**: columna `deleted_at TIMESTAMPTZ NULL` + índice parcial `WHERE deleted_at IS NOT NULL` agregados en las 2 tablas. Repos sin cambios (caso de uso queda como follow-up).
  - **Verify**:
    ```bash
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d+ llm_text_suggestions" -c "\d+ story_jobs"'
    # deleted_at TIMESTAMPTZ + ix_*_deleted_at parcial visible
    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    ```
  - **Files**:
    - `alembic/versions/20260518_0017_deleted_at_llm_suggestions_jobs.py` (nueva)
    - `src/core/db/models/story_models.py` (`llm_text_suggestions`, `story_jobs`: agregar `deleted_at` Column + `Index(...)` parcial en `__table_args__`)
  - Commit: `refactor(db): agregar deleted_at + indice parcial en llm_text_suggestions y story_jobs`

---

- [ ] **Q5 — Migration 0018: 8 índices en FKs sin indexar + 2 índices semánticos**
  - **Acceptance**: 10 índices creados (8 FK + `mode_id` parcial + `(story_document_id, revision DESC)` composite). Audit query de "FK sin índice" devuelve 0.
  - **Verify**:
    ```bash
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head

    # Audit final
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT c.conrelid::regclass AS table, a.attname AS fk_col
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
      WHERE c.contype = '\''f'\''
        AND NOT EXISTS (
          SELECT 1 FROM pg_index i
          WHERE i.indrelid = c.conrelid AND a.attnum = ANY(i.indkey)
        );"'
    # 0 filas (todas las FKs tienen indice)

    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT indexname, indexdef FROM pg_indexes
      WHERE indexname IN (
        '\''ix_story_generations_mode_id_partial'\'',
        '\''ix_story_revisions_doc_revision_desc'\''
      );"'
    # 2 filas con los indexdef esperados

    docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -q
    ```
  - **Files**:
    - `alembic/versions/20260518_0018_missing_fk_and_semantic_indexes.py` (nueva, 10 índices)
    - `src/core/db/models/story_models.py` (declarar índices en `__table_args__` de las tablas correspondientes)
    - `src/core/db/models/pairing_models.py` (declarar 2 índices de `story_pairs` en `__table_args__`)
  - Commit: `refactor(db): indexar 8 FKs + mode_id partial + composite story_revisions`

---

- [ ] **Q6 — Cierre: lint, mypy, smoke manual, doc update**
  - **Acceptance**:
    - `ruff check .` clean.
    - `mypy --config-file mypy.ini src/core src/domains/auth` clean.
    - Smoke manual: 1 cuento `/requerimiento` mode 4 + 1 par `/api/public/pairs` generan correctamente; ambos rows en `story_generations` tienen `updated_at` poblado.
    - `docs/process/carry-over.md` con entrada CO-7 (refactor global de DB) marcando PR-DB1 como cerrado.
  - **Verify**:
    ```bash
    docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .
    docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
    # Manual: levantar UI, generar, verificar en psql
    docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
      SELECT id, source, updated_at, created_at FROM story_generations ORDER BY created_at DESC LIMIT 3;"'
    ```
  - **Files**:
    - `docs/process/carry-over.md` (agregar CO-7 con bullet "PR-DB1 cerrado, PR-DB2..DB4 pendientes")
    - Eventual fix de lint/mypy si algo cae.
  - Commit: `docs: cerrar CO-7 sub-item PR-DB1` (si carry-over necesita edit)

---

- [ ] **Q7 — Convertir PR a Ready + esperar OK para mergear**
  - **Acceptance**: PR sale de draft, body actualizado con changelog completo de las 4 migrations + auditoría FK + smoke manual confirmado. Esperar `mergealo` explícito del usuario antes de `gh pr merge`.
  - **Verify**:
    ```bash
    gh pr ready
    gh pr view
    # body refleja los 4 cambios + 8 FKs indexadas + 2 indices semanticos
    ```
  - **Files**: ninguno editado, solo `gh pr edit --body` + `gh pr ready`.

---

## Convenciones aplicables

- Conventional Commits sin `Co-Authored-By`.
- Cada commit = 1 migration + edits del model correspondiente. NO mezclar migrations.
- Migrations con docstring de 2-4 líneas explicando WHY.
- `upgrade()` Y `downgrade()` ambos implementados y verificados.
- Aplicar skill `postgresql-table-design` en cada decisión: `TIMESTAMPTZ`, `BOOLEAN NOT NULL + server_default`, índices parciales `WHERE deleted_at IS NULL/IS NOT NULL`, **toda FK necesita índice explícito**.
- Si una migration toca >5 columnas, considerar split (no aplica acá — Q3/Q4 son chicas, Q5 es masiva pero homogénea = ok).

## Out of scope (recordatorio)

- ENUMs, CHECK constraints, cambios de tipo de columna → PR-DB2.
- Normalización JSONB (judge_dimension_scores, response_json cleanup) → PR-DB3.
- Mover validación al boundary HTTP, reescribir doc database.md, tests nuevos → PR-DB4.
- Frontend.
- Borrar columnas, renombrar.
- Tocar repos/services (excepto si la migration rompe imports — no debería).

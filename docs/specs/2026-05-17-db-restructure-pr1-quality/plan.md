# Plan: PR-DB1 — Quality of life del schema

Plan técnico para implementar [`./spec.md`](./spec.md). Rama: `refactor/db-restructure` (ya creada desde `main`).

## Enfoque general

4 migrations Alembic chicas, una por tipo de cambio. Cada migration tiene `upgrade()` Y `downgrade()` funcionales con round-trip verificado antes de pasar a la siguiente. Cero cambios de tipo, cero ENUMs, cero CHECK — eso es PR-DB2.

Después de cada migration: actualizar el `Model` correspondiente en `src/core/db/models/*.py` para que el schema declarativo refleje la realidad (consistencia, autogenerate futuro).

## Auditoría FK sin índice (resultado real de psql sobre la DB actual)

PG no indexa FKs automáticamente. Las siguientes 8 FK están **sin índice explícito**:

| Tabla | Columna FK | ON DELETE | Comentario uso |
|---|---|---|---|
| `story_documents` | `source_generation_id` | SET NULL | JOIN frecuente desde generation_service |
| `story_revisions` | `parent_revision_id` | SET NULL | Lookup poco frecuente; el get_latest usa otro path |
| `story_annotations` | `created_by_user_id` | SET NULL | Query por user (admin) — vale el índice |
| `story_annotations` | `revision_id` | SET NULL | Lookup poco frecuente; documentar |
| `llm_text_suggestions` | `resolved_revision_id` | SET NULL | Lookup poco frecuente |
| `story_jobs` | `generation_id` | SET NULL | JOIN desde el polling de jobs |
| `story_pairs` | `story_a_id` | SET NULL | JOIN frecuente desde admin/pairs |
| `story_pairs` | `story_b_id` | SET NULL | JOIN frecuente desde admin/pairs |

**Decisión**: índice en las 8. Aunque algunas se usen poco, PG también necesita índice en columnas FK para que `DELETE` en la tabla padre no haga full scan en la tabla hija. Si la tabla padre crece (users + generations crecen siempre), el cost del DELETE sin índice explota. El cost de un B-tree extra es marginal.

## Mapping de cambios → archivos

### Migration 0015 — `server_default` en booleanos

Booleanos auditados:

| Tabla | Columna | Default Python | `server_default` actual | Acción |
|---|---|---|---|---|
| `users` | `is_active` | True | (ninguno) | agregar `text("true")` |
| `users` | `is_admin` | False | (ninguno) | agregar `text("false")` |
| `story_generations` | `persisted_to_disk` | False | (ninguno) | agregar `text("false")` |
| `story_generations` | `is_favorite` | False | (ninguno) | agregar `text("false")` |
| `story_annotations` | `is_resolved` | False | `"false"` (ya) | OK, no tocar |
| `story_pairs` | `is_evaluated` | False | `"false"` (ya) | OK, no tocar |

**Migration**: `op.alter_column(... server_default=sa.text("..."))` para las 4 columnas que faltan.
**Downgrade**: `op.alter_column(... server_default=None)`.
**Models**: agregar `server_default=text("false"/"true")` en los `Column(...)` correspondientes.

### Migration 0016 — `updated_at` en 3 tablas

Tablas y razón:

- `story_generations`: se mutea `is_favorite` (UPDATE), `persisted_to_disk` (UPDATE post-persist), futuro `deleted_at`. Necesita timestamp de última escritura.
- `story_features`: se reran (recálculo de features); útil saber cuándo.
- `judge_evaluations`: se pueden rerun (cambio de modelo juez); útil saber cuándo.

**Migration**:
```python
op.add_column("story_generations", sa.Column("updated_at", sa.DateTime(timezone=True),
    server_default=sa.func.now(), nullable=False))
# Backfill desde created_at (rows existentes ya tienen valor por server_default = now() en el ALTER,
# pero queremos que refleje la fecha real de creación, no la de la migration):
op.execute("UPDATE story_generations SET updated_at = created_at")
# Idem para story_features, judge_evaluations.
```

**Downgrade**: `op.drop_column(...)` x3.

**Models**: agregar `Column("updated_at", DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)`. El `onupdate=func.now()` es lado SQLAlchemy y aplica en cada `flush()` (decisión confirmada en spec).

### Migration 0017 — `deleted_at` en 2 tablas

Tablas: `llm_text_suggestions`, `story_jobs`. Agregar columna nullable + índice parcial consistente con el patrón de las otras 8 tablas con soft-delete.

**Migration**:
```python
op.add_column("llm_text_suggestions", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
op.create_index("ix_llm_text_suggestions_deleted_at", "llm_text_suggestions", ["deleted_at"],
    postgresql_where=sa.text("deleted_at IS NOT NULL"))
# Idem story_jobs.
```

**Downgrade**: drop_index → drop_column x2.

**Models**: agregar `deleted_at = Column(DateTime(timezone=True), nullable=True, index=True)` + el `Index(..., postgresql_where=...)` en `__table_args__`.

**Repos**: NO se modifican en este PR. El filtro `WHERE deleted_at IS NULL` se introducirá cuando haya caso de uso real para soft-delete en estas tablas (eso es follow-up). La columna queda lista, sin uso activo. Documentar en docstring del Model.

### Migration 0018 — Índices nuevos

8 FKs sin índice (tabla arriba) + 2 índices semánticos:

```python
# FKs sin indice
op.create_index("ix_story_documents_source_generation_id", "story_documents", ["source_generation_id"])
op.create_index("ix_story_revisions_parent_revision_id", "story_revisions", ["parent_revision_id"])
op.create_index("ix_story_annotations_created_by_user_id", "story_annotations", ["created_by_user_id"])
op.create_index("ix_story_annotations_revision_id", "story_annotations", ["revision_id"])
op.create_index("ix_llm_text_suggestions_resolved_revision_id", "llm_text_suggestions", ["resolved_revision_id"])
op.create_index("ix_story_jobs_generation_id", "story_jobs", ["generation_id"])
op.create_index("ix_story_pairs_story_a_id", "story_pairs", ["story_a_id"])
op.create_index("ix_story_pairs_story_b_id", "story_pairs", ["story_b_id"])

# Indices semanticos
# 1. story_generations.mode_id para queries del admin (count por mode):
op.create_index("ix_story_generations_mode_id_partial", "story_generations", ["mode_id"],
    postgresql_where=sa.text("deleted_at IS NULL AND mode_id IS NOT NULL"))
# 2. story_revisions composite para get_latest_revision (ORDER BY revision DESC):
op.create_index("ix_story_revisions_doc_revision_desc", "story_revisions",
    ["story_document_id", sa.text("revision DESC")])
```

**Downgrade**: drop_index x10.

**Models**: declarar los 10 índices en `__table_args__` con el mismo nombre.

## Archivos críticos a modificar

| Archivo | Cambios |
|---|---|
| `src/core/db/models/auth_models.py` | `users.is_active`, `users.is_admin` → `server_default` |
| `src/core/db/models/story_models.py` | `story_generations`: 2 bools server_default + `updated_at` + `mode_id` index; `story_features`: `updated_at`; `story_revisions`: composite index; `story_documents`: index FK; `story_annotations`: 2 indexes FK; `llm_text_suggestions`: `deleted_at` + 2 indexes; `story_jobs`: `deleted_at` + index FK |
| `src/core/db/models/evaluation_models.py` | `judge_evaluations`: `updated_at` |
| `src/core/db/models/pairing_models.py` | `story_pairs`: 2 indexes FK |
| `src/core/db/models/admin_models.py` | (ningún cambio esperado — verificar al final) |
| `alembic/versions/20260518_0015_server_defaults_bools.py` | nueva |
| `alembic/versions/20260518_0016_updated_at_3_tables.py` | nueva |
| `alembic/versions/20260518_0017_deleted_at_llm_suggestions_jobs.py` | nueva |
| `alembic/versions/20260518_0018_missing_fk_and_semantic_indexes.py` | nueva |

## Funciones / utilidades existentes a reusar

- Patrón de **índice parcial** `WHERE deleted_at IS NOT NULL` ya usado en 8 tablas (ver `ix_users_deleted_at`, `ix_corpus_features_deleted_at`, etc.) — replicar el mismo patrón en las 2 tablas nuevas.
- Patrón de **`DateTime(timezone=True)` + `server_default=func.now()`** ya usado en `created_at` de todas las tablas — replicar.
- Patrón de **`Index(..., postgresql_where=...)`** en `__table_args__` ya consolidado (ver `story_models.py`).
- Migration de referencia para composite con ORDER: `alembic/versions/20260516_0012_story_pairs_set_null_index.py`.

## Verificación end-to-end

Después de cada migration:

```bash
# Round-trip (idempotente)
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -1
docker compose exec web alembic upgrade head

# Verificar en psql
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d+ <tabla>"'
```

Al cierre del PR (después de las 4 migrations):

```bash
# Tests siguen verdes
docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -v
# 191 passed

# Mypy + ruff
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .

# Auditoria final: 0 FK sin indice
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT c.conrelid::regclass AS table, a.attname AS fk_col
FROM pg_constraint c
JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
WHERE c.contype = '\''f'\''
  AND NOT EXISTS (
    SELECT 1 FROM pg_index i
    WHERE i.indrelid = c.conrelid AND a.attnum = ANY(i.indkey)
  );
"'
# Debe devolver 0 filas

# Smoke: 1 cuento /requerimiento + 1 par publico. Verificar updated_at en story_generations.
```

## Riesgos y mitigaciones

- **R1**: `alter_column ... server_default=...` sobre una tabla grande puede bloquear escrituras brevemente. En dev no hay problema; documentar para prod futuro.
  **Mitigación**: NO aplica en dev; en prod (futuro) → considerar `CONCURRENTLY` o usar default sin rewrite (PG ≥ 11 lo hace sin rewrite para defaults non-volatile).

- **R2**: `op.add_column` con `server_default=func.now()` y `nullable=False` sobre tabla con rows existentes puede rewriteat la tabla (RIESGO de tiempo en prod). En dev OK.
  **Mitigación**: en dev no es problema. Para prod (futuro): patrón estándar es `add_column nullable=True` → `UPDATE` backfill → `ALTER COLUMN ... SET NOT NULL`. Lo aplicamos igual acá por disciplina (3 pasos en cada migration de `updated_at`).

- **R3**: `onupdate=func.now()` en SQLAlchemy se dispara en el `flush()` ORM. Si algún script hace `UPDATE` SQL crudo, no se aplica. **No conocemos ningún caller así actualmente**, pero queda como deuda.
  **Mitigación**: aceptable por simplicidad (decisión confirmada en spec). Si en el futuro aparece un script raw, evaluar trigger PG.

- **R4**: Crear índices sobre tablas grandes bloquea escrituras. En dev no hay problema.
  **Mitigación**: dev usa `op.create_index(...)` plano. Para prod futuro: documentar que las migrations de índices se aplicarán con `op.create_index(..., postgresql_concurrently=True)` (Alembic soporta el flag).

- **R5**: Los modelos quedan desincronizados con la DB entre migration y edit del modelo.
  **Mitigación**: cada commit incluye migration + edit del model en el mismo PR (no en commits separados). Si rompe, no se mergea.

## Salida esperada

- 4 commits en `refactor/db-restructure` (1 por migration + edit del model correspondiente).
- 1 commit final con SDD (este bundle).
- PR contra `main` con link a este spec/plan/tasks, body listando los 4 cambios + 8 FKs indexadas + 2 índices semánticos.
- `docs/process/carry-over.md` con CO-7 abierto (apunta al refactor global) y nota de que PR-DB1 está cerrado.

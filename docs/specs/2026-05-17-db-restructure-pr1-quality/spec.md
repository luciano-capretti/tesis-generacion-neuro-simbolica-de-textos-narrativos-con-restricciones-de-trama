# Spec: PR-DB1 — Quality of life del schema (bajo riesgo)

Primer PR del refactor integral de la DB (ver plan global en `~/.claude/plans/vivid-swimming-otter.md`). Foco: **arreglar inconsistencias mecánicas sin tocar tipos ni semántica**. Cero migraciones de datos, cero cambios de columnas existentes. Solo agregados (defaults, índices, una nueva columna `deleted_at` en 2 tablas).

## Objetivo

Cerrar las 4 deudas técnicas más visibles del schema actual sin riesgo de breaking changes:

1. **Booleanos con `server_default` ausente**: hoy varios bools dependen del default de Python (`default=True`). Si un INSERT manual (psql, script de seed, migration futura) omite el valor → falla. Agregar `server_default` consistente en **todos** los booleanos del schema.
2. **`updated_at` faltante** en 3 tablas que sí se mutan (`story_generations`, `story_features`, `judge_evaluations`). Sin esta columna, no podemos saber cuándo se tocó por última vez una row (ej. cuándo el user marcó `is_favorite=true`, cuándo se reran las features).
3. **Índices faltantes** detectados en la auditoría:
   - `story_generations.mode_id` no indexado pero filtrado en queries del admin.
   - `story_revisions(story_document_id, revision DESC)` composite faltante para `get_latest_revision()`.
   - Patrón de índice parcial `WHERE deleted_at IS NULL` aplicado inconsistente (algunas tablas sí, otras no).
   - **Auditar todas las FK** que no tienen índice explícito (PG no las auto-indexa — regla del skill `postgresql-table-design`).
4. **Soft-delete inconsistente**: `llm_text_suggestions` y `story_jobs` no tienen `deleted_at`. Agregar la columna para consistencia con las otras 8 tablas que sí lo tienen, sin tocar la lógica de filtros del repo (eso lo hace PR-DB4 cuando se mueva validación al boundary).

**Outcome**: schema más robusto a INSERTs externos, queries de admin más rápidas, una columna `deleted_at` consistente en las tablas que la necesitaban. **Cero cambios** de tipo de columna, cero ENUMs, cero CHECK constraints (eso es PR-DB2).

## Supuestos

1. La DB de dev se puede levantar y migrar libremente; backup ya existe en `backups/pre-db-restructure_20260517_165023.sql`.
2. Las 14 migraciones Alembic actuales son válidas y la rama parte de `main` con la cabeza apuntando a la última (`20260517_0014_cleanup_dead_pipeline_keys`).
3. Postgres del proyecto es 16-alpine → soporta `WHERE deleted_at IS NULL` partial indexes, `UNIQUE NULLS NOT DISTINCT` (PG15+), `server_default` con expresiones SQL.
4. Agregar `server_default=text("false")` a un bool con `default=False` en Python NO cambia el comportamiento de las rows existentes (todas tienen el valor explícito ya); solo blinda INSERTs futuros que omitan la columna.
5. Agregar `updated_at` con `server_default=func.now()` a tablas con rows existentes hará que esas rows queden con `updated_at = now()` al momento de la migration. Es aceptable porque la DB es de dev.
6. Agregar `deleted_at` (nullable, sin default) a `llm_text_suggestions` y `story_jobs` no cambia el comportamiento del código actual (queda `NULL` para todas las rows existentes; los repositorios no filtran por `deleted_at` en estas dos tablas, eso es follow-up).

## Stack

Sin cambios. Sigue:
- PostgreSQL 16
- SQLAlchemy 2.x + Alembic
- Python 3.13 + Pydantic v2
- Docker Compose

## Comandos

```bash
# Generar migration manualmente (autogenerate es ruidoso para estos cambios)
docker compose exec web alembic revision -m "descripcion corta"

# Aplicar
docker compose exec web alembic upgrade head

# Round-trip de seguridad (debe ser idempotente)
docker compose exec web alembic downgrade -1
docker compose exec web alembic upgrade head

# Verificar schema en psql
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\d+ story_generations"'

# Tests + lint
docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -v
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .
```

## Estructura del proyecto

Sin cambios estructurales. Archivos tocados:

```
src/core/db/models/
  auth_models.py          (server_default en is_active)
  story_models.py         (server_default en bools + updated_at en story_generations/story_features + deleted_at en story_jobs/llm_text_suggestions)
  evaluation_models.py    (updated_at en judge_evaluations)
  pairing_models.py       (verificar server_default en is_evaluated, ya tiene)
  admin_models.py         (ningun cambio probable; verificar)

alembic/versions/
  20260518_0015_*.py      Migration 1: server_defaults en bools (todas las tablas)
  20260518_0016_*.py      Migration 2: updated_at en 3 tablas + trigger/onupdate
  20260518_0017_*.py      Migration 3: deleted_at en llm_text_suggestions + story_jobs
  20260518_0018_*.py      Migration 4: indices nuevos (FKs sin indice + partial + composite)

docs/specs/2026-05-17-db-restructure-pr1-quality/
  spec.md plan.md tasks.md   este bundle
```

## Estilo de código

Aplican (per skills + `CLAUDE.md`):

- **`postgresql-table-design`**:
  - `TIMESTAMPTZ` (alias `DateTime(timezone=True)` en SQLAlchemy) para todas las nuevas columnas de tiempo.
  - `BOOLEAN NOT NULL` con `server_default` apropiado (`text("true")` / `text("false")`).
  - Índices parciales `WHERE deleted_at IS NULL` para columnas de filtro frecuente en tablas con soft-delete.
  - Índices composite con la columna más selectiva primero; `revision DESC` para "latest revision".
  - **Toda FK necesita índice explícito** — PG no los crea automáticamente.
- **`python-code-style`**: `ruff check + format` limpio sobre los `.py` editados antes del commit.
- **CLAUDE.md**:
  - Migrations tienen docstring corto explicando el WHY.
  - Comentarios solo cuando el WHY no es obvio.
  - Conventional Commits sin `Co-Authored-By`.

Convenciones de migrations en este repo:
- Naming: `YYYYMMDD_NNNN_descripcion_snake.py` (ya establecido).
- Docstring superior con `Revision ID`, `Revises`, `Create Date` + 2-4 líneas de "qué hace y por qué".
- `upgrade()` y `downgrade()` ambos implementados (round-trip obligatorio).
- Operaciones idempotentes (`op.add_column` con `if_not_exists=True` cuando aplica; `op.create_index(... if_not_exists=True)`).

## Estrategia de testing

PR-DB1 no introduce lógica nueva → no se agregan tests unitarios nuevos. La verificación es:

1. **Round-trip Alembic**: `upgrade head` → `downgrade -1` (x4 veces) → `upgrade head`. Cada migration debe revertirse limpiamente.
2. **Tests unitarios existentes**: `pytest tests/unit/` debe seguir verde (191 tests). Los modelos cambian pero las queries que ya existen no.
3. **Mypy + ruff**: clean.
4. **Smoke psql**: confirmar con `\d+ <tabla>` que cada cambio se aplicó (nuevos índices listados, `server_default` visible, `deleted_at` presente en las 2 nuevas tablas).
5. **Smoke manual end-to-end**: generar 1 cuento `/requerimiento` (mode 4) + 1 par `/api/public/pairs` y confirmar que las rows nuevas tienen `updated_at` poblado, índices se usan (EXPLAIN sobre query del admin con filtro `mode_id`).

## Límites

- **Siempre:**
  - 1 migration por tipo de cambio (no mezclar `server_default` con índices en la misma migration).
  - Cada migration tiene `upgrade()` Y `downgrade()` funcionales.
  - Verificar round-trip antes de pasar a la siguiente migration.
  - Aplicar el skill `postgresql-table-design` en cada decisión.
  - SDD: pedir OK del usuario entre SPECIFY → PLAN → TASKS → IMPLEMENT.

- **Preguntar primero:**
  - Si una FK sin índice tiene un patrón de uso que sugiere que NO necesita índice (ej. nunca se hace JOIN sobre ella).
  - Si aparece un bool con default ambiguo (default `True` pero semántica "opt-in").
  - Si el `updated_at` automático requiere un trigger PG (vs `onupdate=func.now()` en SQLAlchemy — ambos funcionan, el trigger es más robusto pero más invasivo).

- **Nunca:**
  - Tocar tipos de columna existentes (eso es PR-DB2).
  - Crear ENUM, CHECK constraint, o cambiar nullability de columnas existentes (PR-DB2).
  - Normalizar JSONB (PR-DB3).
  - Mover validación de repo a boundary (PR-DB4).
  - Borrar columnas o renombrar.
  - Tocar `src/api/`, `src/domains/*/services/`, `src/domains/*/repositories/` salvo si la migración rompe imports (no debería).
  - Frontend.
  - Mergear sin OK explícito.
  - `Co-Authored-By` en commits.

## Criterios de éxito

1. 4 migrations nuevas (0015..0018) aplicadas, cada una con round-trip verificado (`upgrade` + `downgrade` + `upgrade` sin error).
2. `\d+` en psql de cada tabla tocada muestra los cambios esperados:
   - Bools con `default ...` en la columna.
   - `updated_at` presente en `story_generations`, `story_features`, `judge_evaluations`.
   - `deleted_at` presente en `llm_text_suggestions`, `story_jobs`.
   - Índice `ix_story_generations_mode_id_partial` parcial existe.
   - Índice composite `ix_story_revisions_doc_revision_desc` existe.
   - Todas las columnas FK que listamos en el audit (en `plan.md`) tienen su índice.
3. `pytest tests/unit/ -v` → **191 passed**.
4. `mypy --config-file mypy.ini src/core src/domains/auth` → 0 errors.
5. `ruff check .` → clean.
6. Smoke manual: 1 cuento por `/requerimiento` + 1 par público generados, ambas filas con `updated_at` no-NULL en `story_generations`, judge_evaluations con `updated_at`.
7. PR contra `main` abierto con link al spec/plan/tasks de esta carpeta y descripción del scope acotado.

## Preguntas abiertas

1. **`updated_at` auto-update**: ¿`onupdate=func.now()` (lado SQLAlchemy, requiere que TODA escritura pase por ORM) o `CREATE TRIGGER` PG (más invasivo pero blinda escrituras directas con `UPDATE` SQL)? Recomendación: **`onupdate=func.now()` por simplicidad**, dado que el repo ya pasa todo por ORM. Si un día se introduce un script con SQL crudo, se evalúa el trigger.
2. **`deleted_at` en `story_jobs`**: ¿cuándo se marcaría como deleted? Probablemente nunca se borren jobs (son audit de runs LLM). Agregar la columna para consistencia + futuro, pero **no agregar filtro en queries** hasta tener un caso de uso. Esto va en el spec, no requiere decisión adicional.

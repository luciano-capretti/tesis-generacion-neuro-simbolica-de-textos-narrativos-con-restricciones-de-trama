# Plan: PR-DB2 — ENUMs nativos + CHECK constraints

Plan técnico para implementar [`./spec.md`](./spec.md). Rama: `refactor/db-restructure` (continúa el PR #40 sin mergear).

## Enfoque general

4 migrations Alembic chicas en el orden que minimiza el blast radius:

1. **0019** — `CREATE TYPE` para los 4 ENUMs PG (sin tocar columnas, idempotente).
2. **0020** — `ALTER COLUMN ... TYPE pg_enum USING ...::pg_enum` + data update `judge_evaluations.source = 'app'` → `'requerimiento'` (mismo commit).
3. **0021** — TEXT (ya son `String`) + `ADD CONSTRAINT CHECK` para 3 columnas evolving (`status` en 2 tablas + `kind` en 1).
4. **0022** — CHECK constraints sobre `story_generations` (discriminator) y `story_pairs` (both-or-neither).

Cada migration con `upgrade()` Y `downgrade()` verificados. Models actualizados en el mismo commit que la migration.

## Mapping detallado

### 4 PG ENUMs

| PG type name | Valores | Tabla(s).columna(s) | Default |
|---|---|---|---|
| `story_source` | `requerimiento`, `evaluator_public` | `story_generations.source`, `judge_evaluations.source` | n/a |
| `story_mode` | `0`, `1`, `2`, `3`, `4` | `story_generations.mode_id` | n/a (nullable) |
| `pair_type` | `0v3`, `0v4`, `3v4` | `story_pairs.pair_type` | n/a |
| `revision_author_kind` | `user`, `llm`, `system` | `story_revisions.author_kind` | n/a |

### 3 TEXT + CHECK (evolving)

| Tabla.columna | CHECK values | Default |
|---|---|---|
| `story_jobs.status` | `queued`, `running`, `completed`, `failed` | `queued` (server_default) |
| `llm_text_suggestions.status` | `pending`, `accepted`, `rejected`, `superseded` | `pending` |
| `story_annotations.kind` | `highlight`, `underline`, `comment` | n/a |

Constraint naming: `ck_<tabla>_<columna>_allowed_values`.

### 3 CHECK invariants (discriminator + pair completeness)

| Constraint | Tabla | Predicado |
|---|---|---|
| `ck_story_gen_requerimiento_invariant` | `story_generations` | `source = 'requerimiento' → user_id IS NOT NULL AND mode_id IS NOT NULL` |
| `ck_story_gen_public_invariant` | `story_generations` | `source = 'evaluator_public' → user_id IS NULL AND mode_id IS NOT NULL` |
| `ck_story_pairs_both_or_neither` | `story_pairs` | `(story_a_id IS NULL) = (story_b_id IS NULL)` |

Sintaxis CHECK con NULL semantics — uso `CASE` o implicación `NOT (...) OR (...)` para forzar truthiness:

```sql
CHECK (
  source <> 'requerimiento' OR (user_id IS NOT NULL AND mode_id IS NOT NULL)
)
```

### Unificación `judge_evaluations.source = 'app'` → `'requerimiento'`

**Sites en código a actualizar** (verificado con grep):

| Archivo:Línea | Cambio |
|---|---|
| `src/core/db/models/evaluation_models.py:53` | `default="app"` → `default="requerimiento"` (después: tipo `sa.Enum(StorySource)`) |
| `src/domains/evaluation/repositories/judge_evaluations_repository.py:37` | `or "app"` → `or StorySource.REQUERIMIENTO.value` |
| `src/domains/stories/services/story/generation_service.py:282, 707` | `"source": "app"` → `"source": StorySource.REQUERIMIENTO.value` |
| `src/domains/stories/services/story_disk.py:101` | `"source": "app"` → `"source": StorySource.REQUERIMIENTO.value` (este es el dict del JSON en disco; mantener consistencia) |
| `src/core/schemas/jsonb.py:50` | `source: str | None = "app"` → `source: StorySource | None = StorySource.REQUERIMIENTO` (Pydantic) |

Data update SQL en migration 0020:
```sql
UPDATE judge_evaluations SET source = 'requerimiento' WHERE source = 'app';
```

## `src/core/db/enums.py` (nuevo)

```python
"""Enums Python espejando los PG ENUMs declarados en migration 0019.

Usar estos enums en signatures de dominio + schemas Pydantic + writes a la
DB en vez de strings libres. SQLAlchemy hace el cast str ↔ enum automatico
cuando el Column es `sa.Enum(MyEnum, name="pg_type_name", create_type=False)`.

`create_type=False` evita que SQLAlchemy intente recrear el tipo PG: solo
las migrations Alembic lo crean.

Ver tests/unit/db/test_enums_pg_sync.py: introspeccion verifica 1:1 entre
estos enums y los PG types.
"""
from enum import StrEnum


class StorySource(StrEnum):
    REQUERIMIENTO = "requerimiento"
    EVALUATOR_PUBLIC = "evaluator_public"


class StoryMode(StrEnum):
    MODE_0 = "0"
    MODE_1 = "1"
    MODE_2 = "2"
    MODE_3 = "3"
    MODE_4 = "4"


class PairType(StrEnum):
    ZERO_VS_THREE = "0v3"
    ZERO_VS_FOUR = "0v4"
    THREE_VS_FOUR = "3v4"


class RevisionAuthorKind(StrEnum):
    USER = "user"
    LLM = "llm"
    SYSTEM = "system"
```

## Archivos críticos a modificar

| Archivo | Cambio |
|---|---|
| `src/core/db/enums.py` | NUEVO — 4 `StrEnum` |
| `alembic/versions/20260518_0019_create_pg_enums.py` | NUEVO — `CREATE TYPE` x 4 |
| `alembic/versions/20260518_0020_apply_enums_to_columns.py` | NUEVO — ALTER + UPDATE rename |
| `alembic/versions/20260518_0021_text_check_for_statuses_and_kind.py` | NUEVO — ADD CHECK constraint x 3 |
| `alembic/versions/20260518_0022_check_constraints_invariants.py` | NUEVO — discriminator + pair both-or-neither |
| `src/core/db/models/story_models.py` | `source`, `mode_id`, `author_kind` → `sa.Enum(...)`; `status` y `kind` con server_default |
| `src/core/db/models/evaluation_models.py` | `source` → `sa.Enum(StorySource)`, default cambia |
| `src/core/db/models/pairing_models.py` | `pair_type` → `sa.Enum(PairType)` |
| `src/core/schemas/jsonb.py` | `source: StorySource \| None` con default `REQUERIMIENTO` |
| `src/domains/stories/services/story_disk.py:101` | usar enum |
| `src/domains/stories/services/story/generation_service.py:282, 707` | usar enum |
| `src/domains/stories/services/story/pairs.py:43, 186-190` | `PAIR_TYPES = tuple(PairType)` + comparaciones con enum |
| `src/domains/evaluation/repositories/judge_evaluations_repository.py:37` | usar enum |
| `src/domains/evaluation/schemas.py:37` | `PairType = Literal[...]` → reusar `PairType` StrEnum |
| `tests/unit/db/test_enums_pg_sync.py` | NUEVO — introspection 1:1 |
| `tests/unit/db/test_check_constraints.py` | NUEVO — INSERT inválido falla |
| `tests/unit/db/test_pair_invariant.py` | NUEVO — INSERT par medio falla |
| `tests/unit/db/conftest.py` o `__init__.py` | NUEVO si hace falta para descubrir el subdir |

## Funciones / utilidades existentes a reusar

- `src/story_engine/schemas.py:45` define `SourceFlow = Literal["requerimiento", "evaluadores", "evaluator_public"]`. **No reusable directamente** (incluye `evaluadores` legacy). Documentar en el spec que ese Literal se queda como está hasta PR-DB4 (es un schema de request HTTP); el nuevo `StorySource` enum es para escritura a DB.
- `src/domains/stories/services/story/pairs.py:43` ya tiene `PAIR_TYPES = ("0v3", "0v4", "3v4")` — reemplazar por `PAIR_TYPES = tuple(t.value for t in PairType)`.
- `tests/unit/conftest.py` ya maneja DB ephemeral con TRUNCATE; los tests nuevos heredan automáticamente.
- Patrón de migration con `op.execute("UPDATE ...")` ya consolidado en 0013/0014/0016 — reusar.

## Verificación end-to-end

Después de cada migration:

```bash
# Round-trip
docker compose up -d --build web   # solo si la migration toca models también
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -1
docker compose exec web alembic upgrade head

# Verificar en psql
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT t.typname, e.enumlabel FROM pg_type t JOIN pg_enum e ON t.oid = e.enumtypid
WHERE t.typnamespace = '\''public'\''::regnamespace ORDER BY t.typname, e.enumsortorder;"'
```

Al cierre del PR-DB2:

```bash
# Tests
docker compose exec -T -e PYTHONPATH=/app web pytest tests/unit/ -v
# 191 + 3 = 194 passed

# Verificar 4 ENUMs creados
# Verificar 3 CHECK constraints custom
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT conname, conrelid::regclass FROM pg_constraint
WHERE conname LIKE '\''ck_%'\'' OR conname LIKE '\''ck_story_%'\'';"'

# Mypy + ruff
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check .

# Smoke manual
# 1. /requerimiento mode 4 → confirmar source='requerimiento', mode_id='4' aceptados
# 2. /api/public/pairs → confirmar pair_type='0v3' aceptado
# 3. INSERT manual con source='foo' debe fallar con IntegrityError
```

## Riesgos y mitigaciones

- **R1**: `ALTER COLUMN ... TYPE pg_enum USING ...::pg_enum` puede fallar si algún row tiene un valor fuera del set. **Audit ya hecho**: 0 violaciones. **Mitigación adicional**: en la migration, `SELECT DISTINCT` previo + `RAISE` si aparece un valor inesperado (defensive coding).

- **R2**: SQLAlchemy con `sa.Enum(StorySource)` por defecto genera `CREATE TYPE` al crear tablas. Como las tablas YA existen, esto rompe en producción/dev fresh. **Mitigación**: usar `sa.Enum(StorySource, name="story_source", create_type=False)` — la migration 0019 crea el tipo; el modelo solo lo referencia.

- **R3**: Mezclar `StrEnum` (Python) con string literales en el código puede generar comparaciones falsas (`"requerimiento" == StorySource.REQUERIMIENTO` es `True` con StrEnum, pero el linter o el reader puede confundirse). **Mitigación**: usar `.value` explícito en sites que serializan a dict/JSON; usar el enum en comparaciones internas.

- **R4**: Migration 0020 hace `UPDATE judge_evaluations SET source='requerimiento' WHERE source='app'` y luego cambia el tipo. Si el UPDATE falla (por algún motivo), el ALTER del tipo va a fallar también porque queda un valor inválido. **Mitigación**: `BEGIN; UPDATE; ALTER TYPE; COMMIT;` en una sola transacción (Alembic ya hace transactional DDL).

- **R5**: `src/core/schemas/jsonb.py` cambio de `source: str | None` a `source: StorySource | None` puede romper si algún caller pasa un dict con `source` que sea un string libre que ya no matchea el enum. **Mitigación**: grep + lectura. Si hay caller que pasa string libre, mantenerlo como `str | StorySource` (Pydantic acepta ambos al validar) o convertir el caller.

- **R6**: PG ENUM en mypy es `str` (StrEnum hereda de str), pero en SQLAlchemy 2.x con `Mapped[StorySource]` requiere el type hint exacto. **Mitigación**: probar mypy y ajustar — el patrón `Mapped[StorySource]` debería funcionar con SQLAlchemy 2.x sin issues.

- **R7**: `tests/unit/db/` es nuevo subdir. Si pytest no lo descubre, agregar `__init__.py` o ajustar `pytest.ini`. **Mitigación**: verificar `pytest tests/unit/db/` después de crearlo.

## Salida esperada

- 4 commits nuevos en `refactor/db-restructure` (1 por migration + edits del model + tests si aplica).
- Eventual commit final con sync de tests + cierre del SDD.
- PR #40 sigue draft con scope creciente (PR-DB1 + PR-DB2).
- `docs/process/carry-over.md` con CO-7 actualizado: PR-DB1 + PR-DB2 marcados ✅, PR-DB3/DB4 pendientes.

# Spec: PR-DB2 — ENUMs nativos + CHECK constraints

Segunda fase del refactor integral de la DB (CO-7). Continúa en la misma rama `refactor/db-restructure` (PR #40) **sin mergear** PR-DB1.

## Objetivo

Reemplazar el patrón actual de "string libre + comentario inline" en columnas con set cerrado de valores, por una de dos disciplinas DB-enforced:

1. **PG ENUM** para sets cerrados y estables (modos de la tesis, source del flow, pair_type).
2. **TEXT + CHECK** para sets que pueden evolucionar con el tiempo (status de jobs/suggestions, kind de annotation).

La distinción la marca explícitamente el skill `postgresql-table-design`:
> "Enums: `CREATE TYPE ... AS ENUM` for small, stable sets. For business-logic-driven and evolving values → use TEXT (or INT) + CHECK or lookup table."

Adicionalmente, agregar **CHECK constraints** sobre `story_generations` para garantizar el invariante del discriminator: `source='requerimiento'` exige `user_id` y `mode_id` NOT NULL; `source='evaluator_public'` exige `user_id NULL` y `mode_id NOT NULL`. Hoy esto vive solo en código Python y no se viola en ningún row (verificado), pero la DB debería garantizarlo.

**Outcome**: imposible insertar valores inválidos (`source='foo'`, `mode_id='99'`, par fantasma con `story_a_id NULL`) — la DB rechaza con IntegrityError antes de que la app lo vea. Validación bajada al lugar correcto.

## Supuestos

1. La DB de dev tiene los valores reales auditados:
   - `story_generations.source` ∈ {`requerimiento` (18), `evaluator_public` (68)}.
   - `story_generations.mode_id` ∈ {`0` (30), `1` (1), `2` (1), `3` (32), `4` (22)}.
   - `story_pairs.pair_type` ∈ {`0v3` (24), `0v4` (3), `3v4` (7)}.
   - `story_revisions.author_kind` ∈ {`system` (18)}.
   - `judge_evaluations.source` ∈ {`app` (18)} — **inconsistente** con `story_generations.source`; lo unificamos a `requerimiento` en este PR (data update + ENUM compartido).
   - `story_jobs.status` ∈ {`completed` (18)}. Tabla soporta 4 valores en código (queued/running/completed/failed).
   - `llm_text_suggestions` y `story_annotations` están **vacías** → migración trivial.
2. Los 7 invariants candidatos del CHECK constraint se cumplen ya en la DB actual (verificado con SQL): 0 violaciones. La migration que agrega el CHECK no necesita data cleanup.
3. La lista de valores de los ENUMs es **cerrada para el alcance de la tesis**: no se prevé agregar más modos ni tipos de par. Si en un futuro hiciera falta, requiere `ALTER TYPE ... ADD VALUE` (PG soporta, pero es transaccional sólo en bloque DDL aparte).
4. Cambiar `judge_evaluations.source` de `'app'` a `'requerimiento'` es seguro: la app actualmente filtra solo por presencia/ausencia, no por valor exacto (verificar en repo).

## Stack

Sin cambios.

## Comandos

Sin cambios respecto al PR-DB1. Comando nuevo útil:

```bash
# Inspeccionar ENUMs en PG
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
SELECT t.typname, e.enumlabel
FROM pg_type t JOIN pg_enum e ON t.oid = e.enumtypid
WHERE t.typnamespace = '\''public'\''::regnamespace
ORDER BY t.typname, e.enumsortorder;"'

# Test de un CHECK constraint (debe fallar)
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
BEGIN; INSERT INTO story_generations (id, run_id, request_json, response_json, source, user_id)
VALUES (gen_random_uuid(), '\''test'\'', '\''{}'\''::jsonb, '\''{}'\''::jsonb, '\''requerimiento'\'', NULL);
ROLLBACK;"'
# Esperado: ERROR: new row for relation "story_generations" violates check constraint
```

## Estructura del proyecto

### Archivos nuevos

```
src/core/db/
  enums.py                NUEVO — clases Python (StrEnum) que matchean los PG ENUMs

alembic/versions/
  20260518_0019_create_pg_enums.py                NUEVO — CREATE TYPE para 4 ENUMs
  20260518_0020_apply_enums_to_columns.py         NUEVO — ALTER columns USING enum, unifica judge_evaluations.source
  20260518_0021_text_check_for_evolving_statuses.py  NUEVO — TEXT + CHECK para 3 columnas evolving
  20260518_0022_check_constraints_story_generations.py  NUEVO — discriminator CHECK + story_pairs CHECK
```

### Archivos modificados

```
src/core/db/models/
  story_models.py         5 Column types pasan de String(N) a sa.Enum o text+check
  evaluation_models.py    judge_evaluations.source: String(32) → sa.Enum + default
  pairing_models.py       pair_type: String(8) → sa.Enum

src/domains/stories/services/story/
  generation_service.py   strings literales source='app' → StorySource.REQUERIMIENTO
  pairs.py                strings literales pair_type → PairType.X
  presets.py              (revisar uso de modes)

src/domains/stories/repositories/
  story_repository.py     (revisar usos de source/mode_id que comparan strings)

src/api/routers/
  story.py / evaluator_public.py   adapt strings literales si aplica

src/domains/evaluation/repositories/
  judge_evaluations_repository.py   source default
```

## Estilo de código

- **`postgresql-table-design`**:
  - PG ENUM solo para sets cerrados y estables (`story_source`, `story_mode`, `pair_type`, `revision_author_kind`).
  - TEXT + CHECK para sets que pueden evolucionar (`job_status`, `suggestion_status`, `annotation_kind`).
  - CHECK constraints con nombre explícito (`ck_<tabla>_<invariante>`).
  - Usar `sa.Enum(MyEnum, name="pg_enum_name", create_type=False)` en SQLAlchemy una vez creado el tipo por migration (`create_type=False` evita recreación accidental).
- **`pydantic`**: schemas que reciben estos valores en el boundary HTTP deben tipar como `Literal["requerimiento", "evaluator_public"]` o reusar la `StrEnum` Python. Coherencia ORM↔HTTP.
- **`python-type-safety`**: `StrEnum` (no `str` libre) en signatures de funciones de dominio que pasan source/mode/status.
- **`python-design-patterns`**: NO crear una jerarquía de clases por enum; clases planas en `src/core/db/enums.py`.
- **CLAUDE.md**: identificadores Python en inglés; valores del ENUM se quedan como están porque son ya inglés/ASCII (`requerimiento` es el valor histórico, no se renombra para no romper data dev existente).

## Estrategia de testing

- **Round-trip Alembic**: las 4 migrations deben ser revertibles individualmente (`downgrade -1` x4 → `upgrade head`).
- **Pytest existente**: las 191 pasan + si rompe algún test por strings literales hardcodeados, se fixea en el mismo PR.
- **Tests nuevos**:
  - `tests/unit/db/test_enums_pg_sync.py`: introspection — cada `StrEnum` Python tiene 1:1 con su PG ENUM (count + valores).
  - `tests/unit/db/test_check_constraints.py`: INSERT inválido (`source='requerimiento' + user_id=NULL`) levanta `IntegrityError`.
  - `tests/unit/db/test_pair_invariant.py`: INSERT de par medio (`story_a_id NULL, story_b_id NOT NULL`) levanta `IntegrityError`.
- **Mypy + ruff**: limpio.
- **Smoke manual**: 1 cuento `/requerimiento` + 1 par público. Confirmar que el INSERT sigue funcionando con los tipos nuevos.

## Límites

- **Siempre:**
  - 1 migration por tipo de cambio (ENUM create separado de ENUM apply).
  - Cada migration con `upgrade()` Y `downgrade()` verificados.
  - Si una migration hace data update (renombrar `'app'` → `'requerimiento'`), `downgrade` debe revertir el rename.
  - SDD: pedir OK del usuario entre fases.
  - Aplicar skill `postgresql-table-design` en cada decisión (cuando dudar: ENUM o TEXT+CHECK).

- **Preguntar primero:**
  - Si aparece código que filtra `judge_evaluations.source = 'app'` como string literal y romperíamos al unificar a `'requerimiento'`.
  - Si encontramos rows nuevas (post-audit) con valores inesperados que rompan el ENUM/CHECK al aplicar.
  - Si una columna que íbamos a hacer ENUM tiene un caso ambiguo (ej. valores futuros previsibles).

- **Nunca:**
  - Crear ENUM sobre una columna cuya cardinalidad no esté cerrada para la tesis.
  - Normalizar JSONB (eso es PR-DB3).
  - Reescribir docs (eso es PR-DB4).
  - Tocar el FE (los strings que el FE manda deben seguir siendo aceptados por los `StrEnum` con valor idéntico).
  - Borrar columnas, renombrar tablas, cambiar nullability fuera del discriminator.
  - `Co-Authored-By` en commits.

## Criterios de éxito

1. 4 migrations nuevas (0019..0022) aplicadas, round-trip verificado cada una.
2. PG tiene 4 ENUMs nativos: `story_source`, `story_mode`, `pair_type`, `revision_author_kind` (verificable con query `pg_type`).
3. 3 columnas con CHECK constraint TEXT-based: `story_jobs.status`, `llm_text_suggestions.status`, `story_annotations.kind`.
4. 3 CHECK constraints sobre `story_generations`: `ck_story_gen_requerimiento_invariant`, `ck_story_gen_public_invariant`, y sobre `story_pairs`: `ck_story_pairs_both_or_neither`.
5. `judge_evaluations.source` unificada a usar el mismo ENUM `story_source` (18 rows con `'app'` → `'requerimiento'`).
6. `src/core/db/enums.py` con las 4 `StrEnum` Python; tests `test_enums_pg_sync.py` verde.
7. Tests `test_check_constraints.py` y `test_pair_invariant.py` verdes (INSERT inválido falla con `IntegrityError`).
8. `pytest tests/unit/` → 191 + 3 nuevos = **194 passed**.
9. `mypy --config-file mypy.ini src/core src/domains/auth` → 0 errors.
10. `ruff check .` → clean.
11. Smoke manual: 1 cuento + 1 par funcionan, sin regresiones.
12. PR #40 (draft) actualizado con changelog de la fase 2 + auditoría real de valores.

## Preguntas abiertas

1. **`judge_evaluations.source = 'app'` → `'requerimiento'` rename**: confirmar que no hay caller en código (BE o tools/cli) que compare el string literal `'app'`. Audit con grep antes de la migration 0020. **Default**: si aparece, se actualiza en el mismo commit.
2. **`story_jobs.status` con solo 1 valor real** (`completed`): la tabla puede recibir los otros 3 (`queued`, `running`, `failed`) cuando un job falle en mid-run. Confirmar que el código define los 4. **Default**: el CHECK acepta los 4 aunque solo 1 esté materializado.
3. **`source = 'requerimiento'` (español) en valores ENUM**: ¿lo dejamos así por compat con la data existente o lo migramos a `'authenticated'` o similar? **Default**: dejarlo. CLAUDE.md dice identificadores Python en inglés pero los **valores de datos** son histórico — no romperlos.

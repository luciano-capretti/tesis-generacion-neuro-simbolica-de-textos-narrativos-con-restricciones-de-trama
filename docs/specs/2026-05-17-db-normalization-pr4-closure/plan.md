# Plan: PR-NORM4 — Cierre (mypy admin + tests invariants + docs)

## Contexto

NORM1/2/3 cerraron la parte schema + mypy strict de `evaluation` / `llm` / `stories`. Falta:
- **mypy strict `src/domains/admin/*`** → último módulo, cierra **CO-2 completo**.
- **Tests de invariants** que defienden contra regresiones del refactor entero.
- **Docs finales** del schema post-NORM.

Sin migrations. PR mecánico + defensivo. Estimado ~3.5h.

## Decisiones clave

1. **Replicar patrones NORM3** para fixes mypy (list comprehension para `Sequence[Row]`, `Any` para SQLAlchemy `stmt`, `list[ColumnElement[bool]]` en vez de `list[BinaryExpression]`). Cero invención.
2. **Confirmar `int(callable)` antes de fixearlo** — si es bug real, fix de comportamiento + test de regresión.
3. **Tests de invariants viven en `tests/unit/db/`** — bucket consolidado (ya hay `test_check_constraints.py`, `test_pair_invariant.py`, etc.).
4. **`pg_enum` introspection** via `SELECT enumlabel FROM pg_enum JOIN pg_type ON ...` comparada contra `[e.value for e in StrEnum]`.
5. **No tocar admin más allá de lo necesario** — esto es PR de cierre, no de refactor de admin.

## Fixes mypy admin (20 errores)

### Patrón A — `list[BinaryExpression].append(ColumnElement[bool])` invariance (10 errores)

Sites: `metrics_repository.py:385/387/393`, `audit_query_repository.py:81/85/88/89/92`, `users_repository.py:53`.

```python
# antes
conditions: list[BinaryExpression] = []
conditions.append(StoryGeneration.user_id == user_id)  # ColumnElement

# después
conditions: list[ColumnElement[bool]] = []  # widen al supertype
conditions.append(StoryGeneration.user_id == user_id)
```

`BooleanClauseList` (de `or_(...)`) es subtipo de `ColumnElement[bool]` también — el widening cubre los 2 casos.

### Patrón B — `int(callable)` (5 errores)

Sites: `metrics_repository.py:309/310/311/312`, `audit_query_repository.py:53`.

**Confirmar primero**: leer el código, identificar si:
- (a) Bug real: se está pasando `func.count(...)` sin invocar (e.g. `int(func.count)` en vez de `db.scalar(select(func.count(...)))`).
- (b) Falsa alarma: `int` shadowing alguna función local, o helper interno.

Si (a): fix runtime (extraer `.scalar()` antes) + test de regresión en `tests/unit/admin/`.
Si (b): rename del local o `cast`.

### Patrón C — `Sequence[Row]` casting (5 errores)

Sites: `metrics_repository.py:110`, `metrics_repository.py:261-264`.

```python
# antes
job_counts = dict(db.execute(stmt).all())  # Sequence[Row] != Iterable[tuple]
_fill(rows)  # Sequence[Row] != list

# después
job_counts: dict[str, int] = {row[0]: int(row[1]) for row in db.execute(stmt).all()}
_fill([(row[0], row[1]) for row in rows])
```

### `job_counts` sin annotation (1 error, subsumido en C)

Se resuelve junto con el patrón C (anotando el dict comprehension explícito).

## Tests de invariants (nuevos)

### `tests/unit/db/test_normalization_invariants.py`

5 tests:

1. **`test_judge_dim_score_check_rejects_out_of_range`**: inserta `score=0` y `score=11` en `judge_dimension_scores` → `IntegrityError`.
2. **`test_pair_dim_score_check_rejects_out_of_range`**: idem en `pair_dimension_scores`.
3. **`test_human_eval_dim_score_check_rejects_out_of_range`**: idem en `human_evaluation_dimension_scores`.
4. **`test_anchor_range_check_rejects_inverted`**: insertar `anchor_start=10, anchor_end=5` en `story_annotations` y `llm_text_suggestions` → `IntegrityError` (defiende migration 0038).
5. **`test_fk_cascade_deletes_dim_scores`**: borrar `pair_evaluations` row → `pair_dimension_scores` se borra automáticamente (FK CASCADE).

### `tests/unit/db/test_enums_coverage.py`

1 test parametrizado sobre los 6 PG ENUMs:

```python
@pytest.mark.parametrize("pg_enum_name, py_enum", [
    ("story_source", StorySource),
    ("story_mode", StoryMode),
    ("pair_type", PairType),
    ("revision_author_kind", RevisionAuthorKind),
    ("judge_dimension", JudgeDimension),
    ("pair_side", PairSide),
])
def test_pg_enum_matches_python_strenum(db_session, pg_enum_name, py_enum):
    """Introspección: el set de labels del PG ENUM debe coincidir 1:1
    con los values del Python StrEnum. Defiende contra drift schema↔código."""
    pg_labels = set(db_session.execute(text("""
        SELECT enumlabel FROM pg_enum
        JOIN pg_type ON pg_enum.enumtypid = pg_type.oid
        WHERE pg_type.typname = :name
    """), {"name": pg_enum_name}).scalars().all())
    py_labels = {e.value for e in py_enum}
    assert pg_labels == py_labels
```

## Docs

### `docs/architecture/database.md`

Reescritura para reflejar schema completo post-NORM (la última escritura fue en PR-DB4, antes de NORM):

- **Tablas nuevas**: `pair_dimension_scores`, `human_evaluation_dimension_scores` (NORM1).
- **Columnas escalares nuevas** (NORM2): listar las 7 extracciones por tabla.
- **TEXT[] nuevos** (NORM3): `story_features.{aoi_names,themes,characters}`, `corpus_features.{aoi_names,themes,characters}` + GIN indexes.
- **CHECK constraints nuevos** (NORM2 + 0038): score 1..10 en 3 dim_scores; anchor_end > anchor_start en 2 anchors.
- **PG ENUMs**: 6 (5 + `pair_side` agregado en NORM1).
- **JSONB legítimos restantes** (~4 cols): `payload_json` audit en `judge_evaluations`/`story_features`/`corpus_features`/`human_evaluation_records`; `llm_response_json`, `request_json`, `comparison_payload`, `body_editor_json`, snapshots de revisions, `body_marks_json`, `characters_override_json`, `metadata_json`, `query_json`, `body_json`, `request_json`/`response_json` en suggestions/jobs. Listar con justificación (shape variable, audit trail, eventos heterogéneos).

Sección nueva "Política de normalización" con criterios:
- Shape cerrado fijo → columnas escalares.
- `list[T]` con `T` primitivo → `T[]` nativo + GIN.
- `list[T]` con `T` shape variable → JSONB.
- Audit trails / snapshots / eventos → JSONB.

### `docs/process/carry-over.md`

- **CO-2 → Completados**: resumen final (5 módulos strict: `core`, `domains/{auth,evaluation,stories,admin}`, `llm`). Cierre del refactor de type-safety global.
- Confirmar CO-9 ya cerrado en NORM2.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| **R1** — `int(callable)` resulta ser bug real con efecto en producción de admin metrics. | Confirmar con `git blame` + lectura de contexto antes de fixear. Si es bug, agregar test de regresión + nota en commit message. |
| **R2** — Test de `pg_enum` falla porque algún PG ENUM tiene labels stale (legacy de migration 0019/0020). | Investigar con introspección manual antes de cerrar. Si hay drift, abrir sub-PR de cleanup. |
| **R3** — `list[ColumnElement[bool]]` widening rompe inferencia downstream (operadores `and_/or_`). | Probar uno por archivo, correr tests incrementalmente. |
| **R4** — Doc reescrita queda desactualizada al merge (si hay más cambios pendientes). | Reescribirla al final, post-fixes mypy. |

## Verificación end-to-end

```bash
# 1. Type + lint
docker compose exec web mypy --config-file mypy.ini src/core src/domains src/llm
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  --entrypoint "" web ruff check .

# 2. Tests
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web pytest tests/unit/ -q
# Esperado: 263+ verde (257 + 5 invariants + 1 enums parametrizado×6)

# 3. Smoke (sin migrations, solo confirma boot)
docker compose up --build
# /api/health → 200
```

## Orden de implementación

1. **mypy admin** (time-boxed 1.5h):
   - Patrón A en los 3 archivos (variance) — ~30 min.
   - Patrón B (`int(callable)`) — confirmar primero, fix después — ~30 min.
   - Patrón C (`Sequence[Row]`) — ~20 min.
   - Verificar `mypy --strict full` = 0 — ~10 min.
2. **Tests invariants** — ~1h.
3. **Tests enums** — ~20 min.
4. **Docs** (`database.md` + `carry-over.md`) — ~40 min.
5. **Smoke + commit + push + PR**.

## Criterios de paso a fase TASKS

- [x] Spec aprobado.
- [x] Plan cubre 4 bloques (mypy admin, invariants, enums, docs) con time-box.
- [x] Patrones de fix replicables de NORM3.
- [x] `int(callable)` flagged para confirmación pre-fix.
- [ ] **OK del usuario para pasar a fase TASKS.**

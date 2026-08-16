# Plan: PR-NORM3 — Features arrays a `TEXT[]` + GIN + mypy strict stories

## Contexto

PR-NORM1 (rúbricas humanas) y PR-NORM2 (7 extracciones escalares) están mergeados en `refactor/db-normalization`. PR-NORM3 cierra el **TIER 3** del refactor: 6 columnas JSONB de tipo `list[str]` pasan a `TEXT[]` nativo de PG, con índices GIN para queries `@>` / `&&`.

**Cambio clave vs plan original** (`vivid-swimming-otter.md`): la auditoría de la DB (`SELECT jsonb_typeof(characters_json->0) ...`) confirmó **27/27 rows** con `characters` como `list[str]`, **0 rows** con dicts. Se descarta la tabla `feature_characters` 1:N (over-engineering basado en supuesto incorrecto) a favor de la solución simple: `TEXT[]` directo.

**Outcome buscado**:
- −6 cols JSONB de shape cerrado; +6 cols `TEXT[]` queryables + 6 índices GIN.
- `payload_json` queda como audit trail completo en ambas tablas.
- `mypy --strict` activo en `src/domains/stories/*` → cierre completo de CO-2.

## Decisiones clave

1. **Sin tabla nueva** — el shape real es `list[str]`. Si el LLM evoluciona a estructurado, se decide en su momento.
2. **No backfill** — schema-only, data descartable (criterio NORM1/2).
3. **Signature interna sin cambios** — `FeaturesPayload.characters` ya es `list[Any]` (acepta `list[str]`); los repos pasan el array directo a la columna. Cero churn en boundary HTTP / productores.
4. **GIN sobre `TEXT[]`** — herramienta canónica per skill `postgresql-table-design`. Acelera `WHERE aoi_names @> ARRAY['DONOR']` y `WHERE aoi_names && ARRAY['DONOR','CONFLICT']`.
5. **`payload_json` queda intacto** — audit trail del JSON original del LLM con todos los keys extras (`extra="allow"` en Pydantic).
6. **Una migration por tabla** — 0039 (story_features) y 0040 (corpus_features). Tablas independientes, no hay dependencias cross.
7. **mypy strict stories** — pesa más que las migrations; va en el mismo PR para cerrar CO-2 entero.

## Migrations

Ambas schema-only, sin DML. Round-trip `upgrade head` + `downgrade -2` + `upgrade head` debe correr limpio.

### Migration 0039 — `story_features`

```python
# upgrade
op.add_column("story_features", sa.Column("aoi_names", ARRAY(Text()), nullable=True))
op.add_column("story_features", sa.Column("themes", ARRAY(Text()), nullable=True))
op.add_column("story_features", sa.Column("characters", ARRAY(Text()), nullable=True))
op.drop_column("story_features", "aoi_names_json")
op.drop_column("story_features", "themes_json")
op.drop_column("story_features", "characters_json")
# GIN indexes
op.execute("CREATE INDEX ix_story_features_aoi_names_gin ON story_features USING GIN (aoi_names)")
op.execute("CREATE INDEX ix_story_features_themes_gin ON story_features USING GIN (themes)")
op.execute("CREATE INDEX ix_story_features_characters_gin ON story_features USING GIN (characters)")

# downgrade — inverso
```

### Migration 0040 — `corpus_features`

Idéntica a 0039 cambiando `story_features` → `corpus_features`.

**Justificación de orden**: 2 tablas independientes; no importa cuál primero. Numeración secuencial 0039 → 0040 para mantener el patrón.

## Modelos (SQLAlchemy)

### `src/core/db/models/story_models.py`

**`StoryFeatures`** (líneas 278-282):
- DROP: `characters_json: Mapped[list[Any] | None]`, `themes_json: Mapped[list[Any] | None]`, `aoi_names_json: Mapped[list[str] | None]`.
- ADD:
  ```python
  aoi_names: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
  themes: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
  characters: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
  ```
- Comentario WHY: "PR-NORM3 (0039): 3 arrays JSONB list[str] → TEXT[] nativo + GIN. Audit trail completo en `payload_json`."

**`CorpusFeatures`** (líneas 306-310): mismo patrón.

`ARRAY` ya importado de `sqlalchemy.dialects.postgresql` por NORM2 (`updated_fields`).

## Repos + service

### `src/domains/stories/repositories/story_features_repository.py`

Cambio mínimo en el dict `fields`:

```python
fields = {
    # ...
    "characters": payload.characters,    # antes: "characters_json"
    "themes": payload.themes,            # antes: "themes_json"
    "aoi_names": payload.aoi_names,      # antes: "aoi_names_json"
    "payload_json": payload.model_dump(mode="json"),
    "saved_path": saved_path,
}
```

### `src/domains/stories/repositories/corpus_features_repository.py`

Idem.

**No hay otros sites en el código que escriban estas columnas** — verificado con grep en `src/` y `tools/`.

## Schemas Pydantic

**Sin cambios.** `FeaturesPayload` ya tiene:
```python
characters: list[Any] | None = None
themes: list[Any] | None = None
aoi_names: list[str] | None = None
```

`list[Any]` para `characters`/`themes` es lo suficientemente laxo para aceptar `list[str]` (que es lo que el LLM produce hoy) y no rompe si en el futuro suma dicts (los rechazaría a nivel DB porque `TEXT[]` no acepta dicts — pero eso es deseable: forzaría una migration explícita). Decisión: dejar `list[Any]` para mantener compatibilidad de tipos, la DB es el guardrail.

## mypy strict expansion (`src/domains/stories/*`)

**Scope**: cierre completo de CO-2.

Pasos:
1. Agregar `[mypy-src.domains.stories.*]` con `strict = True` en `mypy.ini`.
2. Resolver errores módulo por módulo (los más probables: `generation_service.py`, `pairs.py`, repos con `dict[str, Any]` dinámicos).
3. Estrategia: anotar return types faltantes, reemplazar `Any` por TypedDict / dataclass donde el shape sea estable, dejar `Any` explícito donde realmente sea dinámico (e.g., LLM response parsing).
4. Verificar `mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation src/domains/stories src/llm` → 0 errors.

**Riesgo**: si supera 5h, splittear. Sub-fase G del IMPLEMENT decide on the fly: arranca, time-boxed a 2h; si quedan >10 errores irreductibles, se difiere a un sub-PR.

## Tests

### Unit (repos)

`tests/unit/stories/test_norm3_features_arrays.py` (nuevo, ~5 tests):

1. `test_story_features_upsert_persists_arrays_as_text`: upsert con `aoi_names=["DONOR","CONFLICT"]`, lectura devuelve mismo orden, tipo `list[str]`.
2. `test_corpus_features_upsert_persists_arrays_as_text`: idem.
3. `test_features_payload_json_audit_trail_intact`: `payload_json` post-upsert contiene los 3 arrays + campos extras (verifica audit completo).
4. `test_gin_index_supports_contains_query`: `SELECT … WHERE aoi_names @> ARRAY['DONOR']::TEXT[]` devuelve la row insertada.
5. `test_features_arrays_nullable_when_omitted`: upsert con `payload.aoi_names=None` → columna NULL.

### DB invariants

- Migration round-trip (`upgrade head` + `downgrade -2` + `upgrade head`) sin errores.
- `\d story_features` y `\d corpus_features` muestran cols `TEXT[]` + índices GIN.
- Mypy strict full → 0 errors al cerrar.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| **R1** — Surgen rows productivas con `characters` como dict que el grep inicial no detectó. | La query `jsonb_typeof()` ya escaneó el universo (27/27 string en `story_features`, 0 en `corpus_features`). Si aparece un dict, la migration falla (PG no convierte `JSONB → TEXT[]` cuando hay objetos); en ese caso se aborta antes del DROP, se rollback, y se revisa el productor. |
| **R2** — mypy strict en `src/domains/stories` revela 50+ errores en `generation_service` (`dict` dinámicos del LLM response). | Time-box 2h. Si excede, splittear a sub-PR. Documentado en plan. |
| **R3** — Algún reader externo (admin, tools/cli) asume el JSONB shape. | Grep exhaustivo: solo `repos` escriben las cols (verificado). Si admin lee, el ORM ya devuelve `list[str]` igual. |
| **R4** — GIN index sobre arrays vacíos genera bloat. | No-op: GIN no indexa arrays NULL/empty. Per skill `postgresql-table-design`. |

## Verificación end-to-end

```bash
# 1. Round-trip
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -2
docker compose exec web alembic upgrade head

# 2. Tests
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web pytest tests/unit/ -q

# 3. Type + lint
docker compose exec web mypy --config-file mypy.ini \
  src/core src/domains/auth src/domains/evaluation src/domains/stories src/llm
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  --entrypoint "" web ruff check .

# 4. Smoke manual
docker compose up --build
# Generar cuento /requerimiento → SELECT aoi_names, themes, characters FROM story_features ORDER BY created_at DESC LIMIT 1;
# Probar query GIN: SELECT * FROM story_features WHERE aoi_names @> ARRAY['DONOR']::TEXT[];
```

## Orden de implementación

1. **Migrations 0039 + 0040** + round-trip.
2. **Modelos** actualizados (`StoryFeatures`, `CorpusFeatures`).
3. **Repos**: renombrar 3 keys del dict `fields` en cada repo.
4. **Tests** unitarios (5 nuevos).
5. **mypy strict stories** (time-boxed 2h; si excede, splittea).
6. **Docs**: `database.md` (JSONB cae a ~4 cols audit) + cerrar **CO-2** en `carry-over.md`.
7. **Smoke manual** end-to-end.
8. **PR** contra `refactor/db-normalization`.

## Criterios de paso a fase TASKS

- [x] Spec aprobado.
- [x] Plan cubre 2 migrations + 2 modelos + 2 repos + tests + mypy + docs.
- [x] Riesgos identificados con mitigación concreta (especialmente R2 sobre time-box mypy).
- [ ] **OK del usuario para pasar a fase TASKS.**

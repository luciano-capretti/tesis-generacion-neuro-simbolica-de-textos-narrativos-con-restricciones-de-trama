# Spec: PR-NORM3 — Features arrays a `TEXT[]` (TIER 3) + mypy strict stories

## Objetivo

Normalizar **6 columnas JSONB** de tipo `list[str]` en `story_features` y `corpus_features` a **`TEXT[]` nativo de PG** (con índice GIN). Las 3 columnas (`aoi_names_json`, `themes_json`, `characters_json`) son arrays de strings producidos por el LLM en `feature_extraction.py` — el JSONB es overhead innecesario, y `TEXT[]` permite queries naturales con `@>`, `&&`, `array_length()` y unnest.

**Hallazgo de auditoría que cambia el plan original**: el plan en `vivid-swimming-otter.md` asumía que `characters` era una lista de dicts estructurados (con `name`, `description`, `role`, `attrs`) y proponía una tabla nueva `feature_characters` 1:N. La auditoría real del schema y de la data (`27/27` rows en `story_features`, `0` en `corpus_features` populada hoy) confirma que **`characters` es `list[str]`** — strings descriptivos producidos directamente por el LLM como `"protagonista: Aurelia, cuidadora de semillas..."`. No hay shape interno que justifique una tabla 1:N.

Resultado: **2 migrations simples** (una por tabla), 6 conversiones `JSONB → TEXT[]`, 6 índices GIN. Sin tabla nueva. Cierra el TIER 3 del refactor.

**Type safety**: este PR activa **`mypy --strict` en `src/domains/stories/*`** — cierre completo de CO-2 (era el módulo más grande/complejo restante).

## Universo de campos a preservar (auditoría del código y data)

| Origen | Shape real | Destino | Notas |
|---|---|---|---|
| `story_features.aoi_names_json` | `list[str]` (`["DONOR","CONFLICT",...]`) | `aoi_names TEXT[] NULL` | GIN index sobre `aoi_names` |
| `story_features.themes_json` | `list[str]` (`["relación entre arte y naturaleza", ...]`) | `themes TEXT[] NULL` | GIN index |
| `story_features.characters_json` | `list[str]` (`["protagonista: Aurelia...", ...]`) | `characters TEXT[] NULL` | GIN index. **No es lista de dicts** — verificado por audit. |
| `corpus_features.aoi_names_json` | igual | `aoi_names TEXT[] NULL` | GIN index |
| `corpus_features.themes_json` | igual | `themes TEXT[] NULL` | GIN index |
| `corpus_features.characters_json` | igual | `characters TEXT[] NULL` | GIN index |

**Cobertura**: 100%. El productor (`extract_features_for_story`) ya devuelve strings; los repos persisten los strings; los readers (admin / scripts de análisis) los consumen como strings.

**`payload_json` queda intacto** en ambas tablas como audit trail completo (snapshot del JSON original del LLM, con todos los keys extras por `extra="allow"` en Pydantic).

## Supuestos

1. **Data hoy descartable** (mismo criterio que NORM1/2): migrations schema-only, sin backfill. El usuario re-genera si quiere.
2. **`characters` permanece `list[str]`** — confirmado por auditoría (27/27 rows en prod, 0 dicts). Si en el futuro el LLM cambia a estructurado, se hace un nuevo PR con tabla 1:N en su momento.
3. **`payload_json` es la fuente de verdad de los campos extra** — todo lo que no son las 3 arrays sigue ahí (model_dump con extra="allow" produce el dict completo).
4. **GIN sobre `TEXT[]` es la herramienta correcta** per skill `postgresql-table-design` (acelera `@>`, `&&` queries — usado por admin metrics + scripts de análisis).
5. **mypy strict en `src/domains/stories/*`** es factible en ~3h. El módulo tiene SQLAlchemy + algunos dicts dinámicos en `generation_service`. Si excede 4h, se splittea (sub-PR de mypy aparte).
6. Tiempo estimado: ~4h (migrations 0.5h, models + signatures repo 1h, GIN indexes 0.5h, tests 0.5h, mypy stories 1.5h, docs 0.5h).

## Stack

- PostgreSQL 16 + SQLAlchemy 2.x + Alembic.
- Pydantic 2.x (sin cambios — `FeaturesPayload` ya tipa los arrays como `list[Any]` / `list[str]`).
- pytest + pytest-asyncio + DB ephemeral.
- mypy strict expansion a `src/domains/stories/*`.
- ruff lint/format.

## Comandos

```bash
# Migration round-trip
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -2
docker compose exec web alembic upgrade head

# Tests
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web pytest tests/unit/ -q

# Type + lint
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation src/domains/stories src/llm
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  --entrypoint "" web ruff check .

# Smoke
docker compose up --build
# 1. Generar cuento con /requerimiento -> ver story_features.aoi_names/themes/characters como TEXT[]
# 2. Query SQL: SELECT * FROM story_features WHERE 'DONOR' = ANY(aoi_names);  (debe usar GIN)
# 3. Admin metrics (si filtran por aoi/themes) sigue funcionando
```

## Estructura del proyecto

Archivos nuevos:
```
alembic/versions/
  20260519_0039_story_features_arrays_to_text.py
  20260519_0040_corpus_features_arrays_to_text.py
docs/specs/2026-05-17-db-normalization-pr3-features-arrays/
  spec.md, plan.md, tasks.md
tests/unit/stories/
  test_norm3_features_arrays.py   # 4-6 tests
```

Archivos modificados:
- `src/core/db/models/story_models.py` — `StoryFeatures` + `CorpusFeatures`: cambiar 3 cols cada una de `JSONB → ARRAY(Text)`.
- `src/domains/stories/repositories/story_features_repository.py` — fields dict pasa `payload.characters` directo (ya es `list[str]`).
- `src/domains/stories/repositories/corpus_features_repository.py` — idem.
- `mypy.ini` — agregar `[mypy-src.domains.stories.*]` con `strict = True`.
- `docs/architecture/database.md` — JSONB cae de ~10 a ~4 cols (solo audit trails: `payload_json`, `request_json`, `llm_response_json`, etc.).
- `docs/process/carry-over.md` — cerrar CO-2 completamente.

## Estilo de código

Identifiers en inglés, comentarios en español. Mapped[T] + mapped_column(). Comentarios solo cuando el WHY no es obvio.

```python
class StoryFeatures(Base):
    # ...
    # PR-NORM3 (migration 0039): `aoi_names_json`/`themes_json`/`characters_json`
    # pasan a TEXT[] nativo (eran list[str] en JSONB). Cosechan queryability
    # con GIN: `WHERE 'DONOR' = ANY(aoi_names)`, `aoi_names @> ARRAY['DONOR']`.
    aoi_names: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    themes: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    characters: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
```

## Estrategia de testing

- Tests unit del repo: round-trip insert/select preserva los 3 arrays como `list[str]` ordenado.
- Test que verifica que `payload_json` audit trail sigue intacto (incluye los arrays + campos extra).
- Test SQL nativo: filtro `WHERE aoi_names @> ARRAY['DONOR']::TEXT[]` devuelve la row insertada.
- DB ephemeral por test (patrón consolidado).
- Mypy strict `src/domains/stories` debe quedar 0 errors al cerrar.

## Límites

**Siempre**:
- Audit del shape real antes de cambiar la columna (ya hecho — `jsonb_typeof` confirmó `list[str]`).
- Preservar `payload_json` como audit trail completo (snapshot inmutable del JSON del LLM).
- Reutilizar el patrón de `ARRAY(Text)` que ya usa `story_revisions.updated_fields` (PR-NORM2).
- `mypy --strict` 0 errors en `src/domains/stories/*` antes de cerrar.
- Ruff clean + tests verde antes de commit.
- GIN index en cada `TEXT[]` para queries `@>` / `&&`.

**Preguntar primero**:
- Si surge una fila con `characters` como dict (validar query antes de la migration).
- Si mypy strict en `src/domains/stories` se vuelve un PR de >5h por sí solo (splittear).

**Nunca**:
- Modelar `characters` como tabla 1:N "por si las dudas" — over-engineering confirmado por auditoría.
- DROP `payload_json` — es audit trail, no candidato a normalización.
- Saltar el ciclo SDD sin OK explícito en cada gate.

## Criterios de éxito

- [ ] 2 migrations 0039 + 0040 corren `upgrade head` + `downgrade -2` + `upgrade head` limpio.
- [ ] 6 columnas JSONB (3 × 2 tablas) ahora son `TEXT[]` (verificable con `\d`).
- [ ] 6 índices GIN aparecen en las tablas (verificable con `\di`).
- [ ] Tests 250+ verde (251 actuales + ~4 nuevos).
- [ ] `mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation src/domains/stories src/llm` → 0 errors.
- [ ] Ruff check clean.
- [ ] Smoke: generar cuento con `/requerimiento` → `story_features.aoi_names/themes/characters` pobladas como `TEXT[]`, queryables con `@>`.
- [ ] `docs/architecture/database.md` actualizada.
- [ ] `docs/process/carry-over.md` cierra CO-2.

## Preguntas abiertas

- Ninguna. Auditoría confirmó shape real (`list[str]`); el plan original sobre-ingenierizado se descarta a favor de la solución simple (`TEXT[]` nativo).

# Plan: PR-NORM2 — Extracciones escalares (anchors, styles, paths, aux, overrides, change_summary)

## Contexto

PR-NORM1 cerró las **rúbricas humanas** a tablas tipadas (`pair_dimension_scores`, `human_evaluation_dimension_scores`). PR-NORM2 ataca el **TIER 2** del refactor: 7 columnas JSONB con shape fijo que el código escribe/lee con keys cerrados → columnas escalares (`INT`, `TEXT`, `TEXT[]`) o splits parciales cuando un sub-campo sigue siendo variable (`marks`, `characters_override`).

**Outcome**: schema con −7 JSONB de shape cerrado, +12 columnas escalares tipadas, 1 DROP limpio (`style_json` sin writer), CO-9 cerrado, mypy strict expandido a `src/llm/*`.

## Decisiones clave

1. **No backfill**. Migrations schema-only; la data hoy es descartable (criterio confirmado, igual que PR-NORM1).
2. **Reconstrucción del shape HTTP en el router/service**: el contrato con el FE se mantiene exacto. Los handlers leen columnas escalares y re-empaquetan el dict que el FE espera.
3. **`marks` y `characters_override` quedan JSONB**: cada item es un dict, pero el array tiene N variable y el shape de items puede evolucionar (per skill `postgresql-table-design`). Se splittean del aux/overrides para no arrastrar el "notes / plot_override" escalar dentro de un JSONB innecesariamente.
4. **`style_json` se DROPea sin reemplazo**: auditoría confirma 0 writers activos. Si en el futuro hace falta, se agrega de cero con el shape verdadero.
5. **`updated_fields` → `TEXT[]` nativo de PG**, no tabla 1:N (cardinalidad chica + queries son `@>` / `&&`, no joins).
6. **Numeración Alembic continua**: 0030..0037 (PR-NORM1 cerró en 0029).
7. **mypy strict expansion**: `src/llm/*` (3 archivos, sin SQLAlchemy → target fácil). Avance de CO-2.

## Migrations (orden de ejecución)

Cada migration es **schema-only, sin DML**. Round-trip `upgrade head` + `downgrade -8` + `upgrade head` debe correr limpio.

| # | Archivo | Acción | Tabla |
|---|---|---|---|
| 0030 | `20260518_0030_extract_annotation_anchor.py` | ADD `anchor_start INT NOT NULL`, `anchor_end INT NOT NULL`; DROP `anchor_json` | `story_annotations` |
| 0031 | `20260518_0031_drop_annotation_style.py` | DROP `style_json` (sin writer) | `story_annotations` |
| 0032 | `20260518_0032_extract_suggestion_anchor.py` | ADD `anchor_start INT NOT NULL`, `anchor_end INT NOT NULL`; DROP `target_anchor_json` | `llm_text_suggestions` |
| 0033 | `20260518_0033_extract_artifact_paths.py` | ADD 4 cols `artifact_*_path TEXT NULL`; DROP `artifact_paths_json` | `story_generations` |
| 0034 | `20260518_0034_split_body_aux.py` | ADD `body_notes TEXT NULL`, `body_marks_json JSONB NULL`; DROP `body_aux_json` | `story_documents` |
| 0035 | `20260518_0035_split_snapshot_aux.py` | ADD `snapshot_notes TEXT NULL`, `snapshot_marks_json JSONB NULL`; DROP `snapshot_aux_json` | `story_revisions` |
| 0036 | `20260518_0036_split_payload_overrides.py` | ADD `plot_override TEXT NULL`, `characters_override_json JSONB NULL`; DROP `payload_overrides` | `story_pairs` |
| 0037 | `20260518_0037_change_summary_to_text_array.py` | ADD `updated_fields TEXT[] NULL`; DROP `change_summary_json` | `story_revisions` |

**Justificación de orden**: agrupado por tabla (annotations primero — 2 migrations consecutivas), luego suggestions, luego generations (cierra CO-9), luego documents/revisions/pairs. No hay dependencias cross-tabla.

**Índices nuevos**: ninguno en esta PR. Las queries actuales son `WHERE id = ?` / `WHERE document_id = ?`; no hay filtros por `anchor_start/end` que justifiquen un índice todavía. Si surge necesidad en NORM4, se agrega.

## Modelos (SQLAlchemy)

### `src/core/db/models/story_models.py`

**`StoryAnnotation`**:
- DROP: `anchor_json: Mapped[dict]`, `style_json: Mapped[dict]`.
- ADD: `anchor_start: Mapped[int] = mapped_column(Integer, nullable=False)`, `anchor_end: Mapped[int] = mapped_column(Integer, nullable=False)`.
- Comentario WHY-only: "`style_json` eliminado en 0031 (columna reservada sin uso real)".

**`LlmTextSuggestion`**:
- DROP: `target_anchor_json`.
- ADD: `anchor_start`, `anchor_end` (mismo patrón).

**`StoryGeneration`**:
- DROP: `artifact_paths_json: Mapped[dict]`.
- ADD: 4 columnas `Mapped[str | None]` → `artifact_story_txt_path`, `artifact_features_json_path`, `artifact_meta_json_path`, `artifact_evaluation_json_path`. Todas `TEXT NULL`.

**`StoryDocument`**:
- DROP: `body_aux_json`.
- ADD: `body_notes: Mapped[str | None]`, `body_marks_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB, nullable=True)`.

**`StoryRevision`**:
- DROP: `snapshot_aux_json`, `change_summary_json`.
- ADD: `snapshot_notes: Mapped[str | None]`, `snapshot_marks_json: Mapped[list[dict[str, Any]] | None]`, `updated_fields: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)`.

### `src/core/db/models/pairing_models.py`

**`StoryPair`**:
- DROP: `payload_overrides: Mapped[dict]`.
- ADD: `plot_override: Mapped[str | None]`, `characters_override_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB, nullable=True)`.

## Repositorios y services

### Reconstrucción del shape HTTP

El **principio rector**: el handler/service lee las columnas escalares y re-empaqueta el dict que el FE espera. Cero cambios en el contrato HTTP.

Sites a tocar (por columna):

| Origen | Writer principal | Reader / serializer al FE |
|---|---|---|
| `anchor_json` (annotations) | `story_repository.add_annotation()` o equivalente | router de anotaciones (`/api/my/documents/{id}/annotations`) |
| `target_anchor_json` (suggestions) | POST `/api/my/generations/{id}/refine` en `story.py` | mismo router al devolver la suggestion |
| `artifact_paths_json` | `story_disk.persist_artifacts()` → `repo.add_generation(artifact_paths={...})` | admin pair detail + my generations |
| `body_aux_json` | router de documents (PATCH) + service de save | router de documents (GET) |
| `snapshot_aux_json` + `change_summary_json` | `story_repository.create_revision()` | router de revisions |
| `payload_overrides` | POST `/api/public/pairs` en `pairs.py` | sólo dev/debug; no consumer FE crítico |

### Signatures a cambiar

- `StoryRepository.add_generation(...)`:
  - **Antes**: `artifact_paths: dict | None = None`.
  - **Después**: 4 args sueltos `story_txt_path: str | None = None, features_json_path: str | None = None, meta_json_path: str | None = None, evaluation_json_path: str | None = None`.
  - Callers: `story_disk.py` (único call site relevante).
- `StoryRepository.create_revision(...)`:
  - Recibe `notes: str | None`, `marks: list[dict] | None`, `updated_fields: list[str] | None` en vez de los 2 dicts.
- Routers de annotations / suggestions: aceptan/devuelven `AnchorModel` Pydantic con `start: int, end: int`, descomponen al repo.

### Schemas Pydantic

`src/api/global_schemas.py` o el router local correspondiente:
```python
class AnchorRange(BaseModel):
    start: int = Field(ge=0)
    end: int = Field(ge=0)

    @model_validator(mode="after")
    def _end_ge_start(self) -> "AnchorRange":
        if self.end < self.start:
            raise ValueError("end debe ser >= start")
        return self
```

## mypy strict expansion

Archivos en `src/llm/*` (3 archivos, sin SQLAlchemy):
- `factory.py`
- `clients/openai_client.py`
- `clients/gemini_client.py`

Pasos:
1. Agregar `[mypy-src.llm.*]` con `strict = True` en `mypy.ini`.
2. Anotar return types faltantes; resolver `Any` implícito.
3. Verificar `mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation src/llm` → 0 errors.

## Tests

### Unit (repos)

- `tests/unit/stories/test_annotation_repository.py` (nuevo o extender existente): round-trip con `anchor_start/end` tipados.
- `tests/unit/stories/test_story_repository.py`: `add_generation` con 4 paths sueltos popula las 4 cols; `create_revision` con `notes/marks/updated_fields` popula los splits.
- `tests/unit/stories/test_document_repository.py`: split `body_notes` + `body_marks_json`.
- `tests/unit/pairing/test_pair_repository.py` (si existe; sino extender el de pairs): `plot_override` + `characters_override_json`.

### HTTP boundary (1-2 endpoints clave)

- POST `/api/my/documents/{id}/annotations`: anchor tipado en request → 200, GET devuelve mismo shape.
- POST `/api/my/generations/{id}/refine`: suggestion con `target_anchor` tipado → 200.
- GET `/api/my/documents/{id}`: reconstruye `body_aux_json` desde `body_notes` + `body_marks_json` (contrato FE intacto).

### DB invariants

- Migration round-trip (`upgrade head` + `downgrade -8` + `upgrade head`) sin error.
- Mypy strict `src/llm` → 0 errors al cerrar.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| **R1** — Auditoría miss algún writer de `style_json` en algún path muerto del story_engine. | Pre-DROP: `grep -r "style_json"` exhaustivo + verificar 0 hits productivos antes de mergear 0031. |
| **R2** — El FE consume `body_aux_json.notes` directo y nuestro reconstructor cambia el orden de keys. | Reconstructor devuelve dict con keys en orden `{marks, notes}` (mismo orden que el JSONB original); test boundary verifica shape. |
| **R3** — `characters_override` tiene shape inestable; el split deja JSONB sin validación. | Schema Pydantic en boundary (`PublicCharacterIn`) valida estructura antes de persistir; el JSONB en DB es snapshot validado. |
| **R4** — Migration 0033 cambia signature de `add_generation`; 2+ callers rotos. | Grep + audit antes; sólo `story_disk.py` lo llama. Tests cubren. |
| **R5** — mypy strict en `src/llm` revela errores ocultos en clientes. | Si excede 1h, se difiere a sub-task en NORM4 y se documenta. |

## Verificación end-to-end

```bash
# 1. Round-trip
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -8
docker compose exec web alembic upgrade head

# 2. Tests
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web pytest tests/unit/ -q

# 3. Type + lint
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation src/llm
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  --entrypoint "" web ruff check .

# 4. Smoke manual (5 flows del spec)
docker compose up --build
```

## Orden de implementación (sub-fases dentro de IMPLEMENT)

1. **Migrations 0030..0037** + audit de writers de `style_json` antes de mergear 0031.
2. **Modelos** actualizados (ambos archivos).
3. **Repos + services** con signatures nuevas; reconstructores en routers.
4. **Schemas Pydantic** (`AnchorRange`).
5. **Tests** unitarios + HTTP boundary.
6. **mypy strict** `src/llm/*` → 0 errors.
7. **Docs**: actualizar `docs/architecture/database.md` (tabla JSONB legítimos baja de ~17 a ~10) + cerrar CO-9 en `docs/process/carry-over.md`.
8. **Smoke manual** end-to-end.
9. **Squash-merge** a `refactor/db-normalization` (mismo patrón que NORM1).

## Criterios de paso a fase TASKS

- [x] Spec aprobado por el usuario.
- [x] Plan cubre las 8 migrations + sites de código + estrategia de tests.
- [x] Riesgos identificados con mitigación concreta.
- [ ] **OK del usuario para pasar a fase TASKS.**

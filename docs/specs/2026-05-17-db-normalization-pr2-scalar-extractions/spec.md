# Spec: PR-NORM2 — Extracciones a columnas escalares (anchors, styles, paths, aux notes)

## Objetivo

Extraer **7 columnas JSONB de shape fijo** a **columnas escalares tipadas** (o `TEXT[]` cuando el campo es array de strings). El criterio: el código que escribe y lee estas columnas usa keys cerrados y conocidos, así que el JSONB es overhead innecesario.

**Columnas atacadas**:
1. `story_annotations.anchor_json` (`{start, end}`) → 2 columnas INT.
2. `story_annotations.style_json` (NULL en toda la data, columna reservada nunca usada) → **DROP** (no agregar columnas escalares; si en el futuro hace falta, se agrega de cero con el shape verdadero).
3. `llm_text_suggestions.target_anchor_json` (`{start, end}`) → 2 columnas INT.
4. `story_generations.artifact_paths_json` (4 keys: `story_txt`, `features_json`, `meta_json`, `evaluation_json`) → 4 columnas TEXT (cierra **CO-9**).
5. `story_documents.body_aux_json` (`{marks: [...], notes: str}`) → split en `body_notes TEXT` + `body_marks_json JSONB` (marks queda JSONB por variabilidad).
6. `story_revisions.snapshot_aux_json` (mismo shape) → split análogo (`snapshot_notes TEXT` + `snapshot_marks_json JSONB`).
7. `story_pairs.payload_overrides` (`{plot_override: str, characters_override: list}`) → `plot_override TEXT NULL` + `characters_override_json JSONB NULL` (characters queda JSONB porque cada character es un dict con shape de Pydantic `PublicCharacterIn`).
8. `story_revisions.change_summary_json` (`{updated_fields: list[str]}`) → `updated_fields TEXT[] NULL`.

**Garantía no-field-loss**: tabla completa "key origen → destino" en sección abajo, basada en auditoría real del código (modelos, repos, schemas, routers).

**Type safety**: este PR activa **`mypy --strict` en `src/llm/*`** (3 archivos, sin SQLAlchemy, target fácil — avance de CO-2).

## Universo de campos a preservar (auditoría del código)

| Origen | Keys actuales | Destino | Notas |
|---|---|---|---|
| `story_annotations.anchor_json` | `start` (int), `end` (int) | `anchor_start INT NOT NULL`, `anchor_end INT NOT NULL` | Plan original mencionaba `context` pero el código no lo escribe. Solo start/end. |
| `story_annotations.style_json` | (ninguno — columna reservada sin writer activo) | **DROP** | Si en el futuro se usa, se re-agrega con el shape real (no especular). |
| `llm_text_suggestions.target_anchor_json` | `start` (int), `end` (int) | `anchor_start INT NOT NULL`, `anchor_end INT NOT NULL` | Escrito en POST `/api/my/generations/{id}/refine`. |
| `story_generations.artifact_paths_json` | `story_txt`, `features_json`, `meta_json`, `evaluation_json` (todos TEXT, opcionales) | `artifact_story_txt_path TEXT`, `artifact_features_json_path TEXT`, `artifact_meta_json_path TEXT`, `artifact_evaluation_json_path TEXT` | Cierra CO-9. Plan original asumía 2 paths; auditoría revela 4. |
| `story_documents.body_aux_json` | `marks` (array de `{start, end, note}`), `notes` (str) | `body_notes TEXT NULL` + `body_marks_json JSONB NULL` | Marks queda JSONB: shape de items puede crecer (editor agrega keys); array de N variable. |
| `story_revisions.snapshot_aux_json` | mismo shape | `snapshot_notes TEXT NULL` + `snapshot_marks_json JSONB NULL` | Patrón idéntico al de documents. |
| `story_pairs.payload_overrides` | `plot_override` (str), `characters_override` (list[dict]) | `plot_override TEXT NULL` + `characters_override_json JSONB NULL` | Characters override = list de `PublicCharacterIn` (dict con shape de Pydantic). |
| `story_revisions.change_summary_json` | `updated_fields` (array de strings) | `updated_fields TEXT[] NULL` | TEXT[] nativo de PG (queryable con `@>`, `&&`). |

**Cobertura**: 100% de los keys identificados tienen destino. `style_json` se DROPea explícitamente porque no hay producer ni consumer activo.

## Supuestos

1. **Data hoy descartable** (igual que PR-NORM1): migrations schema-only, sin backfill. El usuario re-genera contenido fresh post-rebuild.
2. **Contrato HTTP intacto**: los routers reconstruyen los dicts originales al serializar al FE (los handlers leen las cols escalares y las re-empaquetan).
3. **No-field-loss estructural**: si el código actual escribe key X, hay columna destino. Auditoría completa en la tabla anterior.
4. **`marks` justificadamente JSONB**: cada mark es un dict pero el array tiene N variable + items del editor pueden evolucionar (agregar `color`, `type`, etc.). Per skill `postgresql-table-design`: JSONB es correcto para "shape variable o evolutivo".
5. **`characters_override` también JSONB**: cada character es un dict tipado por Pydantic `PublicCharacterIn` (`name`, `description`, `attrs`), pero el array tiene N variable + admite nested attrs. JSONB es correcto.
6. Tiempo estimado: ~6h (migrations 1.5h, models + repos 1.5h, schemas + boundary 1.5h, tests + mypy llm 1h, docs 0.5h).

## Stack

- PostgreSQL 16 + SQLAlchemy 2.x + Alembic.
- Pydantic 2.x boundary HTTP.
- pytest + pytest-asyncio + DB ephemeral.
- mypy strict expansion a `src/llm/*`.
- ruff lint/format.

## Comandos

```bash
# Migration round-trip
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -6
docker compose exec web alembic upgrade head

# Tests
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web pytest tests/unit/ -q

# Type + lint
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation src/llm
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  --entrypoint "" web ruff check .

# Smoke
docker compose up --build
# 1. Crear anotación en un cuento → ver story_annotations.anchor_start/anchor_end pobladas
# 2. Crear sugerencia LLM (refine) → ver llm_text_suggestions.anchor_start/anchor_end
# 3. Generar cuento /requerimiento → ver 4 cols artifact_*_path pobladas
# 4. Editar documento con marks + notes → body_notes TEXT + body_marks_json JSONB
# 5. Crear par evaluator-public con plot_override → plot_override TEXT poblado
```

## Estructura del proyecto

Archivos nuevos:
```
alembic/versions/
  20260518_0030_extract_annotation_anchor.py
  20260518_0031_drop_annotation_style.py
  20260518_0032_extract_suggestion_anchor.py
  20260518_0033_extract_artifact_paths.py            # CO-9
  20260518_0034_split_body_aux_into_notes_marks.py
  20260518_0035_split_snapshot_aux_into_notes_marks.py
  20260518_0036_split_payload_overrides.py
  20260518_0037_change_summary_to_text_array.py
docs/specs/2026-05-17-db-normalization-pr2-scalar-extractions/
  spec.md, plan.md, tasks.md
```

Archivos modificados (resumen):
- `src/core/db/models/story_models.py` — anchors, styles, aux, artifact_paths, change_summary, suggestion anchor.
- `src/core/db/models/pairing_models.py` — payload_overrides split.
- `src/api/routers/story.py`, `documents.py` — reconstruir shapes para el FE.
- `src/domains/stories/repositories/story_repository.py` — `add_generation()` recibe 4 paths sueltos.
- `mypy.ini` — agregar `[mypy-src.llm.*]` strict.
- `docs/architecture/database.md` — actualizar tabla de JSONB legítimos (baja de 17 a ~10).
- `docs/process/carry-over.md` — cerrar CO-9.

## Estilo de código

Identifiers en inglés, comentarios/docstrings en español. Mapped[T] + mapped_column(). Comentarios solo cuando el WHY no es obvio.

```python
class StoryAnnotation(Base):
    # ...
    anchor_start: Mapped[int] = mapped_column(Integer, nullable=False)
    anchor_end: Mapped[int] = mapped_column(Integer, nullable=False)
    # style_json eliminado (migration 0031): columna reservada sin uso real.
```

## Estrategia de testing

- Tests del repo: cobertura de los 8 cambios (round-trip insert/select preserva el contrato del FE).
- Tests del boundary HTTP: 1-2 endpoints clave (POST anotación + POST refine + GET document) confirman que el shape recibido/devuelto al FE no cambió.
- DB ephemeral por test (patrón consolidado).
- Mypy strict `src/llm` debe quedar en 0 errors al cerrar.

## Límites

**Siempre**:
- Audit del código antes de cada DROP (ya hecho en spec — tabla "key → destino").
- Reconstruir shapes en router/handler para preservar contrato HTTP exacto.
- Reutilizar `JudgeDimension` enum y patrón de `judge_dimension_scores` cuando aplique.
- `mypy --strict` 0 errors en `src/llm/*` antes de cerrar.
- Ruff clean + tests verde antes de commit.

**Preguntar primero**:
- Si la auditoría revela un key adicional en producción que no estaba en el código (no debería; data es descartable y el código define el shape).
- Si el FE tiene un consumer que no cubrimos al reconstruir el shape.

**Nunca**:
- DROP de columna sin destino claro para sus keys.
- Romper el contrato HTTP sin coordinar cambio en FE.
- Saltar el ciclo SDD sin OK explícito en cada gate.

## Criterios de éxito

- [ ] 8 migrations 0030..0037 corren `upgrade head` + `downgrade -8` + `upgrade head` limpio.
- [ ] Las 7 columnas JSONB atacadas dejan de existir en sus tablas (verificable con `\d`).
- [ ] Las nuevas columnas escalares aparecen con los tipos correctos (`INT`, `TEXT`, `TEXT[]`).
- [ ] Tests 250+ verde (244 actuales + ~6 nuevos para los cambios).
- [ ] `mypy --config-file mypy.ini src/core src/domains/auth src/domains/evaluation src/llm` → 0 errors.
- [ ] Ruff check clean.
- [ ] Smoke manual: los 5 flows de la sección Comandos populan las cols escalares correctamente y el FE muestra todo igual.
- [ ] `docs/architecture/database.md` actualizada.
- [ ] `docs/process/carry-over.md` cierra CO-9.

## Preguntas abiertas

- Ninguna. Auditoría completa de keys + decisiones tomadas en spec.

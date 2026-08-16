## TL;DR

Refactor integral del schema PostgreSQL en 2 buckets (CO-7 → DB1..DB4, NORM → NORM1..4): **26 migrations nuevas** (0015..0040), schema pasa de **16 → 19 tablas**, **0 → 6 PG ENUMs** nativos, **0 → 12 CHECK constraints**, **2 → 5 módulos** en `mypy --strict`. Rúbricas humanas + del juez salen de JSONB a tablas relacionales con `SMALLINT CHECK 1..10`; anchors / artifact_paths / arrays de features salen de JSONB a columnas escalares + `TEXT[]` + GIN. Lo que queda JSONB son sólo snapshots/audit trails de shape variable (LLM responses, editor body, payloads heterogéneos).

PR de **docs + body** — los cambios de código y migrations ya están mergeados en `refactor/db-restructure`. Este PR sólo reescribe `docs/architecture/database.md` como referencia útil para devs nuevos.

## Diagrama ER (post-refactor)

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users ||--o{ story_generations : "creates"
    users ||--o{ story_documents : "owns"
    users ||--o{ human_evaluation_records : "submits"
    users ||--o{ story_jobs : "owns"
    users ||--o{ user_activity_events : "produces"
    users ||--o{ api_request_audit : "triggers"

    story_generations ||--o| story_documents : "is_source_for"
    story_generations ||--|| judge_evaluations : "evaluated_by_judge"
    story_generations ||--|| story_features : "has_features"
    story_generations ||--o{ story_jobs : "result_of"
    story_generations }o--|| story_pairs : "story_a_or_b"

    story_documents ||--o{ story_revisions : "has_revisions"
    story_documents ||--o{ story_annotations : "has_annotations"
    story_documents ||--o{ llm_text_suggestions : "has_suggestions"

    judge_evaluations ||--o{ judge_dimension_scores : "scores_5_dims"

    story_pairs ||--o| pair_evaluations : "human_evaluated_by"
    pair_evaluations ||--o{ pair_dimension_scores : "scores_5_dims_x2_sides"
    human_evaluation_records ||--o{ human_evaluation_dimension_scores : "scores_5_dims"
```

Las **3 tablas nuevas** que cierra el refactor están abajo del todo: `judge_dimension_scores` (DB3), `pair_dimension_scores` (NORM1) y `human_evaluation_dimension_scores` (NORM1) — todas con PK compuesta + `SMALLINT CHECK 1..10` + CASCADE.

## Magnitud del refactor (cifras concretas)

| Métrica | Pre (main) | Post (`refactor/db-restructure`) |
|---|---|---|
| Migrations totales | 14 (0001..0014) | **40** (0001..0040) |
| Tablas vivas | 16 | **19** (+ `pair_dimension_scores`, `human_evaluation_dimension_scores`, `judge_dimension_scores`) |
| PG ENUMs nativos | 0 | **6** (`story_source`, `story_mode`, `pair_type`, `revision_author_kind`, `judge_dimension`, `pair_side`) |
| CHECK constraints | 0 explícitos | **12** (rangos de score × 3, kind/status × 3, anchor_range × 2, discriminadores × 2, pair invariant × 1, score range judge × 1) |
| Módulos `mypy --strict` | 2 (`core`, `auth`) | **5** (+ `evaluation`, `stories`, `admin`, `llm`) |
| Cols JSONB de shape cerrado dropeadas | — | **10** (scores_a/b, anchor_json × 2, style_json, artifact_paths_json, body_aux_json × 2, payload_overrides, change_summary_json) |
| Cols JSONB de `list[str]` → `TEXT[]+GIN` | — | **6** (`story_features` × 3, `corpus_features` × 3) |
| Tests unitarios | 244 | **264+** (5 archivos nuevos en `tests/unit/db/`) |
| Commits en la rama | — | **18** (sobre main) |

## Qué cambió (por bucket)

### CO-7 — Refactor integral del schema (PRs DB1..DB4, migrations 0015..0025)

- **DB1 (QoL)**: server_defaults en booleanos, `updated_at` en 3 tablas core, `deleted_at` en 2 tablas faltantes, indexar 8 FKs sin indexar + 2 composite/partial.
- **DB2 (ENUMs + CHECK)**: `CREATE TYPE` para 4 PG ENUMs (`story_source`, `story_mode`, `pair_type`, `revision_author_kind`); ALTER columns; CHECK constraints en TEXT (`story_jobs.status`, `llm_text_suggestions.status`, `story_annotations.kind`); CHECK invariants (`source='public' → user_id IS NULL`, par completo o vacío).
- **DB3 (JSONB normalization)**: tabla `judge_dimension_scores` (primera normalización de rúbrica), 5º PG ENUM `judge_dimension`, extracción de tokens del LLM a columnas, DROP de 4 cols legacy JSONB (`evaluation_json`, `multi_eval_payload_json`, `judge_eval_a/b`).
- **DB4**: validation boundary (Pydantic en routers), 5 tests de integración, doc inicial reescrita.

### NORM — Normalización profunda (PRs NORM1..4, migrations 0026..0040)

- **NORM1 (rúbricas humanas → tablas tipadas)**: `pair_dimension_scores` (10 filas por par) + 6º PG ENUM `pair_side`, `human_evaluation_dimension_scores` (5 filas por record), DROP `pair_evaluations.scores_a/b` JSONB, alineación de `judge_dimension_scores.score` a `SMALLINT`.
- **NORM2 (extracciones escalares)**: 7 cols JSONB de shape cerrado a escalares (anchors → start/end INT, artifact_paths → 4 TEXT, plot_override TEXT, body_notes/snapshot_notes TEXT, updated_fields TEXT[]); CHECK `anchor_start >= 0 AND anchor_end > anchor_start`. Cierra CO-9.
- **NORM3 (features arrays → TEXT[])**: 6 cols JSONB `list[str]` a `TEXT[]` + 6 GIN indexes. Auditoría de datos descartó la tabla 1:N originalmente planificada (27/27 rows eran `list[str]`, no dicts).
- **NORM4 (cierre)**: mypy strict en `src/domains/admin/*` cierra CO-2 (5 módulos strict), tests de invariants nuevos, doc final.

## Decisiones de diseño (las que importan)

1. **Discriminator pattern en `story_generations`** — `source` ENUM + CHECK invariants (`requerimiento ⇒ user_id+mode_id`, `evaluator_public ⇒ user_id IS NULL`). Razón: 1 sola FK target para `judge_evaluations` y `story_features`. Split a 2 tablas hubiera duplicado relaciones y complicado pairing cross-source.

2. **PG ENUM vs TEXT+CHECK** — PG ENUM para sets cerrados de la tesis (dimensiones del juez, tipos de par, sides, modos). TEXT+CHECK para sets discretos pero **evolutivos** (status de jobs/suggestions, kinds de annotations). Criterio: si el valor puede aparecer en SQL queries directamente y nunca se va a renombrar, ENUM; si puede agregarse un estado nuevo en el futuro, TEXT+CHECK.

3. **Normalización selectiva** — la decision matrix vive en `docs/architecture/database.md#política-de-normalización`. Resumen: shape cerrado → escalares; `list[T]` primitivo → `T[]+GIN`; tabla 1:N con cardinalidad fija → relacional; lista variable o snapshot/audit → JSONB.

4. **Audit trail JSONB sobrevive** — los `payload_json` se mantienen post-normalización (`judge_evaluations`, `human_evaluation_records`, `story_features`, `corpus_features`). Razón: garantía de no perder ningún campo del productor original, validación en boundary HTTP con Pydantic `extra="allow"`. Las columnas relacionales son **vista performante**; el JSONB es **fuente de auditoría**.

5. **mypy strict 100% como gate** — cada PR del refactor activa strict en el módulo que toca. Cierra CO-2 (`src/core`, `src/domains/{auth,evaluation,stories,admin}`, `src/llm`). Las cadenas de strict revelaron bugs reales (ver siguiente sección).

## Bugs reales cazados por el refactor

- `add_generation(user_id: UUID)` — mismatch con `Mapped[UUID | None]` del modelo. Cazado por mypy strict al activarlo en stories (NORM3).
- Variable shadowing `desc: str → desc: list[...]` en `pairs.py`. Cazado en NORM3 al subir strict.
- Shadowing `tuple.count(value)` vs `Row.count` en admin metrics. Cazado en NORM4 al subir strict en admin.
- `judge_evaluations.source` mezclaba `'app'` y `'requerimiento'`. Unificado en migration 0020 (cazado al crear el PG ENUM).
- `pair_evaluations.scores_a/b` JSONB sin invariante de dimensión: una eval podía guardar `{"creatividad": 9}` (key legacy). Cazado en auditoría previa al backfill de migration 0026.

## Tests / verificación

- **264+ tests unitarios** verde (5 archivos nuevos en `tests/unit/db/` que defienden el schema sin tocar lógica de aplicación).
- **mypy 0 errores** en `src/core`, `src/domains/*`, `src/llm` (config `mypy.ini`).
- **ruff clean** en todo el repo.
- **Alembic round-trip OK** por cada migration nueva (`upgrade head → downgrade -1 → upgrade head`).

## Carry-overs

| ID | Estado | Resumen |
|---|---|---|
| CO-2 | ✅ Cerrado (NORM4) | mypy strict en 5 módulos |
| CO-7 | ✅ Cerrado (DB4) | Refactor integral DB |
| CO-9 | ✅ Cerrado (NORM2) | `artifact_paths_json` split a 4 TEXT |
| CO-10 | 🔜 Pendiente | Tests CI round-trip migrations + partitioning de event tables cuando >10M filas |

## Smoke validado

Los 4 flujos críticos end-to-end verde durante el refactor:

- `/requerimiento` (generación autenticada, modo 3 con AoIs).
- `/evaluator-public` (generación de par + evaluación humana + persistencia de 10 filas en `pair_dimension_scores`).
- Editor (abrir documento → anotar → sugerencia LLM → aceptar → revision).
- `/evaluation/save` (eval humana persiste 5 filas en `human_evaluation_dimension_scores`).

## Próximos pasos

- **CO-10** cuando tenga prioridad (CI round-trip + BRIN partitioning para `user_activity_events` / `api_request_audit` si crecen >10M filas).
- Migración final `refactor/db-restructure → main` queda explícita y separada: **NO mergear este PR a main todavía**. Este PR es contra `refactor/db-restructure` y es sólo de documentación.

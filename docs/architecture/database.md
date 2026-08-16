# Database — referencia del schema actual

## TL;DR

- **19 tablas** vivas (más `alembic_version`) repartidas en 5 dominios: Auth (2), Stories (8), Evaluation (4), Pairing (3), Admin (2).
- **PostgreSQL 16** + SQLAlchemy 2.x declarativo + Alembic (40 migrations: 0001..0040).
- **6 PG ENUMs** nativos para sets cerrados de la tesis + **3 TEXT+CHECK** para sets evolutivos.
- **12 CHECK constraints** que cierran invariantes que el tipo no expresa (rangos de score, discriminadores, anchors).
- **Soft-delete** (`deleted_at` + índice parcial) en 10 tablas; append-only en 7.
- Post-refactor `refactor/db-restructure` (CO-7 + NORM1..4): rúbricas normalizadas, anchors escalares, arrays `TEXT[]+GIN`, mypy strict en 5 módulos.

## Cómo leer este doc

| Buscás… | Mirá la sección |
|---|---|
| Vista global de relaciones | [Diagrama ER](#diagrama-er) |
| Una tabla puntual | [Dominios y tablas](#dominios-y-tablas) (Auth / Stories / Evaluation / Pairing / Admin) |
| Valores válidos de un ENUM | [ENUMs nativos](#enums-nativos-pg) |
| Por qué falla un INSERT con CHECK | [CHECK constraints](#check-constraints--invariantes-resumen) |
| Qué tablas se borran físicamente vs lógicamente | [Política de soft-delete](#política-de-soft-delete) |
| Decidir si normalizar una columna nueva | [Política de normalización](#política-de-normalización) |
| Cómo se valida un payload JSONB | [Validación de payloads JSONB](#validación-de-payloads-jsonb) |
| Tests que defienden el schema | [Tests del schema](#tests-del-schema) |
| Historia del refactor / qué PR hizo qué | [Historia](#historia) |

**Fuente de verdad**: `src/core/db/models/*.py` + `alembic/versions/`. Este doc se actualiza cuando se mergea un cambio que toca el schema.

## Stack y filosofía

- **PostgreSQL 16** (Alpine image en docker compose).
- **SQLAlchemy 2.x** con `Mapped` + `mapped_column` declarativo.
- **Alembic** para migrations incrementales; cada PR cierra con `alembic upgrade head` + `downgrade -1` + `upgrade head` clean.
- **Discriminator pattern** en `story_generations` (`source`) con CHECK invariants — preferido sobre split en 2 tablas para mantener 1 sola FK target.
- **Normalización** sólo donde el sub-shape es estable (5 dimensiones del juez = 5 INT con CHECK). Lo verdaderamente schemaless (audit trails LLM, comparison payload, anchors de texto) queda como JSONB.
- **PG ENUMs nativos** para sets cerrados de la tesis; **TEXT + CHECK** para sets discretos pero evolutivos.

## Diagrama ER

> **Versión detallada** (con todas las columnas + tipos + constraints): [`database-er-full.md`](database-er-full.md). El diagrama de abajo es la **vista resumida** sólo de relaciones.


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
    story_generations ||--o| story_generation_prompts : "has_prompt"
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

## Dominios y tablas

### Auth — `users`, `sessions`

#### `users` (introducida en migration 0001)
Usuario del sistema (auth flow). Único admin: `lucho.capretti+tesis@gmail.com`.

- PK: `id UUID`
- UNIQUE: `email`
- `is_active BOOLEAN NOT NULL DEFAULT true` (server_default desde migration 0015).
- `is_admin BOOLEAN NOT NULL DEFAULT false`.
- Soft-delete: `deleted_at TIMESTAMPTZ NULL` + índice parcial `WHERE deleted_at IS NOT NULL`.

#### `sessions` (migration 0001)
Token de sesión HTTP-only cookie.

- PK: `id UUID`
- FK: `user_id → users.id ON DELETE CASCADE`
- UNIQUE: `token_hash`
- `expires_at TIMESTAMPTZ NOT NULL`

---

### Stories — generación, persistencia, edición, jobs

#### `story_generations` (0001, refactorizada en 0019/0020/0022/0024/0025)
**Tabla central**: 1 fila por cada cuento generado, sea por flow autenticado o por evaluator-público. Usa `source` como discriminator.

- PK: `id UUID`
- FK: `user_id → users.id ON DELETE CASCADE` (nullable — NULL si `source='evaluator_public'`).
- UNIQUE: `run_id` (string slug timestamp + título).
- `source story_source NOT NULL` (PG ENUM, migration 0020).
- `mode_id story_mode NULL` (PG ENUM, migration 0020).
- `generation_model VARCHAR(120) NULL`, `prompt_tokens / completion_tokens / total_tokens INT NULL`, `finish_reason VARCHAR(32) NULL` (extraídos del LLM, migration 0024).
- `story_text TEXT NULL`, `plot_schema_json JSONB NULL`, `comparison_payload JSONB NULL` (multi-strategy interleaving result, modos 3/4), `llm_response_json JSONB NOT NULL` (audit trail del LLM, renombrado en 0024).
- `request_json JSONB NOT NULL` (snapshot del request del cliente).
- `is_favorite BOOLEAN NOT NULL DEFAULT false` (server_default desde 0015).
- `created_at`, `updated_at TIMESTAMPTZ NOT NULL` (migration 0016).
- Soft-delete: `deleted_at TIMESTAMPTZ NULL` + índices parciales.
- **CHECK invariants** (migration 0022):
  - `ck_story_gen_requerimiento_requires_user`: `source='requerimiento' → user_id IS NOT NULL AND mode_id IS NOT NULL`.
  - `ck_story_gen_public_no_user`: `source='evaluator_public' → user_id IS NULL`.

#### `story_generation_prompts` (0049)
Satélite 1:1 con `story_generations` (mismo patrón que `story_features`): guarda lo que la generación producía pero descartaba. Lo escriben tanto el flow público (`pairs.py`) como el de requerimiento (`generation_service.py`). Vive fuera de la tabla raíz porque son blobs pesados de auditoría/investigación que se consultan rara vez — así `story_generations.llm_response_json` queda liviano (solo finish_reason + usage).

- FK UNIQUE: `story_generation_id → story_generations.id ON DELETE CASCADE`.
- `system_prompt TEXT NULL`, `user_prompt TEXT NULL`: el prompt literal ensamblado que se mandó al LLM (bloques XML, reglas de aislamiento, AOI background y el plot schema serializado adentro). Antes solo iba a un `logger.debug`.
- `llm_raw_response_json JSONB NULL`: `model_dump()` del objeto de respuesta del SDK del proveedor (OpenAI/Gemini) — usage detallado, ids, system_fingerprint, safety ratings — que el provider descartaba al normalizar a `LLMCompletion`. Best-effort: NULL si la serialización falla o en streaming.
- `generation_method VARCHAR(32) NULL`, `interleaving_strategy VARCHAR(32) NULL`: contexto del armado, denormalizado desde `request_json` (NULL en modos sin AOIs 0/1).
- Soft-delete: `deleted_at TIMESTAMPTZ NULL`.
- Sin fila cuando la generación no pasa por el builder estándar de prompts (modo 2).

#### `story_documents` (0008)
Editor document derivado de un `story_generation` (cuando el usuario lo abre para editar).

- PK + FK `source_generation_id → story_generations.id`.
- `body_plain TEXT`, `body_editor_json JSONB`, `body_aux_json JSONB`.
- `title VARCHAR(220)`.
- Soft-delete + índice parcial.

#### `story_revisions` (0008, ENUM en 0020)
Append-only: cada vez que el usuario salva el editor.

- FK: `story_document_id → story_documents.id ON DELETE CASCADE`.
- `revision INTEGER NOT NULL` (autoincremento por document).
- `author_kind revision_author_kind NOT NULL` (PG ENUM: `user` | `llm` | `system`, migration 0020).
- `body_editor_json JSONB`, `body_plain TEXT`.
- Índice composite `(story_document_id, revision DESC)` (migration 0018).

#### `story_annotations` (0010, CHECK en 0021)
Highlights, underlines, comments sobre rangos del cuento.

- FK: `story_document_id`, `revision_id → story_revisions.id ON DELETE SET NULL`.
- `kind VARCHAR(32) CHECK (kind IN ('highlight', 'underline', 'comment'))` (migration 0021).
- `anchor_start INTEGER NOT NULL`, `anchor_end INTEGER NOT NULL` (migration 0030: ex `anchor_json {start,end}`).
- `style_json` ELIMINADA (migration 0031: columna reservada sin writer).
- `is_resolved BOOLEAN`, `resolved_at TIMESTAMPTZ NULL`.
- Soft-delete + índice parcial.

#### `llm_text_suggestions` (0011, CHECK en 0021)
Sugerencias del LLM para refinement de texto (acepta/rechaza).

- FK: `story_document_id`.
- `status VARCHAR(24) CHECK (status IN ('pending', 'accepted', 'rejected', 'superseded'))` (migration 0021).
- `anchor_start INTEGER NOT NULL`, `anchor_end INTEGER NOT NULL` (migration 0032: ex `target_anchor_json {start,end}`).
- `original_text`, `proposed_text`, `rationale TEXT`.
- `request_json`, `response_json JSONB` (de esta tabla — **distinto** del `llm_response_json` de `story_generations`).
- Soft-delete: `deleted_at TIMESTAMPTZ NULL` (migration 0017, no se usa todavía pero está listo).

#### `story_features` (0009)
Features extraídas (genre, tone, plot_summary, themes…) — 1:1 con `story_generations`. Doble escritura con `data/features/app/{run_id}.json`.

- FK UNIQUE: `story_generation_id → story_generations.id ON DELETE CASCADE`.
- `title`, `author`, `genre`, `tone`, `narrative_style`, `setting`, `plot_summary TEXT`.
- `characters TEXT[]`, `themes TEXT[]`, `aoi_names TEXT[]` (migration 0039: ex JSONB; GIN indexes).
- `payload_json JSONB NOT NULL` (audit trail completo).
- Soft-delete.

#### `corpus_features` (0009)
Idem `story_features` pero para el corpus de referencia (no FK a `story_generations`).

- UNIQUE: `story_id VARCHAR(220)` (slug del cuento del corpus).
- `characters TEXT[]`, `themes TEXT[]`, `aoi_names TEXT[]` (migration 0040: ex JSONB; GIN indexes).
- Doble escritura con `data/features/{story_id}.json`.

#### `story_jobs` (0007, CHECK en 0021)
Job de background para generación async.

- FK: `user_id`, `generation_id → story_generations.id ON DELETE SET NULL`.
- `status VARCHAR(16) CHECK (status IN ('queued', 'running', 'completed', 'failed'))` (migration 0021).
- `request_json JSONB NOT NULL`, `result_json JSONB NULL`.
- `error_status INTEGER`, `error_message TEXT`.
- Soft-delete (migration 0017).

---

### Evaluation — LaaJ + scoring humano + dimensiones normalizadas

#### `human_evaluation_records` (0006)
Evaluación humana de un cuento (rúbrica 5 dimensiones, ints 1..10).

- FK: `user_id → users.id ON DELETE CASCADE`.
- `run_id VARCHAR(220) NULL` (link al cuento por `story_generations.run_id`).
- `payload_json JSONB NOT NULL` (snapshot del form), `document_snapshot_json JSONB NULL`.
- Soft-delete.

#### `judge_evaluations` (0006, refactorizada en 0019/0020/0025)
Evaluación LaaJ (LLM-as-a-Judge), 1:1 con `story_generations`.

- PK: `id UUID`
- FK UNIQUE: `story_generation_id → story_generations.id ON DELETE CASCADE`.
- `source story_source NOT NULL DEFAULT 'requerimiento'` (PG ENUM, migration 0020 unificó 'app' → 'requerimiento').
- `judge_model VARCHAR(120)` (`gemini-3.1-pro-preview` para evaluator-público).
- `payload_json JSONB NOT NULL` (audit trail del LLM — único blob que sobrevivió tras drop de `evaluation_json` + `multi_eval_payload_json` en migration 0025).
- `created_at`, `updated_at TIMESTAMPTZ NOT NULL` (migration 0016).
- Soft-delete.

#### `judge_dimension_scores` (migration 0023) — **TABLA NUEVA**
Score por dimensión de cada `judge_evaluation`. 5 filas por evaluation. Reemplaza el blob `dimensions` que vivía dentro de `judge_evaluations.evaluation_json`.

- PK compuesta: `(judge_evaluation_id, dimension)`.
- FK: `judge_evaluation_id → judge_evaluations.id ON DELETE CASCADE`.
- `dimension judge_dimension NOT NULL` (PG ENUM con 5 valores).
- `score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 10)`.
- `explanation TEXT NULL`, `missing_for_excellence TEXT NULL`.
- **Beneficio**: queries SQL puros tipo `SELECT dimension, AVG(score) FROM judge_dimension_scores GROUP BY dimension` sin tocar JSONB.

---

### Pairing — evaluator público (pares cross-modo)

#### `story_pairs` (0010, ENUM en 0020, CHECK invariants en 0022, drop blobs en 0025)
Par de cuentos generados side-by-side para evaluación humana pública.

- PK: `id UUID`
- FKs: `story_a_id`, `story_b_id → story_generations.id ON DELETE SET NULL`.
- `pair_type pair_type NOT NULL` (PG ENUM: `0v3` | `0v4` | `3v4`, migration 0020).
- `preset_id VARCHAR(64) NOT NULL`, `a_mode VARCHAR(8)`, `b_mode VARCHAR(8)`.
- `payload_overrides JSONB NULL`, `client_fingerprint TEXT NULL`.
- `is_evaluated BOOLEAN NOT NULL DEFAULT false` (flag de submit humano).
- **CHECK invariante** (migration 0022): `(story_a_id IS NULL) = (story_b_id IS NULL)` — par completo o vacío, nunca medio fantasma.
- LaaJ ya no vive acá (drop de `judge_eval_a/b` en migration 0025); se accede vía JOIN `story_*_id → judge_evaluations → judge_dimension_scores`.

#### `pair_evaluations` (0010, scores normalizados en 0026/0028)
Evaluación humana de un `story_pair`. Un solo eval por par. Los scores viven en `pair_dimension_scores` (10 filas: 5 dimensiones × 2 lados).

- PK + FK UNIQUE: `pair_id → story_pairs.id ON DELETE CASCADE`.
- `client_fingerprint TEXT NULL`, `created_at TIMESTAMPTZ NOT NULL`.
- Las cols `scores_a/scores_b JSONB` fueron DROPPED en migration 0028 (post-backfill a `pair_dimension_scores`).

#### `pair_dimension_scores` (migration 0026) — **TABLA NUEVA NORM1**
Score por dimensión × lado de cada `pair_evaluation`. 10 filas por evaluation.

- PK compuesta: `(pair_evaluation_id, side, dimension)`.
- FK: `pair_evaluation_id → pair_evaluations.id ON DELETE CASCADE`.
- `side pair_side NOT NULL` (PG ENUM `A`/`B`, 6º ENUM, migration 0026).
- `dimension judge_dimension NOT NULL`, `score SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 10)`.

#### `human_evaluation_dimension_scores` (migration 0027) — **TABLA NUEVA NORM1**
Score por dimensión de cada `human_evaluation_record`. 5 filas por evaluation. `human_evaluation_records.payload_json` queda como audit trail (snapshot del form).

- PK compuesta: `(human_evaluation_id, dimension)`.
- FK: `human_evaluation_id → human_evaluation_records.id ON DELETE CASCADE`.
- `dimension judge_dimension NOT NULL`, `score SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 10)`.

---

### Admin / Audit

#### `user_activity_events` (0005)
Eventos de actividad de usuario (login, story_generation_submitted, admin_role_granted, etc.).

- FK: `user_id → users.id ON DELETE CASCADE`.
- `event_type VARCHAR(120)`, `metadata_json JSONB NULL`.
- Append-only — sin soft-delete.

#### `api_request_audit` (0005)
Audit log de todos los requests HTTP autenticados (ip + path + status + duration).

- FK: `user_id → users.id ON DELETE SET NULL` (nullable).
- `path VARCHAR(255)`, `method VARCHAR(10)`, `status INTEGER`, `duration_ms INTEGER`.
- Append-only — sin soft-delete.

---

## ENUMs nativos (PG)

5 PG ENUMs creados en migration 0019, espejados en `src/core/db/enums.py` como `StrEnum`. Tests de drift en `tests/unit/db/test_enums_pg_sync.py`.

| ENUM PG | Valores | Tabla(s) |
|---|---|---|
| `story_source` | `requerimiento`, `evaluator_public` | `story_generations.source`, `judge_evaluations.source` |
| `story_mode` | `0`, `1`, `2`, `3`, `4` | `story_generations.mode_id` |
| `pair_type` | `0v3`, `0v4`, `3v4` | `story_pairs.pair_type` |
| `revision_author_kind` | `user`, `llm`, `system` | `story_revisions.author_kind` |
| `judge_dimension` | `novelty`, `sensicality`, `pragmaticality`, `cierre_resolucion`, `desarrollo_personajes` | `judge_dimension_scores.dimension`, `pair_dimension_scores.dimension`, `human_evaluation_dimension_scores.dimension` |
| `pair_side` | `A`, `B` | `pair_dimension_scores.side` |

Para sets discretos pero **evolutivos** (puede agregarse un valor en el futuro) se usa **TEXT + CHECK constraint** en lugar de PG ENUM nativo:

| Columna | Valores | Migration |
|---|---|---|
| `story_jobs.status` | `queued`, `running`, `completed`, `failed` | 0021 |
| `llm_text_suggestions.status` | `pending`, `accepted`, `rejected`, `superseded` | 0021 |
| `story_annotations.kind` | `highlight`, `underline`, `comment` | 0021 |

## CHECK constraints + invariantes (resumen)

| Constraint | Tabla | Garantiza | Migration |
|---|---|---|---|
| `ck_story_gen_requerimiento_requires_user` | `story_generations` | source='requerimiento' → user_id + mode_id NOT NULL | 0022 |
| `ck_story_gen_public_no_user` | `story_generations` | source='evaluator_public' → user_id NULL (blindaje privacidad) | 0022 |
| `ck_story_pairs_both_or_neither` | `story_pairs` | par completo o vacío, nunca medio fantasma | 0022 |
| `ck_story_pairs_pair_type` | `story_pairs` | pair_type ∈ {0v3, 0v4, 3v4} | 0010 |
| `ck_story_jobs_status` | `story_jobs` | status ∈ {queued, running, completed, failed} | 0021 |
| `ck_llm_text_suggestions_status` | `llm_text_suggestions` | status ∈ {pending, accepted, rejected, superseded} | 0021 |
| `ck_story_annotations_kind` | `story_annotations` | kind ∈ {highlight, underline, comment} | 0021 |
| `ck_judge_dimension_score_range` | `judge_dimension_scores` | score BETWEEN 1 AND 10 | 0023 |
| `ck_pair_dim_score_range` | `pair_dimension_scores` | score BETWEEN 1 AND 10 | 0026 |
| `ck_human_eval_dim_score_range` | `human_evaluation_dimension_scores` | score BETWEEN 1 AND 10 | 0027 |
| `ck_story_annotations_anchor_range` | `story_annotations` | anchor_start ≥ 0 AND anchor_end > anchor_start | 0038 |
| `ck_llm_text_suggestions_anchor_range` | `llm_text_suggestions` | anchor_start ≥ 0 AND anchor_end > anchor_start | 0038 |

## Política de soft-delete

Tabla unificada con `deleted_at TIMESTAMPTZ NULL` + índice parcial `WHERE deleted_at IS NOT NULL` (purga rápida) + queries filtran por `deleted_at IS NULL` (lectura).

| Tabla | Soft-delete | Repos filtran por `IS NULL`? | Comentario |
|---|---|---|---|
| `users` | ✅ | ✅ | Migration 0001 |
| `story_generations` | ✅ | ✅ | Estándar para historiales |
| `story_documents` | ✅ | ✅ | |
| `story_annotations` | ✅ | ✅ | |
| `llm_text_suggestions` | ✅ | ❌ (todavía) | Migration 0017, repo aún no filtra (no hay caso de uso) |
| `story_jobs` | ✅ | ❌ (todavía) | Migration 0017, jobs persisten para audit |
| `story_features` | ✅ | ✅ | |
| `corpus_features` | ✅ | ✅ | |
| `human_evaluation_records` | ✅ | ✅ | |
| `judge_evaluations` | ✅ | ✅ | |
| `sessions` | ❌ | n/a | Expiran por `expires_at`, hard-delete por GC |
| `story_revisions` | ❌ | n/a | Append-only |
| `judge_dimension_scores` | ❌ | n/a | Borra vía CASCADE de `judge_evaluations` |
| `story_pairs` | ❌ | n/a | El flow público no requiere soft-delete |
| `pair_evaluations` | ❌ | n/a | CASCADE de `story_pairs` |
| `user_activity_events` | ❌ | n/a | Event log, append-only |
| `api_request_audit` | ❌ | n/a | Audit log, append-only |

## Tests del schema

El bucket `tests/unit/db/` defiende los invariantes del schema sin acoplarse a lógica de aplicación. Si un test acá falla, el problema es en la DB (migration mal aplicada, ENUM desincronizado, CHECK borrado).

| Archivo | Qué defiende |
|---|---|
| `test_enums_pg_sync.py` | Cada PG ENUM matchea 1:1 con su Python `StrEnum` (drift = test rojo) |
| `test_check_constraints.py` | Los 12 CHECKs rechazan INSERTs inválidos (score 0/11, kind desconocido, source inválido) |
| `test_pair_invariant.py` | `story_pairs` mantiene `(a IS NULL) = (b IS NULL)` — par completo o vacío |
| `test_judge_dimension_scores.py` | PK compuesta + CASCADE de `judge_evaluations` → `judge_dimension_scores` |
| `test_normalization_invariants.py` | Invariantes nuevos post-NORM: CHECK `pair_side IN (A,B)`, FK CASCADE en dim_scores, anchor_range |

## Historia

El schema actual es el resultado del refactor `refactor/db-restructure`, ejecutado en 2 buckets (40 migrations totales, 0001..0040):

- **CO-7 (PRs DB1..DB4, migrations 0015..0025)** — server_defaults + `updated_at` + soft-delete unificado + 5 PG ENUMs + 7 CHECKs + tabla `judge_dimension_scores` (primera normalización de rúbrica) + extracción de tokens del LLM.
- **NORM (PRs NORM1..4, migrations 0026..0040)** — normalización profunda: rúbricas humanas a tablas tipadas (`pair_dimension_scores`, `human_evaluation_dimension_scores`), 6º PG ENUM (`pair_side`), 7 cols JSONB de shape cerrado a escalares (anchors, artifact_paths, plot_override), 6 cols `list[str]` a `TEXT[]+GIN`, CHECK de anchor_range, cierre de mypy strict en 5 módulos.

Para el detalle por migration: `alembic/versions/`.

## Política de normalización

Cuándo aplicar cada técnica (consolidado del refactor):

| Forma de los datos | Decisión | Ejemplos del schema |
|---|---|---|
| **Shape cerrado fijo** (N keys conocidos, primitivos) | Columnas escalares tipadas | anchors (start/end INT), artifact_paths (4 TEXT), plot_override |
| **`list[T]` con T primitivo** (cardinalidad variable) | `T[]` nativo + GIN | `aoi_names`, `themes`, `characters`, `updated_fields` |
| **Tabla 1:N con shape fijo y card. fija** | Tabla relacional + PK compuesta + CHECK | `judge_dimension_scores` (5 dims × N evals), `pair_dimension_scores` (5×2) |
| **`list[T]` con T variable o evolutivo** | JSONB | `body_marks_json` (marks con shape extensible), `characters_override_json` |
| **Audit trail / snapshot / evento heterogéneo** | JSONB | `payload_json`, `llm_response_json`, `request_json`, `body_editor_json`, `comparison_payload`, `metadata_json` |

**Test del olor**: si el código de prod hace `payload["x"]` con `x` hardcodeado, es candidato a columna. Si itera con `for k, v in payload.items()` o usa keys dinámicos, queda JSONB.

## Validación de payloads JSONB

Los blobs JSONB que persisten datos del cliente HTTP (`request_json`, `payload_json`) se validan vía Pydantic **en el boundary HTTP** (router) antes de llegar al repo:

- `FeaturesPayload` (`src/core/schemas/jsonb.py`) — valida `story_features` + `corpus_features`.
- `JudgeEvaluationPayload` (`src/core/schemas/jsonb.py`) — valida `judge_evaluations`.
- `DocumentSnapshot` (`src/core/schemas/jsonb.py`) — valida snapshot del editor en `human_evaluation_records`.

Los modelos usan `ConfigDict(extra="allow")` para no romper si el productor agrega fields nuevos (audit trail intacto en `payload_json`).


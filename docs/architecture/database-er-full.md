# Database — Diagrama ER detallado (full schema)

Diagrama Mermaid de las **19 tablas** del schema con **todas las columnas, tipos y constraints** (PK, FK, UK, CHECK referenciados en `database.md`). Generado por introspección directa (`\d` en psql) — fuente de verdad: el cluster Postgres post-migration `0040`.

> **Nota de rendering**: Mermaid en GitHub renderiza ER diagrams nativamente desde Markdown. Si lo abrís en VS Code, instalá la extensión "Markdown Preview Mermaid Support". Si querés exportarlo a PNG/SVG, usá [mermaid.live](https://mermaid.live) (copy-paste del bloque).

> **Convenciones del diagrama**:
> - `PK` = primary key, `FK` = foreign key, `UK` = unique. Las PKs compuestas tienen `PK` en cada columna del set.
> - Tipos PG mantenidos tal cual (`uuid`, `text`, `jsonb`, `smallint`, `text[]`, `varchar(N)`, `timestamptz`, los 6 PG ENUMs nativos).
> - El sufijo `"NOT NULL"` en la columna marca obligatoriedad; sin sufijo = NULL permitido.
> - Las relaciones usan la cardinalidad de Mermaid: `||--o{` (1..N), `||--o|` (1..0|1), `||--||` (1..1), `}o--||` (N..1).

```mermaid
erDiagram
    users {
        uuid id PK
        varchar320 email UK "NOT NULL"
        varchar255 password_hash "NOT NULL"
        varchar200 display_name
        boolean is_active "NOT NULL DEFAULT true"
        boolean is_admin "NOT NULL DEFAULT false"
        timestamptz created_at "NOT NULL DEFAULT now()"
        timestamptz updated_at "NOT NULL DEFAULT now()"
        timestamptz deleted_at "soft-delete"
    }

    sessions {
        uuid id PK
        uuid user_id FK "NOT NULL CASCADE"
        varchar64 token_hash UK "NOT NULL"
        timestamptz expires_at "NOT NULL"
        timestamptz created_at "NOT NULL DEFAULT now()"
        timestamptz last_seen_at
        text user_agent
        varchar64 ip_address
    }

    story_generations {
        uuid id PK
        uuid user_id FK "CASCADE; NULL si source=evaluator_public"
        varchar220 run_id UK "NOT NULL"
        story_source source "PG ENUM"
        story_mode mode_id "PG ENUM; NULL si source=evaluator_public"
        varchar120 generation_model
        integer prompt_tokens
        integer completion_tokens
        integer total_tokens
        varchar32 finish_reason
        text story_text
        jsonb request_json "NOT NULL audit del request"
        jsonb llm_response_json "NOT NULL audit del LLM"
        jsonb plot_schema_json
        jsonb comparison_payload "modos 3/4"
        text artifact_story_txt_path
        text artifact_features_json_path
        text artifact_meta_json_path
        text artifact_evaluation_json_path
        boolean is_favorite "NOT NULL DEFAULT false"
        boolean persisted_to_disk "NOT NULL DEFAULT false"
        text persist_error
        timestamptz created_at "NOT NULL"
        timestamptz updated_at "NOT NULL"
        timestamptz deleted_at "soft-delete"
    }

    story_documents {
        uuid id PK
        uuid user_id FK "NOT NULL CASCADE"
        uuid source_generation_id FK "SET NULL"
        varchar220 run_id "NOT NULL"
        text title
        text body_plain
        jsonb body_editor_json "NOT NULL DEFAULT '{}'"
        integer editor_schema_version "NOT NULL DEFAULT 1"
        text body_notes
        jsonb body_marks_json
        timestamptz created_at "NOT NULL"
        timestamptz updated_at "NOT NULL"
        timestamptz deleted_at "soft-delete"
    }

    story_revisions {
        uuid id PK
        uuid story_document_id FK "NOT NULL CASCADE"
        integer revision "NOT NULL"
        uuid parent_revision_id FK "SET NULL"
        revision_author_kind author_kind "NOT NULL PG ENUM"
        text snapshot_title
        text snapshot_plain
        jsonb snapshot_editor_json
        text snapshot_notes
        jsonb snapshot_marks_json
        text_array updated_fields "TEXT[]"
        timestamptz created_at "NOT NULL"
    }

    story_annotations {
        uuid id PK
        uuid story_document_id FK "NOT NULL CASCADE"
        uuid revision_id FK "SET NULL"
        uuid created_by_user_id FK "SET NULL"
        varchar32 kind "NOT NULL CHECK in highlight underline comment"
        integer anchor_start "NOT NULL CHECK gte 0"
        integer anchor_end "NOT NULL CHECK gt anchor_start"
        text comment_text
        boolean is_resolved "NOT NULL DEFAULT false"
        timestamptz resolved_at
        timestamptz created_at "NOT NULL"
        timestamptz updated_at "NOT NULL"
        timestamptz deleted_at "soft-delete"
    }

    llm_text_suggestions {
        uuid id PK
        uuid story_document_id FK "NOT NULL CASCADE"
        uuid resolved_revision_id FK "SET NULL"
        varchar24 status "NOT NULL CHECK pending accepted rejected superseded"
        integer anchor_start "NOT NULL CHECK gte 0"
        integer anchor_end "NOT NULL CHECK gt anchor_start"
        text original_text
        text proposed_text
        text rationale
        varchar120 model
        jsonb request_json
        jsonb response_json
        timestamptz created_at "NOT NULL"
        timestamptz resolved_at
        timestamptz deleted_at "soft-delete"
    }

    story_features {
        uuid id PK
        uuid story_generation_id FK UK "NOT NULL CASCADE"
        varchar220 run_id "NOT NULL"
        text title
        text author
        text genre
        text tone
        text narrative_style
        text setting
        text plot_summary
        text_array aoi_names "TEXT[] + GIN"
        text_array themes "TEXT[] + GIN"
        text_array characters "TEXT[] + GIN"
        jsonb payload_json "NOT NULL audit"
        integer schema_version "NOT NULL DEFAULT 1"
        text saved_path
        timestamptz created_at "NOT NULL"
        timestamptz updated_at "NOT NULL"
        timestamptz deleted_at "soft-delete"
    }

    corpus_features {
        uuid id PK
        varchar220 story_id UK "NOT NULL slug"
        text title
        text author
        text genre
        text tone
        text narrative_style
        text setting
        text plot_summary
        text_array aoi_names "TEXT[] + GIN"
        text_array themes "TEXT[] + GIN"
        text_array characters "TEXT[] + GIN"
        jsonb payload_json "NOT NULL audit"
        integer schema_version "NOT NULL DEFAULT 1"
        text saved_path
        timestamptz created_at "NOT NULL"
        timestamptz updated_at "NOT NULL"
        timestamptz deleted_at "soft-delete"
    }

    story_jobs {
        uuid id PK
        uuid user_id FK "NOT NULL CASCADE"
        uuid generation_id FK "SET NULL"
        varchar16 status "NOT NULL CHECK queued running completed failed"
        varchar16 source
        jsonb request_json "NOT NULL"
        jsonb result_json
        integer error_status
        text error_message
        timestamptz created_at "NOT NULL"
        timestamptz started_at
        timestamptz completed_at
        timestamptz deleted_at "soft-delete"
    }

    judge_evaluations {
        uuid id PK
        uuid story_generation_id FK UK "NOT NULL CASCADE"
        varchar220 run_id "NOT NULL"
        story_source source "NOT NULL PG ENUM DEFAULT requerimiento"
        varchar32 mode_id
        varchar120 generation_model
        varchar120 judge_model
        jsonb payload_json "NOT NULL audit del LLM-judge"
        integer schema_version "NOT NULL DEFAULT 1"
        text saved_path
        timestamptz created_at "NOT NULL"
        timestamptz updated_at "NOT NULL"
        timestamptz deleted_at "soft-delete"
    }

    judge_dimension_scores {
        uuid judge_evaluation_id PK_FK "NOT NULL CASCADE"
        judge_dimension dimension PK "PG ENUM"
        smallint score "NOT NULL CHECK 1..10"
        text explanation
        text missing_for_excellence
    }

    human_evaluation_records {
        uuid id PK
        uuid user_id FK "NOT NULL CASCADE"
        varchar220 run_id
        jsonb payload_json "NOT NULL audit del form"
        jsonb document_snapshot_json
        text saved_path
        timestamptz created_at "NOT NULL"
        timestamptz deleted_at "soft-delete"
    }

    human_evaluation_dimension_scores {
        uuid human_evaluation_id PK_FK "NOT NULL CASCADE"
        judge_dimension dimension PK "PG ENUM"
        smallint score "NOT NULL CHECK 1..10"
    }

    story_pairs {
        uuid id PK
        varchar64 preset_id "NOT NULL"
        pair_type pair_type "NOT NULL PG ENUM 0v3 0v4 3v4"
        uuid story_a_id FK "SET NULL; CHECK both_or_neither"
        uuid story_b_id FK "SET NULL; CHECK both_or_neither"
        varchar8 a_mode "NOT NULL"
        varchar8 b_mode "NOT NULL"
        text plot_override
        jsonb characters_override_json
        text client_fingerprint
        boolean is_evaluated "NOT NULL DEFAULT false"
        timestamptz created_at "NOT NULL"
    }

    pair_evaluations {
        uuid id PK
        uuid pair_id FK UK "NOT NULL CASCADE"
        text client_fingerprint
        timestamptz submitted_at "NOT NULL"
    }

    pair_dimension_scores {
        uuid pair_evaluation_id PK_FK "NOT NULL CASCADE"
        pair_side side PK "PG ENUM A or B"
        judge_dimension dimension PK "PG ENUM"
        smallint score "NOT NULL CHECK 1..10"
    }

    user_activity_events {
        uuid id PK
        uuid user_id FK "SET NULL"
        varchar64 event_type "NOT NULL"
        jsonb metadata_json
        timestamptz created_at "NOT NULL"
    }

    api_request_audit {
        uuid id PK
        uuid user_id FK "SET NULL"
        varchar16 method "NOT NULL"
        varchar512 path "NOT NULL"
        integer status_code "NOT NULL"
        integer duration_ms
        jsonb query_json
        jsonb body_json
        varchar64 client_ip
        varchar64 request_id
        timestamptz created_at "NOT NULL"
    }

    users ||--o{ sessions : "has"
    users ||--o{ story_generations : "creates"
    users ||--o{ story_documents : "owns"
    users ||--o{ story_jobs : "queues"
    users ||--o{ human_evaluation_records : "submits"
    users ||--o{ story_annotations : "creates"
    users ||--o{ user_activity_events : "produces"
    users ||--o{ api_request_audit : "triggers"

    story_generations ||--o| story_documents : "source_for"
    story_generations ||--|| judge_evaluations : "evaluated_by_judge"
    story_generations ||--|| story_features : "has_features"
    story_generations ||--o{ story_jobs : "result_of"
    story_generations }o--o| story_pairs : "story_a"
    story_generations }o--o| story_pairs : "story_b"

    story_documents ||--o{ story_revisions : "has_revisions"
    story_documents ||--o{ story_annotations : "has_annotations"
    story_documents ||--o{ llm_text_suggestions : "has_suggestions"

    story_revisions ||--o{ story_revisions : "parent_of"
    story_revisions ||--o{ story_annotations : "anchored_at"
    story_revisions ||--o{ llm_text_suggestions : "resolved_by"

    judge_evaluations ||--o{ judge_dimension_scores : "5_dims"

    story_pairs ||--o| pair_evaluations : "human_evaluated_by"
    pair_evaluations ||--o{ pair_dimension_scores : "5_dims_x_2_sides"
    human_evaluation_records ||--o{ human_evaluation_dimension_scores : "5_dims"
```

## Tipos en uso

| Tipo PG | Origen |
|---|---|
| `uuid` | gen_random_uuid() / app-generated |
| `text` | strings sin tope |
| `varchar(N)` | strings con tope (16/24/32/64/120/200/220/255/320/512/8) |
| `integer` | enteros generales (tokens, anchors, duration_ms, schema_version) |
| `smallint` | scores 1..10 (más compacto, suficiente rango) |
| `boolean` | flags (is_active, is_admin, is_favorite, is_resolved, is_evaluated, persisted_to_disk) |
| `timestamptz` | siempre con TZ — nunca `timestamp` (sin TZ) |
| `jsonb` | audit trail / snapshot / payload variable |
| `text[]` | listas de strings con cardinalidad variable (TEXT[] + GIN) |
| `story_source` (ENUM) | `requerimiento`, `evaluator_public` |
| `story_mode` (ENUM) | `0`, `1`, `2`, `3`, `4` |
| `pair_type` (ENUM) | `0v3`, `0v4`, `3v4` |
| `pair_side` (ENUM) | `A`, `B` |
| `judge_dimension` (ENUM) | `novelty`, `sensicality`, `pragmaticality`, `cierre_resolucion`, `desarrollo_personajes` |
| `revision_author_kind` (ENUM) | `user`, `llm`, `system` |

## Cómo regenerarlo

Si agregás/quitás columnas o tablas:

```bash
# 1. Auditar el estado real de la DB
docker compose exec -T db psql -U tesis -d tesis -c "\d <tabla>"

# 2. Sincronizar este archivo (ajustar manualmente el bloque ```mermaid``` y la tabla de tipos).
# 3. database.md (resumen) y este archivo (detalle full) se actualizan juntos.
```

Ver también:
- [`database.md`](database.md) — referencia textual del schema (TL;DR + tablas por dominio + ENUMs + CHECKs + indices + soft-delete + política de normalización + tests).
- `src/core/db/models/` — fuente de verdad del lado Python (SQLAlchemy 2.x declarativo).
- `alembic/versions/` — historial de migrations (40 totales, 0001..0040).

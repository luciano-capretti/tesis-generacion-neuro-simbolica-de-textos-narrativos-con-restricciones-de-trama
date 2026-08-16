# Tareas: Rediseño del Modo 2 — planificación con LLM

Ver [`./spec.md`](./spec.md) y [`./plan.md`](./plan.md). Orden por dependencia. Cada tarea toca ≤ ~5
archivos y cierra con su verificación.

---

## Engine (backend puro)

- [ ] **T1 — Prompt de planificación + parser de objeto JSON**
  - Acceptance: existe `template_prompt_plan_schema` (system + user) que (a) reutiliza la explicación
    de entidades existente, (b) serializa los AOIs seleccionados con sus plot spans completos, (c)
    incrusta premisa + personajes aislados con `isolate_user_input`, (d) pide un `PlotSchema` JSON
    estricto. Existe `_extract_json_object(text) -> dict` que extrae `{...}` ignorando texto alrededor
    y levanta `ValueError` si no hay objeto.
  - Verify: `pytest tests/unit/story_engine -k "plan_prompt or extract_json_object" -v`.
  - Files: `src/story_engine/aois/prompts.py`, (tests en T9).

- [ ] **T2 — Planificación con retry + fallback (`_plan_schema`)**
  - Acceptance: `_plan_schema(data, client, ...)` llama `generate_completion`, parsea+valida el
    `PlotSchema` (cada `span.axis_of_interest ∈ data.plot_schema_aois`); ante fallo reintenta 1 vez y,
    si vuelve a fallar, cae a `create_plot_schema(..., strategy="sequential")`. Loguea warning en el
    fallback. Devuelve `(PlotSchema, planning_capture_dict)`.
  - Verify: unit (válido→usado; inválido×2→fallback; AOI fuera de lista→invalida). Parte de T9.
  - Files: `src/story_engine/modes/mode2.py`.

- [ ] **T3 — `generate_story_mode2` end-to-end (2 llamadas + captura)**
  - Acceptance: firma `generate_story_mode2(data, client, *, temperature, max_tokens, seed,
    llm_completion_out=None) -> tuple[str, dict]`. Hace planificación (T2) → realización vía
    `build_story_prompt(StoryStructure(kind="plot_schema", ...))` + `generate_completion`. Captura
    realización (`_store_llm_completion` + `_record_prompt_artifacts`) y planificación (claves
    `planning_system_prompt`/`planning_user_prompt`/`planning_raw`) en `llm_completion_out`. **Sin**
    `assign_character_names`/`_apply_explicit_genders`/path `gramatica`. Retorna
    `(story_text, schema.model_dump())`.
  - Verify: `pytest tests/unit/story_engine -k mode2 -v` (con stub por-llamada de T9).
  - Files: `src/story_engine/modes/mode2.py`.

- [ ] **T4 — Routing en el orquestador**
  - Acceptance: nuevo `_generate_mode_2(data, llm_completion_out) -> tuple[str, dict]` espejando
    `_generate_mode_3`. `_generate_single_story("2")` devuelve `{"story", "plot_schema"}`. Se quita el
    `if mode_id == "2"` del early-return de `_generate_mode_0`. `get_modes()` actualiza la descripción
    del Modo 2 (dos llamadas; sin "elegí método").
  - Verify: `pytest tests/unit/story_engine -v`; `py_compile` de `modes.py`.
  - Files: `src/story_engine/modes/modes.py`.

- [ ] **T5 — Docs de contrato `StoryRequest`**
  - Acceptance: descripciones de `plot_schema_strategy` (sólo dirige el fallback del Modo 2) y
    `generation_method` (no-op en Modo 2) actualizadas. Sin cambios en validators. `plot_schema_aois`
    intacto.
  - Verify: `py_compile`; los tests de schema existentes siguen verdes.
  - Files: `src/story_engine/schemas.py`.

## Persistencia (DB)

- [ ] **T6 — Columnas `planning_*` + migración Alembic**
  - Acceptance: `StoryGenerationPrompt` suma `planning_system_prompt` (Text, nullable),
    `planning_user_prompt` (Text, nullable), `planning_llm_raw_response_json` (JSONB, nullable).
    Migración nueva con `down_revision` = head actual; upgrade agrega, downgrade dropea.
  - Verify: `alembic upgrade head` y `alembic downgrade -1` en DB ephemeral sin error.
  - Files: `src/core/db/models/story_models.py`, `alembic/versions/<nuevo>.py`.

- [ ] **T7 — `pop_generation_artifacts` extrae planning_***
  - Acceptance: `pop_generation_artifacts` hace `pop` también de
    `planning_system_prompt/planning_user_prompt/planning_raw` y los devuelve; si no hay planning,
    quedan `None` (no rompe modos 0/1/3/4).
  - Verify: unit del helper con dict que trae claves planning_* y sin ellas.
  - Files: `src/domains/stories/services/story/helpers.py`.

- [ ] **T8 — Persistir columnas nuevas (servicio + repo)**
  - Acceptance: `_persist_prompts` y el método del repo aceptan y graban las 3 columnas nuevas, en los
    3 call sites que usan `pop_generation_artifacts` (single + multi-candidate). Modos 0/1/3/4 las
    dejan NULL.
  - Verify: unit de persistencia: corrida Modo 2 puebla planning_*; modos 0/1/3/4 NULL (regresión).
  - Files: `src/domains/stories/services/story/generation_service.py`,
    `src/domains/stories/repositories/story_repository.py`.

## Frontend

- [ ] **T9 — Tests del pipeline + stub LLM por-llamada**  *(se desarrolla en paralelo, cierra T1–T4)*
  - Acceptance: stub LLM que expone `generate_completion`/`generate` y responde por-llamada
    (planificación → JSON schema; realización → cuento), por secuencia o por contenido del prompt.
    Tests (a) válido→usado+persistido, (b) inválido×2→fallback, (c) `_generate_single_story("2")`
    devuelve tupla, (d) persistencia planning_*.
  - Verify: `pytest tests/unit/story_engine -v` y la suite de persistencia verdes.
  - Files: `tests/unit/story_engine/test_mode2_*.py` (nuevo), `tests/unit/conftest.py` (stub).

- [ ] **T10 — FE: contrato + UI del Modo 2**
  - Acceptance: `MODES_WITH_GEN_METHOD` sin `"2"`. Builders de request mandan `generation_method:
    null` en Modo 2; selector de método y de estrategia ocultos para Modo 2 (visual idéntico salvo
    esos controles). Texto de doc del Modo 2 actualizado (i18n es+en). `api.gen.ts` regenerado si
    cambió el schema OpenAPI.
  - Verify: `cd frontend && pnpm build` (tsc -b) verde; smoke visual de `/requerimiento` en Modo 2.
  - Files: `frontend/src/lib/storyModes.ts`, `pages/Requerimiento/{index.tsx,shared.ts}`,
    `pages/Evaluadores/shared.ts`, `pages/Documentacion/parts/ModesSection.tsx`,
    `locales/{es,en}.json`, `types/api.gen.ts`.

## Cierre

- [ ] **T11 — Verificación end-to-end + estilo**
  - Acceptance: ruff `check` + `format` limpios sobre los `.py` tocados; suite unit completa verde;
    `pnpm build` verde; `alembic upgrade head` aplicado. Smoke en vivo: cuento Modo 2 generado,
    `story_generations.plot_schema_json` poblado, `story_generation_prompts` con prompts de
    planificación y realización. Probar caso de fallback.
  - Verify: comandos del spec (sección Comandos) + inspección manual en `docker compose up --build -d`.
  - Files: —

---

### Notas de ejecución

- Los artefactos SDD (spec/plan/tasks) se commitean **juntos en un único commit** antes de empezar a
  implementar (convención del repo).
- Revisar `docs/process/carry-over.md` al abrir el PR: CO-29 (features/juez desligados del runtime) y
  cualquier ítem que toque persistencia de generación.
- Cerrar con la skill `simplify` (review de reuso/calidad) antes del PR.

# Plan técnico: Rediseño del Modo 2 — planificación con LLM

Ver [`./spec.md`](./spec.md) para objetivo, decisiones cerradas y criterios de éxito.

## Componentes y orden de implementación

El orden está pensado para que cada bloque sea verificable antes de seguir. Los bloques 1–4 son
backend "puro" (engine), 5–7 son persistencia/DB, 8 es FE, 9 es tests transversales.

### Bloque 1 — Prompt de planificación (engine, sin I/O)

**Archivos:** `src/story_engine/aois/prompts.py` (+ helper de parseo, candidato a vivir junto a
`schema_generator.py`).

- Nuevo `template_prompt_plan_schema` (system + user), reutilizando la explicación de entidades
  existente (`prompt_contexto_axis_of_interest` / `AOI_BACKGROUND`).
- El user prompt serializa los **AOIs seleccionados con sus plot spans completos** (atoms,
  characters, objects) como insumo, e incrusta premisa + personajes **aislados** con
  `isolate_user_input` (`prompt_isolation.py`).
- Pide un `PlotSchema` JSON estricto que **integre/ordene** esos spans. Persona system = planificador
  que devuelve sólo JSON.
- Helper `_extract_json_object(text) -> dict` (espejo de `_extract_json_array` en
  `schema_generator.py`, pero para `{...}`).

**Verificación:** unit del builder (estructura del prompt, aislamiento aplicado) y del parser
(extrae objeto, ignora texto alrededor, levanta error si no hay objeto).

### Bloque 2 — Planificación: parse + validación + retry + fallback (engine)

**Archivos:** `src/story_engine/modes/mode2.py`.

- `_plan_schema(data, client, *, temperature, max_tokens) -> tuple[PlotSchema, dict]`:
  1. arma prompt (Bloque 1), llama `client.generate_completion`.
  2. `_extract_json_object` → `PlotSchema.model_validate(...)`; valida que cada
     `span.axis_of_interest ∈ data.plot_schema_aois`.
  3. si falla parse/validación → **1 reintento** (misma llamada).
  4. si vuelve a fallar → fallback `create_plot_schema(name, aois, strategy="sequential", ...)`
     (reusa `schema_generator.create_plot_schema`). Loguear `logger.warning(..., extra={...})`.
  - Devuelve el schema y el dict de captura de la llamada (`planning_*`: system/user/raw/finish).

**Verificación:** unit (a) válido → usado; (b) inválido×2 → fallback; el AOI fuera de lista invalida.

### Bloque 3 — `generate_story_mode2` end-to-end (engine)

**Archivos:** `src/story_engine/modes/mode2.py`.

- Firma nueva: `generate_story_mode2(data, client, *, temperature, max_tokens, seed,
  llm_completion_out=None) -> tuple[str, dict]`.
- Flujo: `_plan_schema` → serializar schema → `build_story_prompt(StoryStructure(kind="plot_schema",
  content=schema_json), ...)` → `client.generate_completion` (realización).
- Captura: realización vía `_store_llm_completion` + `_record_prompt_artifacts`; planificación vía
  claves `planning_system_prompt` / `planning_user_prompt` / `planning_raw` en `llm_completion_out`.
- **Eliminar** `assign_character_names`, `_apply_explicit_genders` y el path `gramatica` del Modo 2.
- Retorna `(story_text, schema.model_dump())`.

**Verificación:** unit del pipeline con stub por-llamada (Bloque 9).

### Bloque 4 — Routing en el orquestador (engine)

**Archivos:** `src/story_engine/modes/modes.py`.

- Nuevo `_generate_mode_2(data, llm_completion_out) -> tuple[str, dict]` (espeja `_generate_mode_3`):
  resuelve modelo/cliente, llama `generate_story_mode2`, devuelve la tupla.
- `_generate_single_story`: la rama `"2"` pasa a `{"story", "plot_schema"}` vía `_generate_mode_2`
  (sale del early-return de `_generate_mode_0`; quitar el `if mode_id == "2"` de `_generate_mode_0`).
- `get_modes()`: actualizar la `description` del Modo 2 (dos llamadas LLM; ya no "elegí método").

**Verificación:** unit de `_generate_single_story("2")` devuelve tupla; el service la persiste.

### Bloque 5 — Modelo + migración (DB)

**Archivos:** `src/core/db/models/story_models.py`, `alembic/versions/<nuevo>.py`.

- `StoryGenerationPrompt`: columnas nuevas nullable `planning_system_prompt` (Text),
  `planning_user_prompt` (Text), `planning_llm_raw_response_json` (JSONB).
- Migración Alembic: `add_column` × 3 (downgrade dropea). `down_revision` = head actual.

**Verificación:** `alembic upgrade head` en DB ephemeral; `alembic downgrade -1` reversible.

### Bloque 6 — Extracción de artifacts (servicio)

**Archivos:** `src/domains/stories/services/story/helpers.py`.

- `pop_generation_artifacts`: además de `system_prompt/user_prompt/raw`, `pop` de
  `planning_system_prompt/planning_user_prompt/planning_raw`. Devolver esas claves en el dict
  resultante (no romper el caso en que no hay planning → siguen siendo `None`).

**Verificación:** unit del helper con dict que trae claves planning_*.

### Bloque 7 — Persistencia (servicio + repo)

**Archivos:** `src/domains/stories/services/story/generation_service.py` (`_persist_prompts`),
`src/domains/stories/repositories/story_repository.py`.

- `_persist_prompts` y el método del repo aceptan y graban las 3 columnas nuevas
  (`planning_system_prompt`, `planning_user_prompt`, `planning_llm_raw_response_json`).
- Aplica a los 3 call sites que ya usan `pop_generation_artifacts` (single + multi-candidate).

**Verificación:** unit de persistencia (Modo 2 puebla columnas planning_*); modos 0/1/3/4 las dejan
NULL (regresión).

### Bloque 8 — Frontend (contrato + UI)

**Archivos:** `frontend/src/lib/storyModes.ts`, `pages/Requerimiento/{index.tsx,shared.ts}`,
`pages/Evaluadores/shared.ts`, `pages/Documentacion/parts/ModesSection.tsx`,
`locales/{es,en}.json`, `types/api.gen.ts`.

- `MODES_WITH_GEN_METHOD`: sacar `"2"`.
- Builders de request: Modo 2 manda `generation_method: null`; ocultar selector de método y de
  estrategia para Modo 2 (visual idéntico salvo esos controles).
- Texto de la documentación del Modo 2 (i18n es+en).
- Regenerar `api.gen.ts` si cambian descripciones del schema OpenAPI.

**Verificación:** `pnpm build` (tsc -b) verde; smoke visual de `/requerimiento` en Modo 2.

### Bloque 9 — Tests transversales

**Archivos:** `tests/unit/story_engine/test_mode2_*.py` (nuevo) y stub en `tests/unit/conftest.py`
(o local al test).

- Stub LLM por-llamada que exponga `generate_completion`/`generate` y responda según corresponda
  (planificación → JSON schema; realización → cuento). Secuencia o detección por contenido del prompt.
- Casos (a)/(b)/(c)/(d) del spec.

**Verificación:** `pytest tests/unit/story_engine -v` + suite de persistencia verdes.

## Contrato `StoryRequest`

`src/story_engine/schemas.py`: actualizar descripciones de `plot_schema_strategy` (ahora sólo dirige
el **fallback** del Modo 2) y `generation_method` (no-op en Modo 2). Sin cambios en los validators de
exclusividad. `plot_schema_aois` sigue igual.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| El LLM devuelve JSON inválido/incompleto seguido | Retry 1× + fallback determinístico (Bloque 2); la corrida nunca crashea. |
| El LLM "alucina" spans/AOIs fuera de lo seleccionado | Validación `axis_of_interest ∈ plot_schema_aois`; si falla → retry/fallback. |
| Doble costo/latencia (2 llamadas) | Esperado por diseño; ambas auditan tokens para medir el costo. |
| El `mock_llm_client` no soporta 2 respuestas distintas | Stub nuevo por-llamada (Bloque 9). |
| Migración aplicada en prod/DB con datos | Columnas nullable, `add_column` no destructivo; downgrade dropea. |
| Romper persistencia de modos 0/1/3/4 | `pop_generation_artifacts` mantiene planning_*=None para esos modos (test de regresión). |

## Paralelizable vs secuencial

- **Secuencial:** 1 → 2 → 3 → 4 (engine encadenado); 5 → 6 → 7 (persistencia encadenada).
- **Paralelo:** la cadena de persistencia (5–7) puede arrancar en paralelo a la del engine (1–4); el
  FE (8) es independiente. Los tests (9) cierran al final, una vez que engine + persistencia están.

## Checkpoints de verificación

1. Tras Bloque 4: `pytest tests/unit/story_engine -v` (pipeline + routing) verde con el stub.
2. Tras Bloque 7: persistencia de planning_* verde + regresión modos 0/1/3/4.
3. Tras Bloque 8: `pnpm build` verde.
4. Cierre: ruff limpio, `alembic upgrade head`, y smoke manual en vivo (cuento Modo 2 + inspección de
   `plot_schema_json` y `story_generation_prompts`).

# Spec: Rediseño del Modo 2 — planificación narrativa con LLM

## Objetivo

Rediseñar el **Modo 2** (`"Kautz · Pipeline neuro-simbólico"`) para que separe explícitamente la
**planificación narrativa** de la **realización lingüística**, mediante **dos llamadas consecutivas
al LLM**, tal como describe la tesis (subsección "Variando la generación – Modo 2").

**Estado actual:** el Modo 2 arma el Plot Schema de forma **determinística**
(`PlotSchemaGenerator` intercala plot spans del registry con una estrategia `sequential`/
`round_robin`/…) y hace **una sola** llamada al LLM (la redacción). Entra por un early-return de
`_generate_mode_0`, usa `client.generate` (string crudo) y por eso **no persiste el schema ni
captura prompt/tokens/finish_reason**.

**Estado buscado:** Modo 2 = `LLM planifica el Plot Schema` → `LLM redacta el cuento`. La
planificación construye un Plot Schema integrando/ordenando los Plot Spans de los AOIs
seleccionados; la realización recibe ese schema y redacta el cuento (asignando internamente los
personajes a sus roles, como el Modo 0). El schema producido por el LLM se persiste y **ambas
llamadas quedan auditadas**.

### Decisiones cerradas con el humano

1. **Reemplazar** el path simbólico del Modo 2 (no convive como variante). El `PlotSchemaGenerator`
   se conserva sólo como **red de seguridad interna** (fallback), no como estrategia expuesta.
2. La planificación devuelve un **`PlotSchema` JSON estructurado** (validable con pydantic), no prosa.
3. El LLM **integra/ordena los Plot Spans existentes** del registry (no inventa eventos desde cero).
4. Schema inválido/no parseable → **1 reintento; si vuelve a fallar, fallback determinístico**
   (`create_plot_schema`, estrategia `sequential`). La generación nunca crashea.
5. **Capturar ambas llamadas completas**: prompt + raw + finish_reason/tokens de planificación Y de
   realización (columnas nuevas en `story_generation_prompts` + migración).

### Criterios de aceptación (user stories)

- Como investigador, al generar un cuento en Modo 2 obtengo un cuento redactado a partir de un Plot
  Schema que **produjo el LLM** (no el interleaving determinístico).
- Como investigador, puedo inspeccionar en la base **el Plot Schema generado** y **los prompts +
  respuestas crudas de las dos llamadas** (planificación y realización) de cada corrida Modo 2.
- Como sistema, si la planificación devuelve un schema inválido, la corrida **igual termina** con un
  cuento (vía fallback determinístico), sin error 500.

## Stack

- Backend: Python 3.14, FastAPI + SQLAlchemy + PostgreSQL, Pydantic v2, Alembic. Engine narrativo en
  `src/story_engine/` (sin dependencias de la capa HTTP).
- LLM: facade `src.llm.ClientLLM` (OpenAI / Gemini / local) vía `src.llm.get_client`.
- Frontend: React + Vite + TypeScript (`frontend/`), pnpm.
- Tooling: ruff (lint+format), pytest + pytest-asyncio, mypy (strict en canarios).

## Comandos

```bash
# Backend unit (DB ephemeral, sin rebuild — override dev con bind mount, PowerShell)
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" \
    web pytest tests/unit/story_engine -v

# Lint + format sobre los .py tocados
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check --fix .
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format .

# Frontend (tsc -b estricto)
cd frontend && pnpm build

# Levantar en vivo
docker compose up --build -d
```

## Estructura del proyecto

```
src/story_engine/modes/mode2.py        Núcleo del pipeline (reescritura)
src/story_engine/modes/modes.py        Orquestador: _generate_mode_2, routing, get_modes()
src/story_engine/aois/prompts.py       Prompt de planificación (nuevo template + parser)
src/story_engine/aois/schema_generator.py  PlotSchemaGenerator (reusado como fallback)
src/story_engine/schemas.py            StoryRequest (docs de fields)
src/core/db/models/story_models.py     StoryGenerationPrompt (columnas planning_*)
alembic/versions/<nuevo>.py            Migración de columnas planning_*
src/domains/stories/services/story/    helpers.py (pop_generation_artifacts),
                                       generation_service.py (_persist_prompts)
src/domains/stories/repositories/story_repository.py  Persist columnas nuevas
frontend/src/lib/storyModes.ts         MODES_WITH_GEN_METHOD (sacar "2")
frontend/src/pages/{Requerimiento,Evaluadores}/  Dejar de mandar generation_method en modo 2
tests/unit/story_engine/test_mode2_*.py  Tests del pipeline de 2 llamadas (nuevo)
```

## Estilo de código

- Comentarios sólo donde el **porqué** no es obvio (formato `docs/process/comment-style.md`).
- Reusar el scaffolding compartido: la realización pasa por `build_story_prompt` con
  `StoryStructure(kind="plot_schema", content=schema_json)` (comparabilidad entre modos).
- Aislar input de usuario con `isolate_user_input` / `make_user_data_nonce` también en la
  planificación (premisa + personajes).
- Excepciones del SDK con tipos (`openai.*`), no sniff de substrings. Logs estructurados con
  `extra={"run_id": ...}`.

```python
def generate_story_mode2(
    data: StoryRequest, client: Any, *, temperature: float = 0.7,
    max_tokens: int | None = None, seed: int = 42,
    llm_completion_out: dict | None = None,
) -> tuple[str, dict]:
    """Pipeline Modo 2: planificación (LLM arma PlotSchema) → realización (LLM redacta).
    Devuelve (story_text, plot_schema_dict). Captura ambas llamadas en llm_completion_out."""
    schema = _plan_schema(data, client, ...)          # 1ª llamada + retry + fallback
    schema_json = json.dumps(schema.model_dump(), ensure_ascii=False, indent=2)
    structure = StoryStructure(kind="plot_schema", content=schema_json)
    ...                                                # 2ª llamada vía build_story_prompt
    return story_text, schema.model_dump()
```

## Estrategia de testing

- Framework: pytest (`tests/unit/story_engine/`), DB ephemeral por test (fixture
  `test_database_url`), LLM mockeado.
- **Stub LLM por-llamada**: el `mock_llm_client` actual keya por modelo y devuelve la misma respuesta
  a toda llamada → insuficiente para 2 llamadas distintas. Se agrega un stub
  secuencia/contenido-aware que exponga `generate_completion`/`generate` y responda JSON-de-schema en
  la planificación y cuento en la realización.
- Casos:
  - (a) planificación válida → schema usado y persistido; realización devuelve cuento.
  - (b) JSON inválido en planificación → 1 reintento → fallback determinístico (no crashea).
  - (c) `_generate_single_story("2")` devuelve `{"story", "plot_schema"}` (tupla al service).
  - (d) persistencia: `story_generation_prompts` poblada con columnas `planning_*`.
- Frontend: `pnpm build` debe pasar tras los cambios de contrato/UI.

## Límites

- **Siempre:** correr ruff (check+format) y la suite unit antes de cada commit; aislar input de
  usuario en prompts; preservar el scaffolding compartido `build_story_prompt`; mantener visual FE
  idéntico salvo los controles que se ocultan.
- **Preguntar primero:** cualquier cambio de schema de DB adicional a las 3 columnas `planning_*`;
  tocar el contrato de modos 0/1/3/4; agregar dependencias.
- **Nunca:** tirar/resetear la DB local (`down -v`, `DROP`, `TRUNCATE` fuera de los tests); exponer
  la estrategia simbólica como opción de usuario en Modo 2; agregar `Co-Authored-By` a los commits.

## Criterios de éxito

1. Una corrida Modo 2 hace **exactamente 2 llamadas** al LLM (planificación + realización) y devuelve
   un cuento que respeta las reglas de longitud del scaffolding.
2. `story_generations.plot_schema_json` queda poblado con el schema producido por el LLM.
3. `story_generation_prompts` guarda system/user/raw de **ambas** llamadas (columnas `planning_*`
   pobladas para Modo 2).
4. Con planificación que devuelve JSON inválido dos veces, la corrida termina vía fallback
   determinístico (test (b) verde).
5. `generation_method` ya no afecta al Modo 2; el FE no lo envía para Modo 2.
6. Suite unit verde, ruff limpio sobre los `.py` tocados, `pnpm build` verde, `alembic upgrade head`
   aplica las columnas nuevas.

## Preguntas abiertas

- ¿El prompt de planificación debe permitir al LLM **reescribir las `description` de spans/atoms**
  (conectores narrativos) o sólo elegir orden y dejar los atoms textuales del registry? Asunción
  actual: puede ajustar las `description` conectoras; los `characters`/`objects`/roles vienen del
  registry. Validación: que cada `span.axis_of_interest` ∈ AOIs seleccionados.
- ¿El selector de **estrategia** en el FE para Modo 2 se oculta del todo o se re-etiqueta como
  "estrategia de fallback"? Asunción actual: ocultarlo (la planificación es LLM-driven); el BE usa
  `sequential` como fallback salvo que llegue `plot_schema_strategy` explícito.

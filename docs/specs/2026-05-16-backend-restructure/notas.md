# Notas — PR 3 (domain rename + acoplamiento inverso)

Carpeta: `docs/specs/2026-05-16-backend-restructure/`. Estas notas son live: se actualizan a medida que se descubre nueva info durante la implementación.

## Decisión clave (2026-05-16)

## Decisiones PR 4 (R4.1) — 2026-05-16

**Q1 — Entrypoint**: `src/main.py` con `from src.api.app_factory import create_app`. Borrar el shim/symlink `main.py` raíz si quedara. Dockerfile usa `uvicorn src.api.app_factory:create_app --factory --host 0.0.0.0 --port ${PORT:-8000}`.

**Q2 — Estilo de imports**: `from src.X import Y` (con `src/` como package y la raíz del repo en `sys.path`). Esto es consistente con lo que PR 1 ya estableció — `from src.core.config import settings` aparece en `infrastructure/llm_client/factory.py:9`. No hay que ajustar `PYTHONPATH` ni `pyproject.toml` extra: el `WORKDIR /app` del Dockerfile pone la raíz en el path por default cuando uvicorn arranca el módulo.

**Estructura final acordada** (recap del plan, sin novedades):

```
src/
  core/                         (R1: settings, errors, logging, db base)
  api/                          (ex infrastructure/api/)
    app_factory.py, dependencies.py, middleware/, routers/, constants.py
  domains/
    auth/                       (User, SessionToken, login flow)
    stories/                    (StoryGeneration, generation/, authoring/, persistence/)
    evaluation/                 (LaaJ judge + HumanEvaluation + pairing)
    admin/                      (metrics, users, audit_query repos + bootstrap)
    public/                     (rutas /modes /aois /presets /health)
  story_engine/                 (lógica narrativa pura, sin FastAPI/DB)
    aois/                       (ex axis_of_interest/, sin schema_generator.py)
    modes/                      (ex story_creator/, con base.py Protocol)
  llm/                          (ex infrastructure/llm_client/)
    providers/openai_provider.py, gemini_provider.py, local_provider.py
  main.py                       (entrypoint nuevo)
```

`migrations/` (Alembic) queda intocada — solo cambia `migrations/env.py` para apuntar `target_metadata = Base.metadata` desde `src.core.db.base`.

---

## Decisión clave PR 3 (2026-05-16)

**Opción A: rename completo del schema HTTP, sin compatibilidad con blobs legacy.**

Confirmado por el usuario: la DB local se va a recrear desde cero al final de PR 3 (drop volume + `alembic upgrade head`). No hay que mantener `Field(alias="trama")` ni lecturas defensivas tipo `blob.get("plot") or blob.get("trama")`. El admin que abra cuentos pre-PR3 los va a perder porque no van a existir más después del reset.

Esto rompe la regla global "nunca tirar la DB local" como **excepción explícita autorizada para este PR**. La regla sigue vigente para todo otro contexto.

## Mapping de identificadores Python (R3.2 / R3.3)

| Antes (es) | Después (en) | Notas |
|---|---|---|
| `trama` | `plot` | Campo `StoryRequest.trama`, variables locales, parámetros |
| `tramas` | `plots` | Pluralizable |
| `genero` | `genre` | Sin tilde en el código original |
| `generos` | `genres` | |
| `arco` | `arc` | |
| `arcos` | `arcs` | |
| `personajes` | `characters` | Ya hay `normalize_personajes` en `story/normalization.py` que se renombra a `normalize_characters` |
| `personaje` | `character` | Singular |
| `cuento_titulo` | `story_title` | Campo `StoryRequest.cuento_titulo` |

**Lo que NO se renombra:**

- **Strings literales en prompts LLM** (`axis_of_interest/prompts.py`, `axis_of_interest/prompt_components.py`, prompts embebidos en `story_creator/modes.py`): contenido en español que se envía al modelo. Si se renombran las keys en el prompt, hay que cambiar también los esperados parseos del JSON de respuesta del LLM, que es out-of-scope.
- **Comentarios y docstrings**: se mantienen en español por convención del repo.
- **Identificadores en `evaluation/judge_dimensions.py`** que sean strings literales de la rúbrica (e.g. `"desarrollo_personajes"` como key de scores) — eso es contrato con el LLM judge y con la DB de evaluations.
- **`evaluation/interleaving_experiments.json`**: los presets tienen keys `trama`, `personajes`, `genero` que el JSON guarda. Estas keys son leídas por `presets.py` y formateadas hacia el LLM. Se renombran a `plot`, `characters`, `genre` en el JSON + en `presets.py`.

## File renames (R3.2)

- `axis_of_interest/gramatica_aoi.py` → `axis_of_interest/grammar.py`
- `axis_of_interest/text_gen.py` → `axis_of_interest/text_generator.py`

Imports de los call sites se actualizan en el mismo commit.

## Inventario Python (32 archivos)

`infrastructure/`:
- `api/global_schemas.py` — `StoryRequest`, schemas con campos `trama`, `genero`, `arco`, `personajes`, `cuento_titulo`
- `api/routers/story.py`, `api/routers/evaluator_public.py`
- `services/story/{helpers,normalization,presets,pairs,generation_service,__init__}.py`

`story_creator/`:
- `modes.py`, `mode0.py`, `mode1.py`, `mode2.py` (mode3.py / mode4.py vienen con menos uso — chequear al hacer)

`axis_of_interest/`:
- `character_assigner.py`, `character_attributes.py`, `prompt_components.py`, `prompt_isolation.py`
- `examples_character_assigner.py`, `examples_character_assigner_attributes.py`, `test_gramatica.py` (R3.6: dead code, se borran)

`story_analysis/`:
- `corpus_anonymize.py`, `feature_extraction.py`

`evaluation/`:
- `judge_dimensions.py` (sólo strings de claves de scoring — no se tocan)

`scripts/`:
- `verify_paso1_prompts.py`, `test_interleaving_service.py`, `generate_stories.py`, `dump_prompts.py`, `extract_features.py`, `evaluate_stories.py`

`experiments/`:
- `data.py`, `run_storygen_matrix.py`, `test_one_story.py`

## Inventario FE (9 archivos, 112 ocurrencias)

| Archivo | Ocurrencias |
|---|---|
| `frontend/src/lib/api.ts` | 15 |
| `frontend/src/pages/Requerimiento.tsx` | 41 |
| `frontend/src/pages/EvaluatorApp.tsx` | 12 |
| `frontend/src/pages/Evaluadores.tsx` | 33 |
| `frontend/src/pages/Evaluacion.tsx` | 2 |
| `frontend/src/pages/MisGeneraciones.tsx` | 6 |
| `frontend/src/pages/Home.tsx` | 1 |
| `frontend/src/components/home/HomeStats.tsx` | 1 |
| `frontend/src/lib/exportStory.ts` | 1 |

Plus `frontend/src/pages/Documentacion.tsx` (2 ocurrencias en singular).

## Acoplamiento inverso a romper (R3.4)

Imports a eliminar (`story_creator/` y `axis_of_interest/` no deben depender de `infrastructure/`):

- `story_creator/modes.py:6` — `from infrastructure.llm_client import get_client`
- `story_creator/modes.py:7` — `from infrastructure.api.global_schemas import StoryRequest`
- `axis_of_interest/utils.py` — verificar con grep al llegar a la task

Estrategia: las funciones que necesitan un LLM client lo reciben por parámetro (DI desde el caller, normalmente `StoryGenerationService`). Las que necesitan `StoryRequest` pasan a recibir los primitivos (`plot`, `genre`, `arc`, `characters`, `story_title`) directos.

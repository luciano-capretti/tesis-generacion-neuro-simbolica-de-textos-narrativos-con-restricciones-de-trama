# Spec: Evaluador público — sorteo 50/50 de modelo generador + desligar juez/features del runtime

## Objetivo

Cambiar la generación de pares del **evaluador público** (`/`, `POST /api/public/pairs`)
en dos sentidos, sin tocar el resto de la app:

1. **Sortear el modelo generador 50/50** entre un modelo OpenAI y uno Gemini, en
   runtime, al crear el par. **Un único modelo por par** (genera ambos cuentos),
   para que la comparación cross-modo (0v3 / 0v4 / 3v4) mantenga el modelo constante
   y solo varíe el modo.
2. **Desligar del runtime** el juez LaaJ y la extracción de features. Hoy ambos
   corren síncronos por cuento al generar el par y se persisten. El juez se va a
   correr **a posteriori** (con distintos modelos y N veces sobre los cuentos ya
   guardados) → no tiene sentido congelar una evaluación en tiempo de generación.

### Decisiones tomadas (resueltas con el humano)

1. **Granularidad**: un modelo por par (no independiente por cuento).
2. **Pool de prueba (defaults ahora)**: `gpt-5.4-mini` (OpenAI) + `gemini-3.5-flash`
   (Gemini). `gemini-3.1-flash` no existe en el catálogo; se usa `gemini-3.5-flash`.
3. **Pool de producción**: `gpt-5.5` + `gemini-3.5-flash`, seteado por env var en
   Railway (sin tocar código).
4. **Config por env vars** con defaults de prueba.
5. **Desligar, NO borrar**: el código del juez y de features queda intacto en sus
   módulos (lo usa requerimiento y servirá para la corrida a posteriori). Solo se
   quitan las llamadas + imports desde `pairs.py`.
6. **Features también** se desligan del runtime (mismo argumento que el juez).
7. **Fuera de alcance**: la herramienta para correr el juez a posteriori (PR aparte).
8. **Sin migración**: `StoryGeneration.generation_model` ya persiste el modelo de
   cada cuento → el modelo sorteado queda registrado sin columna nueva.

## Stack

- Backend: FastAPI + SQLAlchemy 2 (Mapped) + PostgreSQL.
- LLM: catálogo en `src/llm/models.py`; cliente vía `get_client(model)`.
- Config: `pydantic-settings` (`src/core/config.py`, singleton `settings`).
- Tests: pytest (DB ephemeral por test), monkeypatch del seam interno de generación.

## Comandos

```bash
# Compile + lint/format (override dev = bind mount, ve ediciones del host)
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
    -e PYTHONPATH=/app --entrypoint "" web sh -c "python -m py_compile <archivos> && ruff check --fix <archivos> && ruff format <archivos>"

# Tests backend
docker compose exec web pytest tests/unit/stories tests/unit/evaluation -v

# mypy canarios
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
```

## Estructura del proyecto (archivos a tocar)

```
src/
  core/config.py                              # + env vars del pool + property evaluator_public_model_pool
  domains/stories/services/story/pairs.py     # _pick_pair_model; _generate_one (sin juez/features); sorteo en generate_evaluator_pair
  api/routers/evaluator_public.py             # verificar (no pasa judge_model; sin cambios esperados)
tests/unit/stories/test_pairs.py              # stub _generate_one; 0 judge/features; test de sorteo de modelo
docs/architecture/evaluator-data.md           # nota: público ya no escribe judge_evaluations/story_features en runtime
docs/process/carry-over.md                    # entrada para la corrida del juez a posteriori (PR futuro)
```

## Estilo de código

- Pool en `Settings` (mismo estilo que el resto de env vars `evaluator_*`):

```python
# Pool 50/50 del generador del evaluador público. Defaults = set de prueba.
evaluator_public_model_openai: str = "gpt-5.4-mini"
evaluator_public_model_gemini: str = "gemini-3.5-flash"

@property
def evaluator_public_model_pool(self) -> list[str]:
    return [self.evaluator_public_model_openai, self.evaluator_public_model_gemini]
```

- Sorteo del modelo una sola vez por par; ambos lados reciben el mismo `model`.
- No introducir comentarios que describan lo obvio; mantener el porqué del sorteo único.

## Estrategia de testing

- **Helpers determinísticos** intactos (`_modes_for_pair_type`, género del override).
- **Persistencia**: tras `generate_evaluator_pair`, hay 2 `story_generations` + 1
  `story_pair`, y **0** `judge_evaluations` / `judge_dimension_scores` / `story_features`.
- **Sorteo de modelo**: ambos lados del par comparten `generation_model`, y ese
  modelo pertenece al pool. Sobre N iteraciones (sorteo real) aparecen los 2 modelos.
- **Regresión timeout**: `LLMTimeoutError` durante la generación → 504 (monkeypatch
  de `_generate_one`).
- Suite de evaluación (`tests/unit/evaluation/test_pair_*`) en verde (submit de
  scores/survey no depende del juez en runtime).

## Límites

- **Siempre**: cambios acotados al flujo público; modelo sorteado persistido en
  `generation_model`; tests + ruff + mypy canarios antes de commit; artefactos SDD
  en español.
- **Preguntar primero**: tocar `generation_service.py` / flujo logueado / batch;
  borrar código del juez o features; cambiar el contrato de `/api/public/*`.
- **Nunca**: romper requerimiento ni el código compartido del juez/features;
  `DROP`/`TRUNCATE`/`down -v` sobre la DB `tesis`; exponer modelo/modo al cliente público.

## Criterios de éxito

1. Cada par público se genera con **un** modelo del pool, sorteado 50/50, **igual en
   ambos lados**, y queda en `story_generations.generation_model`.
2. El flujo público **no** crea filas en `judge_evaluations` / `judge_dimension_scores`
   / `story_features` en runtime.
3. Requerimiento (`/api/story`) sigue corriendo juez + features igual que antes
   (código compartido intacto).
4. Modos 3/4 generan correctamente con generador Gemini (`gemini-3.5-flash`).
5. El contrato de `/api/public/pairs` no cambia (devuelve `pair_id` + 2 textos blinded).
6. Tests + ruff + mypy canarios en verde.

## Preguntas abiertas

Ninguna pendiente.

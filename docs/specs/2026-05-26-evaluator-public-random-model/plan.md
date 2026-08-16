# Plan: Evaluador público — sorteo de modelo + desligar juez/features

Ver objetivo y decisiones en [`./spec.md`](./spec.md).

## Componentes y orden de implementación

El cambio es secuencial y de bajo acoplamiento. Orden:

1. **Settings (`src/core/config.py`)** — base de la que depende el sorteo.
   - Env vars `evaluator_public_model_openai` / `evaluator_public_model_gemini` con
     defaults de prueba.
   - Property `evaluator_public_model_pool -> list[str]`.

2. **Servicio (`src/domains/stories/services/story/pairs.py`)** — el grueso.
   - Imports: agregar `from src.core.config import settings`; quitar los que quedan
     sin uso al desligar juez/features (`evaluate_generated_story_dimensions`,
     `JudgeEvaluationsRepository`, `StoryFeaturesRepository`, `extract_features_for_story`,
     `FeaturesPayload`, `JudgeEvaluationPayload`). Mantener `LLMQuotaExceededError`/
     `LLMTimeoutError` (se usan en el `except` de generación).
   - Quitar constante `EVALUATOR_PUBLIC_JUDGE_MODEL`.
   - `_pick_pair_model() -> str`: `random.choice(settings.evaluator_public_model_pool)`,
     validando contra `AVAILABLE_MODELS` (HTTP 500 con mensaje de catálogo si falta).
   - `_generate_and_judge_one` → `_generate_one`: param `model: str` (en vez de
     `judge_model`); sin bloque de juez ni de features; return sin `judge_eval`/
     `features_payload`/`judge_model`/latencias de juez/features. Mantiene el loop de
     reintento por truncado.
   - `generate_evaluator_pair`: sin param `judge_model` ni su validación; sortea
     `chosen_model = _pick_pair_model()` una vez y lo pasa a ambos `_generate_one`;
     limpia `response_a`/`response_b` (sin judge); elimina las llamadas de persistencia
     de juez y features. Quita el comentario cross-provider (ya no aplica).

3. **Router (`src/api/routers/evaluator_public.py`)** — verificación.
   - `create_pair` ya no pasa `judge_model`; confirmar que no quede referencia colgada.

4. **Tests (`tests/unit/stories/test_pairs.py`)** — ver tasks.

5. **Docs** — nota en `evaluator-data.md` + entrada de carry-over para el juez a posteriori.

## Riesgos y mitigación

- **Generar modos 3/4 con Gemini** (camino nunca ejercido en el público): verificado
  estáticamente que cada modo usa `get_client(request.model)` sin atar a OpenAI.
  Mitigación: smoke real generando pares hasta ver Gemini en modo 3 y 4.
- **Tests acoplados al seam interno** (`_generate_and_judge_one`): el rename rompe los
  monkeypatch existentes a propósito → se actualizan en el mismo PR.
- **Imports sin uso** tras desligar: ruff los detecta (F401); correr ruff antes de commit.

## Checkpoints de verificación

- Tras (1)+(2): `py_compile` + `ruff` + `mypy src/core` limpios.
- Tras (4): `pytest tests/unit/stories tests/unit/evaluation` en verde.
- Antes de commit: smoke real (sorteo ~50/50, 0 judge/features nuevos, modos 3/4 con Gemini).

## Paralelizable vs secuencial

Todo secuencial (2 depende de 1; tests dependen de 2). Docs se pueden escribir en
paralelo a los tests.

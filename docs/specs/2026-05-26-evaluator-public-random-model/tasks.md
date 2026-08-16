# Tasks: Evaluador público — sorteo de modelo + desligar juez/features

Ver [`./spec.md`](./spec.md) y [`./plan.md`](./plan.md).

- [ ] **T1 — Pool de modelos en Settings**
  - Acceptance: `settings.evaluator_public_model_pool == ["gpt-5.4-mini", "gemini-3.5-flash"]`
    con los defaults; cada modelo override-able por env var.
  - Verify: `py_compile src/core/config.py`; `mypy src/core`.
  - Files: `src/core/config.py`.

- [ ] **T2 — Helper de sorteo `_pick_pair_model`**
  - Acceptance: devuelve un modelo del pool; si el modelo elegido no está en
    `AVAILABLE_MODELS`, levanta HTTP 500 con mensaje de catálogo.
  - Verify: cubierto por T5 (test de sorteo) + `py_compile`.
  - Files: `src/domains/stories/services/story/pairs.py`.

- [ ] **T3 — `_generate_one` (desligar juez + features)**
  - Acceptance: la función recibe `model: str`, genera el cuento (con reintentos por
    truncado) y devuelve sin `judge_eval`/`features_payload`/`judge_model`. No invoca
    `evaluate_generated_story_dimensions` ni `extract_features_for_story`.
  - Verify: `py_compile`; ruff sin F401 (imports muertos eliminados).
  - Files: `src/domains/stories/services/story/pairs.py`.

- [ ] **T4 — `generate_evaluator_pair` sortea modelo + sin persistencia de juez/features**
  - Acceptance: sortea un modelo por par y lo pasa a ambos lados; persiste 2
    `story_generations` (con `generation_model`) + 1 `story_pair`; **no** persiste
    juez ni features; sin param `judge_model`.
  - Verify: T5; smoke real.
  - Files: `src/domains/stories/services/story/pairs.py`, (check) `src/api/routers/evaluator_public.py`.

- [ ] **T5 — Tests de pairs**
  - Acceptance:
    - Stub renombrado a `_generate_one` (param `model`, sin campos de juez/features).
    - Test: tras generar, **0** `JudgeEvaluation` / `JudgeDimensionScore` / `StoryFeatures`.
    - Test: ambos lados comparten `generation_model` y pertenece al pool.
    - Test: sobre N iteraciones (sorteo real) aparecen los 2 modelos del pool.
    - Test timeout actualizado al nuevo nombre `_generate_one` → 504.
    - Imports muertos del test eliminados.
  - Verify: `pytest tests/unit/stories/test_pairs.py -v` verde + suite de evaluación verde.
  - Files: `tests/unit/stories/test_pairs.py`.

- [ ] **T6 — Docs**
  - Acceptance: `evaluator-data.md` aclara que el público ya no escribe
    `judge_evaluations`/`story_features` en runtime; `carry-over.md` registra la
    corrida del juez a posteriori como trabajo futuro.
  - Verify: lectura.
  - Files: `docs/architecture/evaluator-data.md`, `docs/process/carry-over.md`.

- [ ] **T7 — Verificación final**
  - Acceptance: ruff + format limpios sobre los tocados; mypy canarios OK; suite verde;
    smoke real (sorteo ~50/50, 0 judge/features, modos 3/4 con Gemini).
  - Verify: comandos de la spec.
  - Files: —

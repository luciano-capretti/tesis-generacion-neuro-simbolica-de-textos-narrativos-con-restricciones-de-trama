# Plan — Persistir prompt ensamblado + respuesta cruda del LLM

## Mecanismo de captura

El `capture` dict (`llm_completion_out`) ya viaja como out-param desde `pairs.py` /
`generation_service.py` hasta el fondo de `modes.py`. Se reutiliza como canal:

1. **Providers** (`openai_client.py`, `gemini_client.py`): agregan `raw` =
   `model_dump(mode="json")` del objeto de respuesta del SDK a `LLMCompletion`.
   Helper `serialize_raw_response()` en `llm/base.py` (best-effort → None si falla).
2. **`client.generate_completion`**: propaga la clave `raw`.
3. **`modes.py`** (`_generate_mode_0/3/4`): tras `_store_llm_completion`, inyectan
   `system_prompt` + `user_prompt` en el capture vía `_record_prompt_artifacts`.
4. **`helpers.pop_generation_artifacts(capture)`**: saca `system_prompt`, `user_prompt`
   y `raw` del capture (mutación in-place) → así NO terminan en `llm_response_json`.
   Devuelve None si no hay nada.

## Persistencia

- **Modelo** `StoryGenerationPrompt` (satélite 1:1) + export en `models/__init__.py`.
- **Migración** `0049` (CREATE TABLE + índice; DROP en downgrade).
- **`StoryRepository.add_generation_prompt(...)`**: inserta la fila.
- **`pairs.py`**: `_generate_one` devuelve `generation_artifacts` +
  `generation_method`/`interleaving_strategy`; `generate_evaluator_pair` escribe el
  satélite por lado tras `add_generation`.
- **`generation_service.py`**: helper `_persist_generation_prompt`; pop de artefactos
  en los 3 sitios (single, multi-candidate, comparación de interleaving) y escritura
  tras el `add_generation` compartido.

## Por qué satélite y no columnas

`story_generations` es la tabla más consultada; el prompt + raw son blobs pesados de
auditoría que se leen rara vez. El satélite (igual que `story_features`) mantiene la
raíz y `llm_response_json` livianos. CASCADE: borrar la generación borra su prompt.

## Validación

- `ruff check`/`format`, `py_compile`.
- `pytest tests/unit/` completo + tests nuevos en `test_generation_prompts.py`.
- `alembic upgrade head` / `downgrade -1` roundtrip.

# Tasks — Persistir prompt ensamblado + respuesta cruda del LLM

- [x] Modelo `StoryGenerationPrompt` (satélite 1:1) en `story_models.py` + export en `models/__init__.py`.
- [x] Migración `20260604_0049_create_story_generation_prompts.py` (reversible).
- [x] Capa LLM: `raw` en `LLMCompletion` + `serialize_raw_response()` (`base.py`); poblar en `openai_client.py` y `gemini_client.py`; propagar en `client.generate_completion`.
- [x] `modes.py`: `_record_prompt_artifacts` + inyección de system/user prompt en modos 0/3/4.
- [x] `helpers.pop_generation_artifacts(capture)`.
- [x] `StoryRepository.add_generation_prompt(...)`.
- [x] `pairs.py`: capturar artefactos en `_generate_one` + escribir satélite por lado.
- [x] `generation_service.py`: `_persist_generation_prompt` + pop/escritura en los 3 sitios.
- [x] Tests `tests/unit/stories/test_generation_prompts.py` (pop helper + persistencia del par).
- [x] Doc `docs/architecture/database.md` (ER + sección de la tabla).
- [x] Validación: ruff + suite completa (599+ passed) + migración upgrade/downgrade.

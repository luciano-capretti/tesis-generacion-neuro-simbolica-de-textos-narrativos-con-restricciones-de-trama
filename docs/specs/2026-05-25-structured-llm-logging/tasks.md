# Tasks: Logging estructurado de los clientes LLM

Derivado del [plan](./plan.md). Orden por dependencia. Cada tarea es chica y verificable.

---

- [ ] **T1 — `Settings.log_level`**
  - Agregar `log_level: str | None = Field(default=None, validation_alias=AliasChoices("LOG_LEVEL"))` en la sección "App / entorno" de `src/core/config.py`.
  - Acceptance: `Settings().log_level is None` por default; con env `LOG_LEVEL=DEBUG` toma `"DEBUG"`.
  - Verify: `docker compose exec web mypy --config-file mypy.ini src/core` limpio; `docker compose exec -e PYTHONPATH=/app web python -c "from src.core.config import settings; print(settings.log_level)"`.
  - Files: `src/core/config.py`.

- [ ] **T2 — `setup_logging()` lee `settings.log_level`**
  - En `src/core/logging.py`, que `setup_logging(level=None)` use `settings.log_level` como fallback antes del default dev/prod: `_resolve_level(level if level is not None else settings.log_level)`. No tocar `_LOG_FORMAT`/`_DATE_FORMAT` ni `_resolve_level`.
  - Acceptance: sin `LOG_LEVEL` → INFO en dev / WARNING en prod; con `LOG_LEVEL=DEBUG` → DEBUG; nivel inválido → warn + INFO (comportamiento ya existente).
  - Verify: `mypy src/core` limpio; cubierto por el test de T6.
  - Files: `src/core/logging.py`.

- [ ] **T3 — Wiring en `create_app()`**
  - Llamar `setup_logging()` como primera línea de `create_app()` en `src/api/app_factory.py` (import incluido).
  - Acceptance: al arrancar, los logs salen con formato `fecha [NIVEL] modulo: mensaje`; la app levanta sin romper.
  - Verify: `docker compose up` (o restart del web) y mirar la terminal; `mypy src/core` no aplica (app_factory no es canario, igual no debe romper py_compile).
  - Files: `src/api/app_factory.py`.

- [ ] **T4 — Logging en el facade `ClientLLM`**
  - En `src/llm/client.py`: `logger`, `import time`, `_PROVIDER_LABEL`, helpers `_log_prompt_debug(messages)` (solo dump a DEBUG, gateado) y `_log_ok(res, elapsed)` (UNA línea INFO `[Label] {model} · ok · …`). Envolver la llamada al provider con `perf_counter` + try/except: en except, una línea `[Label] {model} · error · {s}s · {tipo}` y `raise`. Aplicar en `generate` y `generate_completion` vía `_generate_logged`.
  - Acceptance: una llamada exitosa emite **una sola** línea INFO (ok, sin el prompt); en DEBUG emite además el dump; un fallo emite la línea de error y propaga la excepción.
  - Verify: `mypy --config-file mypy.ini src/llm` limpio; cubierto por T6.
  - Files: `src/llm/client.py`.

- [ ] **T5 — Borrar los `print()` de los providers**
  - Quitar el bloque `print()` de dump en `src/llm/openai_client.py` y los 2 `print()` de config/longitud en `src/llm/gemini_client.py`. No agregar logging propio (single source en el facade).
  - Acceptance: `grep -rn "print(" src/llm/*.py` → 0 (excluye `grammar.py`, que está en otro paquete y bajo `__main__`).
  - Verify: grep; `mypy src/llm` limpio; `py_compile` de ambos.
  - Files: `src/llm/openai_client.py`, `src/llm/gemini_client.py`.

- [ ] **T6 — Tests**
  - `tests/unit/core/test_logging.py`: resolución de nivel (default dev=INFO; `LOG_LEVEL=DEBUG`→DEBUG; inválido→INFO), idempotencia de `setup_logging`. Restaurar el estado del root logger al terminar (fixture).
  - `tests/unit/llm/` (archivo nuevo o existente): instanciar `ClientLLM` con un `provider_impl` fake/mock; con `caplog.set_level(INFO, logger="src.llm.client")` aparece request+response y NO el dump; con DEBUG aparece el dump; en error aparece `[...] error` y se propaga la excepción.
  - Acceptance: tests nuevos verdes; no se rompen los 12 de `tests/unit/llm`.
  - Verify: `docker compose exec -e PYTHONPATH=/app web pytest tests/unit/llm tests/unit/core -v`.
  - Files: `tests/unit/core/test_logging.py` (nuevo), `tests/unit/llm/test_client_logging.py` (nuevo) (+ `__init__.py` si hace falta para discovery).

- [ ] **T7 — Verificación integral + smoke**
  - `mypy --config-file mypy.ini src/llm src/core` limpio; `ruff check` + `ruff format` sobre los archivos tocados; `pytest tests/unit/llm tests/unit/core` verde. Smoke en `docker compose up`: generar un cuento y confirmar en la terminal líneas concisas request/response con cabezal `[Provider]`, sin el muro del prompt; `LOG_LEVEL=DEBUG` revela el prompt; verificar que los access logs de uvicorn siguen apareciendo.
  - Acceptance: todos los checks verdes; smoke OK; 0 `print(` en `src/llm`.
  - Verify: comandos de arriba + observación de la terminal.
  - Files: (verificación; sin cambios de código salvo fixes que surjan).

---

## Commit final

Un solo commit con código (`config.py`, `logging.py`, `app_factory.py`, `client.py`, `openai_client.py`, `gemini_client.py`, tests) + spec/plan/tasks. Conventional Commits (`chore` o `refactor` — logging interno, sin cambio de comportamiento para el usuario final), sin `Co-Authored-By`, author `lucho.capretti@gmail.com`. Referenciar el spec en el PR.

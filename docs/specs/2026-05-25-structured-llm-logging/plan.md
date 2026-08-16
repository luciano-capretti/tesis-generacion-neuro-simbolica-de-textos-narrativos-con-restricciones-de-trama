# Plan: Logging estructurado de los clientes LLM

Plan técnico para la [spec](./spec.md). Orden por dependencia: primero la config (nivel) y el wiring (que hacen visibles los logs), después el facade (donde viven los logs lindos), después limpiar los providers, después tests.

## Componentes y dependencias

```
Settings.log_level (config.py)
        │
        ▼
setup_logging() lee settings.log_level (core/logging.py)
        │
        ▼
create_app() llama setup_logging() (api/app_factory.py)

ClientLLM facade (llm/client.py): logs request/response/error  ── independiente del wiring (se puede codear aparte;
        │                                                          su visibilidad depende del wiring de arriba)
        ▼
openai_client.py / gemini_client.py: se borran los print()
```

## Diseño por componente

### 1. `Settings.log_level` (`src/core/config.py`)

Campo nuevo en la sección "App / entorno":
```python
log_level: str | None = Field(default=None, validation_alias=AliasChoices("LOG_LEVEL"))
```
`None` = sin override (usa el default dev/prod). Acepta `"DEBUG"`, `"INFO"`, etc. (case-insensitive lo resuelve `_resolve_level`).

### 2. `setup_logging()` (`src/core/logging.py`)

Que el default salga de `settings.log_level` cuando no se pasa `level` explícito:
```python
def setup_logging(level: int | str | None = None) -> None:
    resolved_level = _resolve_level(level if level is not None else settings.log_level)
    ...
```
`_resolve_level` ya maneja `str` (nombre de nivel), `None` (dev INFO/prod WARNING) y nivel inválido (warn + INFO). No se toca el formato canónico (`_LOG_FORMAT`/`_DATE_FORMAT`).

### 3. Wiring en `create_app()` (`src/api/app_factory.py`)

Primera línea de `create_app()`, antes de instanciar `FastAPI`:
```python
def create_app() -> FastAPI:
    setup_logging()
    app = FastAPI(...)
```
Idempotente (reemplaza handlers). Corre una vez por worker bajo uvicorn `--factory`.

### 4. Facade `ClientLLM` (`src/llm/client.py`) — el corazón

- `import logging`, `import time`; `logger = logging.getLogger(__name__)`.
- Mapa de etiquetas: `_PROVIDER_LABEL = {"openai": "OpenAI", "gemini": "Gemini", "local": "Local"}`.
- `_log_prompt_debug(messages)`: SOLO el dump literal a DEBUG, gateado por `isEnabledFor(DEBUG)`. No emite nada en INFO.
- `_log_ok(res, elapsed)`: UNA línea INFO `[Label] {model} · ok · {tot} tok · finish={fr} · {elapsed:.1f}s` (tokens/finish del dict res; `?` si vienen None).
- Manejo de error: envolver la llamada al provider en try/except; en except, una línea `logger.warning("[%s] %s · error · %.1fs · %s", ...)` y `raise` (no se traga).
- Medir latencia con `time.perf_counter()` alrededor de `provider_impl.generate(...)`.
- Aplica a **ambos** métodos (`generate` y `generate_completion`) vía `_generate_logged`. `generate()` captura el `res` completo y devuelve `res["text"] or ""`.
- **Una sola línea por llamada** (decisión del usuario en IMPLEMENT): nada de línea de "request" separada.

### 5. Providers (`openai_client.py`, `gemini_client.py`)

Borrar los bloques `print()` de dump/config. El facade ya cubre el logging (single source). No agregar logging propio en los providers (evita la duplicación que existe hoy).

## Orden de implementación

1. **`Settings.log_level`** — campo nuevo.
2. **`setup_logging()`** — leer `settings.log_level`.
3. **`create_app()`** — llamar `setup_logging()`.
4. **Facade `client.py`** — logs request/response/error + latencia.
5. **Providers** — borrar los `print()`.
6. **Tests** — `tests/unit/core/test_logging.py` + logging del facade en `tests/unit/llm/`.
7. **Verificación** — mypy strict + ruff + pytest + smoke en docker.

Pasos 1→3 son una cadena (config→nivel→wiring). 4 y 5 son independientes entre sí.

## Riesgos y mitigación

- **Wiring cambia el formato de TODOS los logs de la app + posible choque con uvicorn.** `setup_logging` reemplaza los handlers del root; `uvicorn.access` tiene su propio logger y sigue. *Mitigación:* smoke en `docker compose up` — la app levanta, los logs salen con el formato canónico, y los access logs de uvicorn siguen apareciendo.
- **Doble logging si queda algún `print` en providers.** *Mitigación:* grep `print(` en `src/llm` → 0 en el path de la app.
- **caplog en tests vs `setup_logging` reemplazando handlers.** *Mitigación:* los tests del facade instancian `ClientLLM` directo (no pasan por `create_app`) y usan `caplog.set_level(logging.INFO/DEBUG, logger="src.llm.client")`; los tests de `setup_logging` lo ejercen aislado y restauran el estado del root logger al terminar (fixture).
- **`generate()` necesita el `res` para loguear response.** *Mitigación:* capturar `res` y devolver `res["text"] or ""` (mismo comportamiento observable).
- **mypy strict** (`src/llm`, `src/core`). *Mitigación:* tipar helpers (`list[ChatMessage]`, `float`), `log_level: str | None`. Correr mypy en cada checkpoint.
- **Latencia/tokens None.** El dict `res` puede traer `total_tokens=None` / `finish_reason=None`. *Mitigación:* formatear con fallback (`tok=?`, `finish=?`).

## Checkpoints de verificación

- **Tras 1–3**: `docker compose up` levanta; en la terminal se ve `fecha [NIVEL] modulo: mensaje`; no rompe el arranque. `mypy src/core` limpio.
- **Tras 4**: test unit del facade — con INFO sale request+response y NO el dump; con DEBUG sale el dump; en error sale la línea `[Provider] error` y la excepción se propaga.
- **Tras 5**: grep `print(` en `src/llm/*.py` → 0.
- **Final**: `mypy --config-file mypy.ini src/llm src/core` limpio; `ruff check` limpio; `pytest tests/unit/llm tests/unit/core` verde; smoke manual en docker generando un cuento (líneas concisas, sin muro; `LOG_LEVEL=DEBUG` revela el prompt).

## Fuera de alcance

- Reescribir los logs de otros dominios (admin, stories, auth) — el wiring los hace visibles con el formato canónico "gratis", pero no se tocan sus mensajes en este PR.
- Cambiar el formato canónico `_LOG_FORMAT` / `_DATE_FORMAT`.
- Agregar dependencias.

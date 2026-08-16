# Spec: Logging estructurado y prolijo de los clientes LLM

## Objetivo

Hoy los clientes LLM ensucian la terminal: en cada llamada se imprime (con `print()`) el **prompt literal completo, incluido el cuento entero**, y encima **duplicado** (el facade `ClientLLM` y el provider `OpenAIProvider`/`GeminiProvider` lo dumpean por separado). El resultado es un muro de texto por request que tapa todo lo demás.

Queremos dos cosas, no una:
1. **Sacar el ruido**: el dump gigante del prompt+cuento deja de aparecer en operación normal.
2. **Logs lindos y ordenados**: que cada llamada deje **una sola línea concisa, visible y con cabezal** (`[Gemini]` / `[OpenAI]` / `[Local]`) que diga si funcionó o falló — sin mostrar lo que se mandó ni lo que respondió.

**Decisiones tomadas (confirmadas con el usuario):**
- Se **cablea `setup_logging()` global** (ya existe en `src/core/logging.py`, nunca se invocaba): dev=INFO, prod=WARNING. Esto hace visibles los `logger.info(...)` y aplica el formato canónico `fecha [NIVEL] modulo: mensaje` a toda la app.
- **INFO** = **UNA sola línea por llamada** con el resultado (`ok`/`error`, tokens, finish_reason, latencia). Sin línea de "request" y sin mostrar el prompt ni la respuesta literal. **DEBUG** = el prompt literal completo (oculto salvo `LOG_LEVEL=DEBUG`). _(Ajuste durante IMPLEMENT: inicialmente se eligió request+response (2 líneas); el usuario, al ver el ruido, pidió explícitamente una sola línea concisa que diga si funcionó/falló — ver notas.md.)_
- **Estilo**: prefijo por línea entre corchetes (`[Gemini] gpt-… · ok · …`), integrado al formato canónico del logger.
- **Errores** (Q3): cuando la llamada falla (timeout/excepción), una línea `[Provider] error · model=… · {latencia}s · {tipo}` con el mismo estilo, y la excepción se re-levanta (no se traga).
- **`LOG_LEVEL`** (Q1): campo nuevo `log_level` en `Settings` (lee env `LOG_LEVEL`). `setup_logging()` lo usa; si está vacío, dev=INFO / prod=WARNING.
- **Prod** (Q2): default WARNING → las líneas INFO de LLM no se ven en prod salvo `LOG_LEVEL=INFO`. Aceptado: el piloto se mira en dev.
- **Formato lindo + colores** (pedido en IMPLEMENT): timestamp `[fecha][hora]` (ej. `[2026-05-25][04:48:30]`) atenuado, nivel entre `[ ]` coloreado por severidad (INFO verde, WARNING amarillo, ERROR rojo, DEBUG cyan), módulo atenuado. Color on en development / off en production; override con env `LOG_COLOR`. En prod (o `LOG_COLOR=false`) se usa el formato plano sin ANSI (apto agregadores).
- **Migraciones (alembic) unificadas** (pedido en IMPLEMENT): `alembic/env.py` llama `setup_logging()` en vez del `fileConfig` de `alembic.ini`, así las líneas de migración (que corren en el proceso `alembic upgrade head` del `CMD`, aparte de uvicorn) salen con el mismo formato/colores. Los logs de **PostgreSQL** (`tesis_db`) NO se tocan: los emite el binario de Postgres (otro proceso), no son reformateables — se ven solo si tail-eás el servicio `db`.
- **Endpoints (uvicorn.access) unificados y coloreados por método** (pedido en IMPLEMENT): los loggers de uvicorn se traen bajo el root (mismo formato) y las líneas de acceso se renderean `[fecha][hora] [MÉTODO] status /path` sin IP, coloreadas por método HTTP (GET verde, POST azul, PUT/PATCH amarillo, DELETE rojo, OPTIONS/HEAD gris) y por status (2xx verde, 3xx cyan, 4xx amarillo, 5xx rojo). `httpx`/`google_genai` quedan en INFO (no se silencian, decisión del usuario).

**Usuario**: el tesista, mirando la terminal de `docker compose` mientras genera/evalúa cuentos. Quiere entender de un vistazo qué se está llamando y cómo respondió, sin el muro de texto.

## Supuestos

1. El único ruido relevante son los `print()` de los 3 clientes LLM (`client.py`, `openai_client.py`, `gemini_client.py`). Los `print()` de `grammar.py` quedan: están bajo `if __name__ == "__main__"` (runner de ejemplos, no corre en la app).
2. El punto único de paso de toda generación es el facade `ClientLLM.generate()` / `generate_completion()` → ahí se centraliza el logging (evita la duplicación que existe hoy). Los dumps en los providers se eliminan.
3. `setup_logging()` se invoca una vez al construir la app (`create_app()`), antes de servir. Bajo uvicorn (`src.main:create_app --factory`) corre una vez por worker.
4. El nivel se resuelve: `LOG_LEVEL` (env) si está; si no, dev=INFO / prod=WARNING (vía `settings.is_production`). Setear `LOG_LEVEL=DEBUG` revela el prompt literal.
5. No se loguean secretos: nunca api_key ni headers de auth. El system_prompt/rúbrica y el cuento solo aparecen en DEBUG.
6. `src/llm` y `src/core` están bajo mypy strict (canarios) → el código nuevo debe pasar strict.

## Stack

- Python 3.12 + FastAPI, backend bajo `src/` (sin cambios de framework).
- `logging` de stdlib (sin libs nuevas). `src/core/logging.py` ya define `setup_logging()` + formato canónico.
- Clientes: `google-genai` (Gemini), `openai` (OpenAI/local).

## Comandos

```bash
# Validación de sintaxis
docker compose exec -e PYTHONPATH=/app web python -m py_compile <archivo.py>

# Lint + format
docker compose exec web ruff check src/llm src/core/logging.py src/api/app_factory.py
docker compose exec web ruff format src/llm src/core/logging.py src/api/app_factory.py

# mypy strict (canarios src/llm + src/core)
docker compose exec web mypy --config-file mypy.ini src/llm src/core

# Tests
docker compose exec -e PYTHONPATH=/app web pytest tests/unit/llm/ -v
docker compose exec -e PYTHONPATH=/app web pytest tests/unit/core/ -v   # si hay tests de logging

# Smoke manual: levantar y mirar la terminal al generar un cuento
docker compose up
```

## Estructura del proyecto

```
src/
  core/
    logging.py            → setup_logging() (ya existe; se ajusta para leer LOG_LEVEL) + formato canónico
    config.py             → Settings (is_production, y LOG_LEVEL si hace falta agregarlo)
  api/
    app_factory.py        → create_app(): se agrega la llamada a setup_logging()
  llm/
    client.py             → facade ClientLLM: centraliza el logging request/response (INFO) + dump (DEBUG)
    openai_client.py      → se elimina el print() de dump
    gemini_client.py      → se elimina el print() de config/longitud
    base.py               → ChatMessage / build_messages (sin cambios, se reusa el tipo)
tests/unit/
  llm/                    → tests de logging del facade (caplog: INFO vs DEBUG)
  core/                   → tests de setup_logging (si aplica)
docs/specs/2026-05-25-structured-llm-logging/
  spec.md / plan.md / tasks.md (+ notas.md)
```

## Estilo de código

Línea de log objetivo — UNA por llamada (con el formato canónico ya aplicado por `setup_logging`):

```
14:03:09 [INFO]  src.llm.client: [OpenAI] gpt-5.4-mini · ok · 512 tok · finish=STOP · 8.1s
14:03:09 [WARNING] src.llm.client: [Gemini] gemini-3.1-pro-preview · error · 8.1s · LLMTimeoutError
```

Patrón en el facade (logger del módulo, prefijo provider-aware, una línea ok/error, dump solo DEBUG):

```python
logger = logging.getLogger(__name__)
_PROVIDER_LABEL = {"openai": "OpenAI", "gemini": "Gemini", "local": "Local"}

def _log_ok(self, res: LLMCompletion, elapsed: float) -> None:
    logger.info(
        "[%s] %s · ok · %s tok · finish=%s · %.1fs",
        self._label, self.model,
        res.get("total_tokens") if res.get("total_tokens") is not None else "?",
        res.get("finish_reason") if res.get("finish_reason") is not None else "?",
        elapsed,
    )

def _log_prompt_debug(self, messages: list[ChatMessage]) -> None:
    if logger.isEnabledFor(logging.DEBUG):  # guard: no construir el cuento entero si no se va a emitir
        dump = "\n".join(f"--- {m['role']} ---\n{m['content']}" for m in messages)
        logger.debug("[%s] prompt literal:\n%s", self._label, dump)
```

Convenciones:
- `logger.info`/`debug` con args `%s` (lazy formatting), nunca f-strings que arman el string siempre.
- El dump pesado va detrás de `logger.isEnabledFor(logging.DEBUG)`.
- Prefijo entre corchetes provider-aware. Una línea al pedir, una al responder.
- Nada de `print()` en el path de la app. Comentarios solo donde el porqué no es obvio.

## Estrategia de testing

- **Unit (caplog)**: con `caplog.set_level(logging.INFO)` la generación emite la línea de request y la de response, y **no** el prompt literal; con `caplog.set_level(logging.DEBUG)` aparece el dump. El `mock_llm_client` global no aplica acá (testeamos `ClientLLM` con un provider fake inyectado o mockeando `provider_impl`).
- **setup_logging**: si `src/core` ya tiene tests de logging, extender para cubrir la resolución de `LOG_LEVEL`. Idempotencia ya contemplada en la función.
- **Regresión**: `pytest tests/unit/llm/` sigue verde (los 12 actuales).
- **Guard anti-print**: test (o check de grep en CI/manual) que no haya `print(` en `src/llm/*.py`.
- **Smoke manual**: `docker compose up`, generar un cuento, confirmar en la terminal: líneas concisas request/response, sin el muro del prompt; `LOG_LEVEL=DEBUG` lo revela.

## Límites

- **Siempre:**
  - Centralizar el logging en el facade; eliminar la duplicación de los providers.
  - INFO conciso / DEBUG el dump; dump gateado por `isEnabledFor`.
  - Pasar mypy strict (`src/llm`, `src/core`) + ruff limpio.
  - Conventional commits, sin `Co-Authored-By` (ver [[feedback-commits]]), author `lucho.capretti@gmail.com` (ver [[feedback-git-author]]).
- **Preguntar primero:**
  - Cambiar el formato canónico de `_LOG_FORMAT` / `_DATE_FORMAT` existente.
  - Tocar logging fuera de los clientes LLM + el wiring (ej. reescribir logs de otros dominios).
  - Agregar dependencias.
- **Nunca:**
  - Loguear api_keys, tokens de auth o secretos.
  - Dejar `print()` en el path de la app.
  - Romper los `logger.exception(...)` estructurados existentes.
  - Tocar la DB / backend de negocio.

## Criterios de éxito

1. En operación normal (dev, sin `LOG_LEVEL`), generar un cuento **no** imprime el prompt ni el cuento completos; imprime **una sola línea** concisa por llamada con cabezal `[Provider]` y resultado (`ok`/`error`).
2. `LOG_LEVEL=DEBUG` revela el prompt literal (una sola vez por llamada, sin duplicación).
3. `create_app()` invoca `setup_logging()`; los `logger.info` de la app se ven con formato `fecha [NIVEL] modulo: mensaje`.
4. Cero `print(` en `src/llm/*.py` (el path de la app).
5. mypy strict limpio en `src/llm` y `src/core`; ruff limpio; `pytest tests/unit/llm` verde + tests nuevos de logging verdes.
6. No se loguea ningún secreto.
7. Spec/plan/tasks commiteados y referenciados en el PR.

## Preguntas abiertas

Todas resueltas con el usuario:
- **Q1 (resuelta).** `LOG_LEVEL` como campo `log_level` en `Settings`.
- **Q2 (resuelta).** Sí: prod queda en WARNING por default; para ver INFO en prod, `LOG_LEVEL=INFO`.
- **Q3 (resuelta).** Sí: se agrega línea de log de error con estilo `[Provider] error · …` (re-levantando la excepción).

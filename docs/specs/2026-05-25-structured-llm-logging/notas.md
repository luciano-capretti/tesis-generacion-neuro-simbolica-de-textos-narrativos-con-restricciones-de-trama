# Notas de implementación

## Cambio de decisión: de 2 líneas (request+response) a 1 línea (ok/error)

En SPECIFY se eligió (vía AskUserQuestion) "request + response concisos en INFO". Durante IMPLEMENT, al ver el container todavía escupiendo el dump viejo, el usuario aclaró el objetivo real:

> "no quiero ver lo que le mandé al LLM ni lo que me respondió... solamente quiero saber si me respondió, una línea nada más... cortitos de una línea, concisos, diciendo que funcionó/falló, algo estándar y lindo."

Se ajustó a **una sola línea por llamada**:
- Éxito (INFO): `[OpenAI] gpt-5.4-mini · ok · 512 tok · finish=STOP · 8.1s`
- Error (WARNING): `[Gemini] gemini-3.1-pro-preview · error · 8.1s · LLMTimeoutError`
- Se eliminó la línea de "request" (no mostrar lo que se manda).
- El prompt literal sigue solo en DEBUG (`LOG_LEVEL=DEBUG`), gateado por `isEnabledFor`.

Helpers en `client.py`: `_log_prompt_debug` (solo DEBUG), `_log_ok`, `_log_error`. Single source en el facade; los providers no loguean.

## Por qué el usuario seguía viendo el dump viejo

El container `web` corría la copia de la **imagen** (sin bind mount, sin rebuild), así que ejecutaba los `print()` viejos aunque el código ya estuviera cambiado y commiteado en la rama. Se resolvió con `docker compose up --build -d web` (rebuild en modo normal, sin `--reload`/watchfiles).

**Aprendizaje operativo**: el `docker compose -f ... -f docker-compose.dev.yml up` (override de dev) activa `uvicorn --reload`, que usa `watchfiles` y loguea `N changes detected` constantemente. Para correr tests con el código del host sin ese ruido, usar el one-off `run --rm --entrypoint "" web ...` (bind-mount, sin server de reload). El modo normal (`docker compose up`) no tiene watchfiles.

## Formato lindo + colores (pedido en IMPLEMENT)

El usuario pidió timestamp entre `[ ]` y colores para mayor claridad. Se agregó:
- `_LOG_FORMAT` plano ahora con timestamp y nivel entre `[ ]`.
- `_ColorFormatter` (ANSI): `[timestamp]` atenuado, `[NIVEL]` coloreado por severidad (INFO verde / WARNING amarillo / ERROR rojo / DEBUG cyan), módulo atenuado.
- Setting `log_color` (env `LOG_COLOR`): None → color on en development, off en production. En prod o sin color se usa el formato plano (sin ANSI, apto para agregadores).
- Los colores ANSI se renderizan en la terminal de `docker compose` aunque stdout no sea TTY (docker no los strippea).

Ej. (en consola se ve coloreado):
`[2026-05-25 04:41:38] [INFO] src.llm.client: [OpenAI] gpt-5.4-mini · ok · 512 tok · finish=STOP · 8.1s`

## Endpoints coloreados por método + timestamp [fecha][hora] (pedido en IMPLEMENT)

El usuario quiso diferenciar visualmente los logs de endpoints (estaban "mezclados": uvicorn usaba su formato suelto `INFO: ... "GET ..." 200` sin timestamp). Se agregó:
- `setup_logging()` trae los loggers de uvicorn (`uvicorn`, `uvicorn.error`, `uvicorn.access`) bajo el root (les limpia los handlers + `propagate=True`), así pasan por el `_ColorFormatter`.
- `_ColorFormatter` detecta `uvicorn.access` y parsea el mensaje crudo (`_ACCESS_RE`); renderea `[fecha][hora] [MÉTODO] status /path` (sin IP, layout elegido por el usuario), coloreado por método (`_METHOD_COLORS`) y status (`_status_color`).
- Timestamp dividido en `[fecha][hora]` via el truco de meter `][` literal en `_DATE_FORMAT`.
- Decisión del usuario: NO silenciar `httpx`/`google_genai` (quedan en INFO).

Antes de implementar se mostró el formato y se confirmó (layout sin IP). Tests nuevos: `_ColorFormatter` con record de `uvicorn.access` (color por método, sin IP, sin nivel) y el split de fecha/hora.

## Migraciones (alembic) unificadas; Postgres queda como está (IMPLEMENT)

- `alembic/env.py`: se reemplazó `fileConfig(config.config_file_name)` por `setup_logging()`. Las migraciones corren en un proceso aparte (`CMD: alembic upgrade head && exec uvicorn ...`), por eso no las cubría el wiring de `create_app`. Ahora salen con `[fecha][hora] [NIVEL] alembic...:` coloreado.
- No rompe el fixture de tests (que corre `alembic upgrade head` por DB ephemeral): `tests/unit/auth` (DB-backed) + `tests/unit/core` pasan. `setup_logging` es idempotente y pytest recompone su caplog por test.
- **Postgres** (`tesis_db | ... LOG: ...`): NO se toca — lo emite el binario de Postgres (otro proceso, no Python). El usuario eligió dejarlo; si molesta, se ve solo `web` con `docker compose logs -f web`.

## Review del PR (aplicado)

- **#1 — piso para libs ruidosas:** `setup_logging` ahora pinea `httpx`/`httpcore`/`openai`/`google_genai` a INFO y `sqlalchemy.engine` a WARNING. Antes heredaban del root: con `LOG_LEVEL=DEBUG` (el camino para ver el prompt) cascadeaban a DEBUG y httpx/httpcore logueaban headers/cuerpos → ruido + posible re-exposición del payload. Ahora "quedan en INFO" es garantía, no coincidencia. (Cierra también el chequeo #4b: sqlalchemy WARN restaura lo que tenía el `alembic.ini` que reemplazamos.)
- **#4d — test de unificación de uvicorn:** test que, partiendo de un handler propio + `propagate=False`, verifica que tras `setup_logging` los loggers de uvicorn quedan sin handlers y propagando. Blinda la parte más frágil ante upgrades de uvicorn.
- **#4a — drift de formatos:** comentario en `_LOG_FORMAT` avisando que `_ColorFormatter` replica el mismo orden de campos a mano.
- **#4c — literales de color duplicados:** paleta ANSI en constantes nombradas (`_GREEN`, `_RED`, ...) reusadas por `_LEVEL_COLORS`, `_METHOD_COLORS` y `_status_color`.
- **#2 — NO aplicado (isatty):** bajo docker el stdout del proceso no es TTY aunque los colores se rendericen en la terminal; agregar `isatty()` apagaría el color en `docker compose up`. El caso de captura/redirect ya lo cubre `LOG_COLOR=false`.
- **#3 — verificado, sin cambios:** `generation_service.py`/`pairs.py` ya hacen `logger.exception(...)` con traceback en sus `except`, así que el stack del fallo se preserva upstream.

## Verificación

- `ruff format` + `mypy --config-file mypy.ini src/llm src/core` (strict) limpio.
- `ruff check` limpio.
- `pytest tests/unit/llm tests/unit/core` → 24 verde.
- Smoke de formato (setup_logging aplicado): la línea sale como `fecha [INFO] src.llm.client: [Provider] modelo · ok · …`; el dump no aparece en INFO. uvicorn access logs siguen funcionando.

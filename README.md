# Generación neuro-simbólica de textos narrativos con restricciones de trama

Repositorio de la tesis de María Sofía Camacho, Luciano Capretti y Juan Pablo Conde, bajo la tutoría de Santiago Góngora y Luis Chiruzzo — Facultad de Ingeniería, Universidad de la República (UdelaR), 2026. El artefacto de software es **Taller de cuentos**: una aplicación para generar y evaluar relatos con modelos de lenguaje — **API en FastAPI** y **interfaz en React** (TypeScript, Vite). El backend expone rutas bajo `/api/*` y, en despliegue o con Docker, sirve también el build estático del frontend desde `frontend/dist`.

## Qué hace

La generación combina un componente **simbólico** — gramáticas formales de trama organizadas en AOIs (*Axis of Interest*) que imponen restricciones estructurales al relato — con un componente **neuronal**: el LLM que redacta el texto. La app implementa cinco **modos de generación** (0 a 4) que gradúan cuánta estructura simbólica recibe el modelo, desde el modo 0 (prompt directo, sin restricciones) hasta los modos de composición guiada por ejes y atributos. El stack neuro-simbólico completo está descripto en [docs/architecture/aoi-grammar-system.md](docs/architecture/aoi-grammar-system.md).

La evaluación es doble: **humana** (un piloto público donde evaluadores puntúan pares de cuentos con una rúbrica de 5 dimensiones) y **automática** con un juez LLM (*LLM-as-a-Judge*) que aplica la misma rúbrica, para correlacionar ambos criterios. El diseño experimental vive en [docs/research/experiments.md](docs/research/experiments.md).

Toda la documentación del proyecto está indexada en [docs/README.md](docs/README.md).

## Requisitos

| Entorno | Versión |
|--------|---------|
| Python | 3.11+ (recomendado; coincide con el [Dockerfile](Dockerfile)) |
| Node.js | 20.19+ (para el frontend; ver `engines` en [frontend/package.json](frontend/package.json)) |

## Estructura principal

- [src/api/](src/api/) — FastAPI: fábrica de app, routers, middleware. Entrypoint: `src.main:create_app --factory` para Uvicorn.
- [src/domains/](src/domains/) — dominios (`auth/`, `stories/`, `evaluation/`, `admin/`): servicios + repositories + schemas por dominio.
- [src/story_engine/](src/story_engine/) — narrativa pura sin FastAPI/DB (`modes/` 0..4 y `aois/` con grammar + text generator + prompts).
- [src/llm/](src/llm/) — clientes LLM (OpenAI, Gemini, local) + factory + registry.
- [src/core/](src/core/) — cross-cutting: config (Settings), errors (DomainError), logging, db/, security/.
- [frontend/](frontend/) — SPA React (Vite); en desarrollo corre en el puerto **5173** y proxifica `/api` al backend en **8000**.
- [tools/cli/](tools/cli/) — utilidades CLI (generación, evaluación, features) + smokes bash (`test-admin-roles/`, `test-hardening/`).
- [tools/experiments/](tools/experiments/) — scripts batch de la matriz de experimentos.
- [tools/corpus_prep/](tools/corpus_prep/) — scripts históricos de preparación del corpus.
- [corpus/](corpus/) — textos de cuentos de referencia (short-tales).

## Base de datos (PostgreSQL)

La aplicación usa **PostgreSQL** para usuarios, sesiones, generaciones, documentos de historia, auditoría de requests, etc.

| Dónde corre | Descripción |
|-------------|-------------|
| **Docker Compose** | Servicio **`db`** ([docker-compose.yml](docker-compose.yml)): imagen `postgres:18-alpine` (igualada al server de Railway), contenedor típico `tesis_db`. Los datos persisten en el volumen Docker **`tesis_pgdata`** (no en `./data`; eso es solo artefactos txt/json del pipeline LLM). |
| **Puerto en el host** | Por defecto **`5432`** (`POSTGRES_PORT` en `.env` si querés otro, p. ej. si ya tenés Postgres local). |
| **Red interna Compose** | Desde el contenedor **`web`**, el host de la base es el nombre del servicio: **`db`**, puerto **5432**. La URL por defecto que recibe `web` es `postgresql+psycopg://tesis:tesis@db:5432/tesis`. |
| **Sin Docker (solo Python)** | Postgres tiene que estar accesible en tu máquina; en `.env` usá **`localhost`** en `DATABASE_URL` (ver [.env.example](.env.example)). |

Al arrancar el contenedor **`web`**, el [Dockerfile](Dockerfile) ejecuta **`alembic upgrade head`** antes de Uvicorn, así la base queda al día con las migraciones.

## Configuración

1. Copiá el ejemplo de variables:

   ```bash
   cp .env.example .env
   ```

2. Completá al menos:
   - **`DATABASE_URL`**: debe apuntar al Postgres correcto (host `db` dentro de Compose, `localhost` desde tu PC si corrés Alembic/Uvicorn fuera de Docker).
   - **Claves LLM** que uses (`OPENAI_API_KEY`, `GOOGLE_API_KEY` / Gemini, etc.; ver [src/llm/factory.py](src/llm/factory.py)).
   - Para **producción o piloto con evaluadores** (HTTPS): **`COOKIE_SECURE=true`**, **`SESSION_PEPPER`** largo y aleatorio (no commitear el valor real), y credenciales Postgres fuertes (`POSTGRES_PASSWORD`, y la misma contraseña reflejada en `DATABASE_URL`).

3. Docker Compose carga **`.env`** desde esta carpeta (`env_file` en [docker-compose.yml](docker-compose.yml)). Si no existe, creá uno o copiá desde `.env.example`.

### Variables útiles (referencia rápida)

| Variable | Rol |
|----------|-----|
| `DATABASE_URL` | Conexión SQLAlchemy/psycopg3, p. ej. `postgresql+psycopg://USER:PASS@HOST:5432/DBNAME` |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Usuario del servicio `db` en Compose (deben coincidir con lo que pongas en `DATABASE_URL` para `web`) |
| `POSTGRES_PORT` | Puerto publicado del Postgres en el host (default 5432) |
| `SESSION_PEPPER` | Secreto para hashear tokens de sesión; **cambiar en producción** |
| `COOKIE_SECURE` | `true` si el sitio se sirve solo por HTTPS (cookies de sesión) |
| `SESSION_COOKIE_NAME` | Nombre de la cookie (default `tesis_session`) |
| `HOST_PORT` | Puerto del servidor web en el host (default 8000) |

**Credenciales por defecto en Compose:** usuario y base `tesis`, contraseña `tesis` (solo adecuado para desarrollo). Para un piloto en internet: definí contraseñas fuertes y no reutilices valores de ejemplo en repositorios públicos.

## Desarrollo local (sin Docker)

Necesitás **Postgres** corriendo y **`DATABASE_URL`** en `.env` apuntando a él (p. ej. `...@localhost:5432/tesis`). Luego aplicá migraciones (ver [Migraciones con Alembic](#migraciones-con-alembic)).

### Backend

Desde la raíz del proyecto (`tesis/`):

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn src.main:create_app --factory --host 127.0.0.1 --port 8000 --reload
```

### Frontend

En otra terminal:

```bash
cd frontend
npm ci
npm run dev
```

Abrí **http://localhost:5173/**. Las peticiones a `/api/...` las reenvía Vite al backend en **http://127.0.0.1:8000**; si ves `ECONNREFUSED` en el proxy, el backend no está levantado en ese puerto.

Para generar el bundle que usa el servidor Python (o Docker con volumen de desarrollo):

```bash
cd frontend
npm run build
```

Salida: `frontend/dist/`.

## Migraciones con Alembic

Las migraciones viven en [alembic/versions/](alembic/versions/) y la configuración en [alembic.ini](alembic.ini) y [alembic/env.py](alembic/env.py). La URL de base se toma de **`DATABASE_URL`** (misma que usa la app).

**Siempre ejecutá los comandos desde la carpeta raíz del repo (`tesis/`)**, donde está `alembic.ini`.

Si el ejecutable `alembic` no está en el `PATH`, usá:

```bash
python -m alembic <comando>
```

### Ver estado y historial

```bash
# Revisión actual aplicada en la base conectada por DATABASE_URL
alembic current

# Historial lineal de revisiones
alembic history

# Historial con más detalle (rangos de revisiones)
alembic history -v
```

### Ir hacia adelante (aplicar migraciones)

```bash
# Aplicar todas las migraciones pendientes hasta la última
alembic upgrade head

# Aplicar solo la siguiente migración respecto del estado actual
alembic upgrade +1

# Saltar hasta una revisión concreta (id de la carpeta versions, p. ej. 20260209_0001)
alembic upgrade 20260209_0001
```

### Ir hacia atrás (deshacer migraciones)

```bash
# Deshacer un solo paso (una migración hacia atrás)
alembic downgrade -1

# Volver a una revisión concreta (la base queda en ese punto)
alembic downgrade 20260209_0001

# Volver a la base vacía (solo si tu cadena de downgrades lo permite; usar con cuidado)
alembic downgrade base
```

**Revertir** en la práctica es **`downgrade`**: cada archivo en `alembic/versions/` debería implementar bien `downgrade()` para que sea seguro bajar.

### Crear una migración nueva

**Opción A — autogenerar a partir de los modelos SQLAlchemy** (rápido; conviene revisar el diff antes de commitear):

```bash
alembic revision --autogenerate -m "descripcion_corta_del_cambio"
```

**Opción B — migración vacía y editás el SQL/Python a mano** (más control):

```bash
alembic revision -m "descripcion_corta_del_cambio"
```

Luego editás el archivo nuevo en `alembic/versions/` y corrés `alembic upgrade head`.

### Alinear la base sin ejecutar SQL (casos raros)

Si la base ya tiene el esquema manualmente y solo querés marcar la revisión sin aplicar SQL:

```bash
alembic stamp head
```

Usalo solo cuando sepas exactamente qué hacés; si no, preferí `upgrade head`.

### Dentro de Docker (contenedor `web`)

Con los contenedores ya arriba:

```bash
docker compose exec web alembic current
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -1
# etc.
```

En desarrollo con override de compose:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec web python -m alembic history
```

## Docker

Imagen **multi-stage**: construye el frontend con Node y copia `frontend/dist` a la imagen Python; el contenedor arranca Uvicorn en `0.0.0.0` y el puerto lo define la variable de entorno **`PORT`** (por defecto 8000 en el [Dockerfile](Dockerfile)), alineado con Railway. Antes de Uvicorn se ejecuta **`alembic upgrade head`** (misma imagen, misma `DATABASE_URL` hacia el servicio `db`).

### Compose “tipo producción” (recomendado para probar el stack completo)

Sin montar el código del host: usás el `frontend/dist` cocinado en la imagen.

```bash
docker compose up --build
```

Abrí **http://localhost:8000/** (o el host que mapees con `HOST_PORT`, ver [docker-compose.yml](docker-compose.yml)). API y SPA comparten origen y puerto.

Tras cambios en código o dependencias, volvé a construir: `docker compose up --build`.

### Compose de desarrollo (solo backend con recarga)

Monta el repositorio en `/app` y usa `--reload` de Uvicorn. El SPA sigue saliendo de **`frontend/dist` en tu disco**; si no existe, ejecutá `npm run build` en `frontend/`.

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

## Despliegue (Railway u otro PaaS)

Definí el build desde el [Dockerfile](Dockerfile) con contexto en esta carpeta (`tesis/`). El proceso debe escuchar en **`PORT`** inyectado por la plataforma.

- **Base de datos:** en producción suele ser un **Postgres gestionado** (Railway Postgres, Neon, etc.). Configurá **`DATABASE_URL`** en el panel del servicio con el connection string que te den (TLS suele ir como parámetros en la URL).
- **Migraciones:** la imagen ya corre `alembic upgrade head` al arrancar. Si preferís migrar en un job de CI antes del deploy, podés quitar esa línea del Dockerfile y ejecutar `alembic upgrade head` en tu pipeline apuntando a la misma `DATABASE_URL`.
- **Piloto con evaluadores:** usá HTTPS, `COOKIE_SECURE=true`, `SESSION_PEPPER` secreto y rotación de contraseñas de base de datos según la política de tu facultad/hosting.

## Scripts Python

Ejemplos (siempre con el venv activado y desde `tesis/`):

```bash
python tools/cli/generate_stories.py --help
python tools/cli/evaluate_stories.py --help
python tools/cli/extract_features.py --help
```

Cada script documenta sus argumentos con `--help`.

## Tests unitarios

Suite unit con pytest contra DB ephemeral (PostgreSQL del compose; nunca toca la DB `tesis` con tus cuentos). Detalle en [tests/unit/conftest.py](tests/unit/conftest.py).

```bash
docker compose exec web pytest tests/unit/ -v          # ~650 tests
docker compose exec web pytest tests/unit/auth/ -v     # solo un dominio
docker compose exec web pytest tests/unit/ -m "not slow"
docker compose exec web pytest tests/unit/ --cov=src --cov-report=term-missing
```

## Type checking (mypy)

`mypy --strict` está activo en `src/core/`, `src/llm/` y `src/domains/{auth,evaluation,stories,admin}/` (ver [mypy.ini](mypy.ini)). El default del repo es laxo; el strict se fue expandiendo módulo por módulo.

```bash
docker compose exec web mypy --config-file mypy.ini src/core src/llm src/domains
```

## Tests e2e (Playwright + pg)

Suite end-to-end que pega contra la app corriendo en Docker Compose y verifica en **DB + disco** que cada flow deja el sistema consistente. Detalle completo en [tests/e2e/README.md](tests/e2e/README.md).

**Precondición**: `docker compose up -d` levantado (web + db healthy) y al menos una LLM key en `.env` — los specs 03/04/05/06/07/09 generan cuentos reales (< USD 0.10 por corrida completa).

```bash
cd tests/e2e
npm install
npx playwright install chromium

npm test                                        # toda la suite (12 specs, ~4min)
npm run test:one -- "03 · Generación modo 0"   # un solo describe por regex
npm run test:ui                                 # modo UI interactivo
npm run test:report                             # abrir el HTML report del último run
```

Qué se valida (12 archivos en `tests/e2e/specs/`):

- **Healthcheck** — `/api/health` responde 200 con status/db/version/commit.
- **Auth** — registro, 409 duplicado, 4 requests concurrentes con el mismo email (race-proof), login válido/inválido, cookie con `HttpOnly` + `SameSite=lax`, `/api/me` autenticado, logout.
- **Generación modo 0 (sin judge)** — crea `story_generations` + `story_documents` + `story_revisions` + `story_features` y los archivos en `data/features/app/` y `data/generated-LaaJ/`. Confirma que `judge_evaluations` queda vacío.
- **Generación modo 3 (judge single-candidate)** — valida `judge_evaluations.evaluation_json` y `data/evaluations/app/{run_id}.json`.
- **Multi-candidato (num_candidates=2)** — `multi_eval_payload_json` poblado con rankings + winners; `evaluation_json` NULL.
- **Listado y filtros** de `/api/my/generations` (mode, paginación offset/limit, endpoint `/modes`).
- **Edición de documento** — PATCH bumpea `updated_at`, crea `story_revisions` nueva, actualiza `_document_state.json` y appendea a `_revisions.jsonl`. Incluye persistencia de marks en `body_aux_json`.
- **Evaluación humana** — `human_evaluation_records.payload_json.scores` + `document_snapshot_json` + audit `HUMAN_EVALUATION_SAVED` + archivo en `data/evaluations/human/`.
- **Soft-delete end-to-end** — UPDATE manual de `deleted_at`, login bloqueado, re-registro del mismo email permitido (unique parcial), generaciones del user viejo preservadas y aisladas del nuevo.
- **Invariantes cross-tabla** — FKs sin huérfanos, `story_features.payload_json` === JSON en disco, sin emails duplicados vivos.

Helpers reutilizables en `tests/e2e/helpers/`: `db.ts` (pool `pg` + `query` / `rowCount` / `fetchRow` / `waitFor`), `auth.ts`, `fixtures.ts` (expone `authedApi` + `authedUser` con email único por spec).

Ejecución serial (`workers: 1`) para aislar data entre specs. Cada spec crea su propio user con email `e2e-<ts>-<hex>@example.com` (RFC 2606). No se limpia nada al final — útil para debug; si querés resetear: `docker compose down -v && docker compose up -d`.
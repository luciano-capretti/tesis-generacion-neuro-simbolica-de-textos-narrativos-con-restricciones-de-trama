# Plan — Optimizar build de Docker y velocidad percibida de la app

Deriva de [`spec.md`](./spec.md). Dos ejes independientes; se pueden implementar y mergear por
separado.

## Eje 1 — Build de Docker (más rápido y más chico)

### 1.1 Cache mounts de BuildKit (pip + pnpm)

`Dockerfile` ya declara `# syntax=docker/dockerfile:1`, así que BuildKit está disponible.

- pip:
  ```dockerfile
  RUN --mount=type=cache,target=/root/.cache/pip \
      python -m pip install --upgrade pip && pip install -r requirements.txt
  ```
  (quitar `--no-cache-dir` para que el cache mount tenga efecto).
- pnpm: cache mount al store de pnpm
  ```dockerfile
  RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
      pnpm install --frozen-lockfile
  ```

Beneficio: aunque cambie un lockfile, solo se baja el delta de paquetes en vez de todo.

### 1.2 Multi-stage: separar deps de dev de la imagen de producción

Hoy la imagen desplegada instala `requirements-dev.txt` (pytest + cov + httpx-dev, ~80 MB). El
propio comentario del Dockerfile (líneas 28-32) marca esto como deuda para "prod real".

- Stage `python-base` con runtime deps (`requirements.txt`).
- Stage `prod` (default / target del deploy) = base, **sin** dev deps.
- Stage `dev` opcional = base + `requirements-dev.txt`, para correr tests en CI/compose.
- Railway buildea el target por defecto (último stage) → prod.
- `docker-compose.dev.yml` apunta al stage `dev` para mantener `docker compose exec web pytest`.

### 1.3 Evaluar el toolchain de compilación

`build-essential gcc` es una capa apt grande. Verificar con un build limpio si alguna wheel
compila desde fuente (sospechosos: `weasyprint`, `argon2-cffi-bindings`, `psycopg[binary]`,
`scipy`, `numpy`). Si todas traen wheel `manylinux`, sacar el compilador. Si alguna lo necesita,
aislarlo en un stage builder que compile las wheels y copiarlas al stage final.

### 1.4 Validación del Eje 1

- Build local limpio (`docker build --no-cache`) sin error.
- Confirmar que la imagen prod no tiene pytest (`docker run … pip show pytest` falla).
- Rebuild tras tocar solo un `.py`: apt/pip/pnpm salen `CACHED`.
- Deploy a Railway arranca sano (`/api/health` 200) y los tests siguen corriendo en el stage dev.

## Eje 2 — Velocidad percibida de la app

### 2.1 Code-splitting del frontend (mayor impacto)

El bundle principal pesa 936 KB (292 KB gzip). Vite avisa de chunks > 500 KB.

- `build.rollupOptions.output.manualChunks` para separar vendor (react, tanstack-query,
  react-hook-form/zod, i18next) en chunks propios y cacheables.
- Verificar/forzar lazy-load (`React.lazy`) de las rutas pesadas: admin, evaluación, detalle de
  pares. (Parte ya parece lazy según los chunks `admin-*.js`, `Evaluacion-*.js`; confirmar que
  todo lo pesado lo sea y que no entre en el chunk inicial.)
- Meta: ningún chunk inicial > 500 KB sin justificación; bajar el JS del first paint.

### 2.2 Cache headers para assets con hash

Vite emite assets con hash en el nombre (`index-CFvqXb4Y.js`), inmutables por contenido.

- Servir `/assets/*` con `Cache-Control: public, max-age=31536000, immutable`.
- El `index.html` queda sin cache (o `no-cache`) para que siempre apunte a los assets nuevos.
- Implementar en la capa que sirve los estáticos en `src/api` (StaticFiles / middleware).

### 2.3 Región del servicio

`region` está en `null` (default del workspace, US). Para público en Argentina:

- Listar regiones disponibles en el plan y elegir la más cercana (p. ej. `us-east` reduce algo;
  evaluar si hay opción sudamericana en el plan actual).
- Mover **app y Postgres juntas** para no introducir latencia interna app↔DB.
- Si no hay una región mejor disponible en el plan, documentarlo y apoyarse en cache headers +
  bundle chico (que es lo que más se siente en cargas repetidas).

### 2.4 Validación del Eje 2

- `cd frontend && npx tsc --noEmit` verde y `pnpm build` sin warning de chunk > 500 KB
  (o con los chunks justificados).
- En la web: DevTools → Network, el JS inicial bajó y los assets repetidos salen de cache (304/disk).
- Medir HTTP p50/p95 del servicio antes/después con `railway metrics`.

## Orden sugerido

1. Eje 1 completo (build) → PR chico, verificable con un deploy.
2. Eje 2.1 + 2.2 (frontend + headers) → el de mayor impacto percibido.
3. Eje 2.3 (región) → último, porque implica mover DB y medir.

## Notas de proceso

- Artefactos en español (convención del repo).
- Commits Conventional (`perf:`, `build:`, `chore:`), sin trailer `Co-Authored-By`,
  autor `Luciano Capretti <lucho.capretti@gmail.com>`.
- Revisar `docs/process/carry-over.md` por si toca algún item pendiente.

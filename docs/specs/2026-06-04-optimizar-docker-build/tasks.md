# Tasks — Optimizar build de Docker (dev + prod)

Deriva de [`plan.md`](./plan.md).

> **Alcance final (decisión del usuario, 2026-06-04):** solo el **Eje 1 (build de Docker)**.
> El **Eje 2 (velocidad percibida de la app)** queda **descartado**: la lentitud ya no se nota
> (el cache de GitHub se calentó) y se decidió **no** tocar frontend, cache headers ni cambiar la
> región a Argentina.

## Fase 0 — Medición (HECHO)

- [x] Build logs del deploy de GitHub → confirmado cache frío (apt + pip + pnpm rebuildeados).
- [x] Métricas del servicio `web` → CPU/RAM ociosas; `region: null`; `sleepApplication: false`.
- [x] Diagnóstico documentado en `spec.md`.

## Fase 1 — Build de Docker (HECHO y verificado)

- [x] 1.1 Cache mount de pip en `python-base` (sin `--no-cache-dir`; el cache vive en el mount).
- [x] 1.2 Cache mount del store de pnpm en `frontend-builder`.
- [x] 1.3 Dockerfile reestructurado en stages `frontend-builder` → `python-base` → `dev` → `prod`.
      `prod` es el último stage → Railway lo buildea por defecto, sin config extra.
- [x] 1.4 `docker-compose.yml` → `web.build.target: dev` (conserva pytest/ruff/mypy en local).
      `docker-compose.dev.yml` (bind mount + `--reload`) intacto, funciona sobre `dev`.
- [x] 1.5 `mypy` y `ruff` movidos de `requirements.txt` a `requirements-dev.txt` (realinea con la
      decisión de `docs/specs/2026-05-17-pr5-tests-schemas`; aligera la imagen prod).
- [x] 1.6 Verificación con builds reales:
      - `prod`: `create_app()` OK, alembic presente, **sin** pytest/ruff/mypy.
      - `dev`: pytest + ruff 0.15.15 + mypy 2.1.0 presentes.
      - Suite completa corrida sobre el stage `dev`: **595 passed** en ~43 s
        (`docker compose run --rm web python -m pytest tests/unit`; recordar `python -m` por el
        gotcha de `sys.path`).
      - `build-essential gcc`: se **mantiene** en `python-base` (bajo riesgo); trimming evaluado
        como follow-up opcional, no se hizo para no arriesgar el build de prod.
- [x] 1.7 Comentario de sync entre los stages `dev` y `prod` (recomendación #1 de la review).

### Recomendaciones de la review descartadas (con justificación)

- **#4 (excluir `tests/`/`docs/` del `.dockerignore` para afinar `prod`):** descartada. El
  `.dockerignore` es global a todos los stages; excluir `tests/` haría que el `COPY . .` del stage
  `dev` tampoco la traiga, y como el `docker-compose.yml` base no tiene bind mount,
  `docker compose exec web python -m pytest tests/unit` se rompería. El ahorro es de KB; el costo,
  romper el flujo de tests local.
- **#5 (`HEALTHCHECK` en `prod`):** descartada. Railway ignora el `HEALTHCHECK` del Dockerfile
  (usa su propio `healthcheckPath`) y el `docker-compose.yml` ya define un healthcheck para `web`.
  Redundante en ambos entornos.
- **#2 (persistencia del cache mount entre deploys):** no es un cambio de código; caveat correcto,
  se confirma midiendo deploys reales en Railway.

## Cierre

- [ ] Commit(s) Conventional (`build:`/`perf:`) sin `Co-Authored-By`.
- [ ] PR de `perf/optimizar-docker-build` → `main` referenciando este spec.
- [ ] Tras merge a `main`: el auto-deploy de Railway buildea la imagen `prod` nueva; verificar
      `/api/health` 200.

# Spec: Balanceador configurable + reserva atómica del evaluador público

> Fase SPECIFY del workflow `spec-driven-development`. Pendiente de OK humano
> antes de pasar a PLAN.

## Objetivo

Hoy el evaluador público asigna a cada evaluador anónimo una **trama/preset** (balanceada
por uso histórico), y al generar el par sortea **pair_type** (0v3/0v4/3v4) y **modelo**
(gpt/gemini 50/50) de forma random uniforme. Ese balanceo tiene dos problemas de
concurrencia y un techo de flexibilidad:

1. **Caso A — dos personas entran a la vez** → `GET /presets/next` lee el mismo conteo y
   les asigna el mismo preset (no hay atomicidad).
2. **Caso B1 — una persona se queda en la landing sin generar** → no deja rastro en
   `story_pairs`, así que la siguiente recibe el mismo preset (la asignación no se "reserva"
   hasta que se commitea el par).
3. **Sin control del experimento** → la distribución objetivo está fija en código (uniforme
   en preset, uniforme en pair_type, 50/50 en modelo). No se puede sesgar para juntar más
   datos de una consigna o un LLM puntual.

Queremos:

- **(R1) Reserva atómica al entrar a la landing**, con TTL: dos requests concurrentes o un
  usuario ocioso no chocan; la reserva ocupa "soft" el slot y, si se abandona, expira y se
  libera. Resuelve Caso A + Caso B1.
- **(R2) Balanceo ponderado hacia una distribución objetivo (%)** en tres dimensiones
  independientes —preset, pair_type, modelo— en vez del random uniforme actual. Default =
  uniforme (se sigue balanceando solo si nadie toca nada).
- **(R3) Dashboard de admin** con sliders por dimensión para setear esa distribución objetivo
  en caliente, sin deploy. El balanceo automático sigue siendo el default; el panel solo lo
  sesga.

**Base del conteo (decidido):** se sigue contando **pares generados** (`story_pairs`), NO
evaluaciones enviadas. Las reservas abiertas (no expiradas, no consumidas) se suman al conteo
para evitar colisiones; al expirar dejan de contar.

### Criterios de aceptación (user stories)

- Como evaluador anónimo, si entro a la vez que otra persona, **no** recibimos la misma
  trama (salvo que sea inevitable por haber menos tramas pendientes que personas concurrentes).
- Como evaluador anónimo, si me quedo en la landing sin generar, mi trama queda **reservada**
  por un tiempo; si la abandono, vuelve al pool automáticamente (TTL).
- Como admin, entro a un panel, muevo sliders de % por trama / pair_type / modelo, guardo, y
  los próximos evaluadores se distribuyen empujando hacia esos %.
- Como admin, si no toco nada, el sistema reparte parejo solo (comportamiento actual).

## Supuestos (CONFIRMAR antes de avanzar)

1. **La reserva decide las 3 dimensiones de una** (preset + pair_type + modelo) en el momento
   de la landing, server-side, y las guarda en la fila de reserva. El FE solo recibe el
   `preset_id` (lo único visible); pair_type y modelo siguen blindados. Al hacer "Generar", el
   FE manda un `reservation_id` y el BE consume esa config exacta. *(Alternativa: reservar solo
   el preset y seguir sorteando pair_type/modelo al generar — más simple pero no blinda esas
   dos dimensiones contra la carrera. Asumo la versión que reserva las 3.)*
2. **Atomicidad vía advisory lock de Postgres** (`pg_advisory_xact_lock`) alrededor del
   `select counts + insert reserva` en el endpoint de reserva. Serializa solo el balanceador
   (sección crítica corta), sin bloquear el resto de la app.
3. **TTL de reserva configurable por env var**, default a confirmar (asumo **15 min**). Reserva
   vencida = se ignora en el conteo (filtro `expires_at > now()`); limpieza lazy + opción de
   sweep.
4. **Balanceo por distribuciones marginales independientes** por dimensión (no joint sobre las
   12·3·2 combinaciones). Para cada dimensión: elegir la opción con mayor déficit
   `(target_share − current_share)`, tie-break random. El uniforme actual es el caso particular.
5. **Config de targets = una fila singleton** en una tabla nueva (`evaluator_balance_config`),
   con JSON por dimensión + `updated_by`/`updated_at`. Default uniforme si no existe.
6. **El panel vive en el Admin existente** (`frontend/src/pages/Admin`), detrás de la auth de
   admin actual (`users.is_admin`). Endpoints bajo `/api/admin/evaluator/balance`.
7. **Compat hacia atrás:** si llega un `POST /pairs` sin `reservation_id` (cliente viejo o dev),
   se cae al flujo actual (sorteo on-the-fly) sin romper.
8. **Dev mode** (`VITE_EVALUATOR_DEV`): sigue salteando el balanceo (preset fijo, pair_type
   forzable). No reserva.

## Stack

- Backend: Python 3 + FastAPI + SQLAlchemy 2 (`Mapped`) + PostgreSQL; pydantic-settings
  (`src/core/config.py`). Migraciones Alembic (`target_metadata = src.core.db.base.Base`).
- Frontend: React + Vite + TypeScript; React Query (`frontend/src/api/queries`), i18n (`t()`),
  primitives de `frontend/src/components/ui`, design tokens (`frontend/DESIGN.md`).
- Concurrencia: advisory locks de Postgres.

## Comandos

```bash
# Levantar
docker compose up --build

# Backend (override dev, bind mount) — compile + ruff + tests + alembic
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web sh -c "ruff check --fix . && ruff format . && pytest tests/unit/stories tests/unit/evaluation tests/unit/admin -v"

# Migración nueva
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web alembic revision --autogenerate -m "..."
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
  -e PYTHONPATH=/app --entrypoint "" web alembic upgrade head

# Frontend
cd frontend && npx tsc --noEmit && pnpm test
```

## Estructura del proyecto (archivos que tocaría)

```
src/
  core/
    config.py                         # env vars: TTL reserva, (default targets?)
    db/models/
      pairing_models.py               # StoryPair (referencia FK desde reserva)
      evaluator_balance_models.py     # NUEVO: EvaluatorPresetReservation + EvaluatorBalanceConfig
  domains/
    stories/services/story/
      presets.py                      # pick_balanced_preset → balanceo ponderado + reserva
      pairs.py                        # consumir reservation_id en generate_evaluator_pair
    admin/                            # endpoints + repo de la config de balanceo
  api/routers/
    evaluator_public.py               # /presets/next → reserva; /pairs ← reservation_id
    admin/...                         # GET/PUT /api/admin/evaluator/balance
alembic/versions/xxxx_*.py            # NUEVO: tablas reserva + config
frontend/src/
  pages/Admin/...                     # NUEVO: panel de balanceo (sliders)
  hooks/useEvaluatorFlow.ts           # guardar reservation_id, mandarlo al generar
  lib/api.ts (+ api.legacy.ts)        # tipos + cliente de reserva y de admin balance
  api/queries/evaluator.ts            # useNextPresetId → devuelve reservation_id
docs/
  architecture/evaluator-data.md      # documentar reserva + balanceo ponderado
  specs/2026-05-27-evaluator-weighted-balancer/  # este SDD
tests/unit/{stories,evaluation,admin}/  # tests del balanceo, reserva, config admin
```

## Estilo de código

- Backend: ruff limpio (config `pyproject.toml`); comentarios solo para el *porqué* no obvio;
  leer settings vía `from src.core.config import settings` (nunca `os.getenv`); enums en
  `src/core/db/enums.py`; logs estructurados con `extra={...}`.
- Frontend: todo texto user-facing con `t()` (es+en); primitives (`Button`, etc.), nada de
  `<button>` nativo; clases de escala TW (`text-sm`, no `text-[13px]`); React Query para data.

Ejemplo del núcleo del balanceo ponderado (pseudo, una dimensión):

```python
def pick_weighted(counts: dict[str, int], target_pct: dict[str, float], options: list[str]) -> str:
    total = sum(counts.get(o, 0) for o in options) or 1
    # mayor déficit objetivo−actual gana; empate → random
    def deficit(o: str) -> float:
        current_share = counts.get(o, 0) / total
        return target_pct.get(o, 1 / len(options)) - current_share
    best = max(deficit(o) for o in options)
    candidates = [o for o in options if deficit(o) == best]
    return random.choice(candidates)
```

## Estrategia de testing

- Unit (pytest, DB ephemeral por test, LLM mockeado):
  - Balanceo ponderado: con targets uniformes reproduce el min-count actual; con targets
    sesgados converge a la distribución pedida sobre N iteraciones.
  - Reserva: dos llamadas "concurrentes" (serializadas por el lock) NO devuelven el mismo
    preset cuando hay slots; reserva vencida se ignora; reserva consumida linkea el `pair_id`.
  - `generate_evaluator_pair` con `reservation_id` usa la config reservada; sin `reservation_id`
    cae al flujo legacy.
  - Admin: GET default uniforme; PUT valida que cada dimensión sume ~100% y persiste; auth
    de admin requerida.
- Frontend: tests de `useEvaluatorFlow` (guarda/manda reservation_id); el panel renderiza y
  normaliza sliders.
- Smoke real (`docker compose up`): generar varios pares, ver en DB que la distribución se
  acerca a los targets y que no hay colisiones bajo dos pestañas simultáneas.

## Límites

- **Siempre:** ruff check+format antes de commit; migración reversible (`downgrade`); i18n
  es+en; preservar visual del evaluador (no rediseño); no romper requerimiento/batch ni el
  flujo logueado.
- **Preguntar primero:** cualquier cambio de schema adicional al previsto; agregar deps;
  cambiar el contrato público de `/pairs`.
- **Nunca:** tocar/dropear la DB local (`tesis`); perder campos al migrar JSONB; commitear
  con `Co-Authored-By`; mergear sin OK explícito; bumpear `FLOW_VERSION`/`SURVEY_VERSION`.

## Criterios de éxito (testeables)

1. Dos requests concurrentes a la reserva con ≥2 tramas pendientes devuelven tramas distintas
   (test con advisory lock).
2. Un evaluador que reserva y abandona libera el slot al expirar el TTL (test de expiración).
3. Con targets seteados a, p.ej., 60/40 gpt/gemini, sobre N=200 generaciones la distribución
   real cae dentro de ±X% del objetivo (test estadístico con tolerancia).
4. Con la config en default, la distribución es uniforme (paridad con el comportamiento actual).
5. El admin puede leer y actualizar la config vía API (con auth) y los sliders del panel
   reflejan/guardan los %.
6. `tsc --noEmit` limpio, ruff limpio, suite unit en verde, mypy canarios sin regresión.
7. El contrato del evaluador público sigue devolviendo los 2 textos blindados; el FE no
   expone modo/modelo.

## Preguntas abiertas (RESUELTAS — 2026-05-27)

- **P1 — Reserva de 3 dimensiones vs solo preset:** ✅ **Reservar las 3** (preset + pair_type +
  modelo). `/pairs` recibe `reservation_id` y consume esa config exacta.
- **P2 — TTL default:** ✅ **Default vía env var (15 min)**, NO configurable desde el panel.
- **P3 — Targets de preset:** ✅ **Por preset (12)**, no por trama. Los sliders de esa dimensión
  son 12, uno por preset del JSON.
- **P4 — Sweep de reservas vencidas:** ✅ **Limpieza lazy** (filtrar por `expires_at > now()`),
  sin job dedicado.
- **P5 — Distribución actual en el panel:** ✅ **Sí**, mostrar objetivo vs real (solo-lectura)
  junto a los sliders.
```

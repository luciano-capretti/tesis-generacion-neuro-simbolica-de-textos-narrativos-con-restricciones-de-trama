# PLAN: Hardening de evaluator-public (pre-prod)

**Spec asociado:** [`spec.md`](./spec.md)
**Rama:** `feature/no-task/evaluator-public-hardening`
**Estado:** PLAN (pendiente OK humano antes de pasar a TASKS).

## Resumen ejecutivo

7 bloques de cambios. Orden elegido para minimizar riesgo y mezclar commits:

1. cambios chicos y autocontenidos primero (gating de `pair_type`, índice DB, frontend cleanup),
2. después los que tocan flujo de generación (rollback parcial, mutex, timeout),
3. al final el rate-limit (toca app factory, requiere dependencia nueva).

Cada bloque es un commit independiente con su propia verificación, así si algo se rompe la bisectabilidad es trivial.

---

## Componentes y dependencias

```
┌──────────────────────────────────────────────────────────────────┐
│  app_factory.py  ──┬──> TrustedHostMiddleware  (bloque 6)        │
│                    └──> SlowAPI limiter        (bloque 7)        │
├──────────────────────────────────────────────────────────────────┤
│  evaluator_public.py  ──┬──> EVALUATOR_DEV_MODE gate (bloque 1)  │
│                         └──> @limiter.limit(...)    (bloque 7)   │
├──────────────────────────────────────────────────────────────────┤
│  story_generation_service.py ──┬──> rollback parcial (bloque 3)  │
│                                ├──> mutex cache     (bloque 4a)  │
│                                └──> timeout wait     (bloque 4b) │
├──────────────────────────────────────────────────────────────────┤
│  alembic <new>.py  ──> índice + SET NULL (bloque 2)              │
│  models.py         ──> ondelete + index   (bloque 2)             │
├──────────────────────────────────────────────────────────────────┤
│  frontend/api.ts       ──> credentials cleanup + TTL (bloque 5a) │
│  frontend/EvaluatorApp ──> useCallback + keys + UI   (bloque 5b) │
└──────────────────────────────────────────────────────────────────┘
```

**Dependencias entre bloques:** ninguna fuerte. Se pueden hacer en cualquier orden razonable; el orden propuesto es por riesgo creciente, no por dependencia.

## Bloques

### Bloque 1 — Gate de `pair_type` server-side (≈ 15 min)

**Por qué primero:** trivial, cero riesgo, cierra un gap de seguridad de inmediato.

**Cambios:**
- En `infrastructure/api/routers/evaluator_public.py`:
  - Leer env `EVALUATOR_DEV_MODE` (truthy `1`/`true`/`yes`/`on`) en un helper único `_is_dev_mode()`.
  - En `create_pair`: si `body.pair_type is not None and not _is_dev_mode()`, `raise HTTPException(400, "pair_type override no disponible")`.
  - El `debug_info` ya está condicionado por `pair_type_override`, queda implícitamente cerrado.
- En `.env.example`: documentar `EVALUATOR_DEV_MODE` (apagado por defecto en prod, espejo de `VITE_EVALUATOR_DEV` para frontend).

**Verificación:**
- `curl -X POST http://localhost/api/public/pairs -d '{"pair_type":"0v3"}'` con env apagada → 400.
- Misma request con env prendida → 200 y `debug` poblado.

**Commit:** `feat(evaluator-public): gatear pair_type override por EVALUATOR_DEV_MODE`

---

### Bloque 2 — Migración Alembic: índice + SET NULL (≈ 40 min)

**Por qué temprano:** cambio aislado de schema; cuanto antes esté aplicado, más temprano detectamos regresiones del ORM.

**Cambios:**
- Nuevo archivo `alembic/versions/20260516_0012_story_pairs_set_null_index.py`:
  - `upgrade()`:
    - `op.create_index("ix_story_pairs_is_evaluated", "story_pairs", ["is_evaluated"])`
    - Drop + recreate FK `story_pairs.story_generation_a_id` con `ondelete="SET NULL"`. Idem `_b_id`.
    - Hacer las columnas FK `nullable=True` si no lo son (necesario para SET NULL).
  - `downgrade()`:
    - Revertir FKs a `CASCADE` y `nullable=False`.
    - Drop index.
- En `infrastructure/db/models.py`:
  - `StoryPair.story_generation_a_id / _b_id`: `ForeignKey(..., ondelete="SET NULL")`, `nullable=True`.
  - `StoryPair.is_evaluated`: `index=True`.

**Riesgo:** los queries del admin asumen `story_generation_a/b_id` not null. Revisar `AdminPairs.tsx` / repos antes del cambio. **Mitigación:** filtrar `IS NOT NULL` donde aplique o manejar `None` en repo.

**Verificación:**
- `docker compose exec web alembic upgrade head` → OK.
- `docker compose exec web alembic downgrade -1 && alembic upgrade head` → OK.
- `\d story_pairs` muestra `ix_story_pairs_is_evaluated` y `ON DELETE SET NULL` en ambas FKs.

**Commit:** `feat(db): índice is_evaluated y FK SET NULL en story_pairs (migración 0012)`

---

### Bloque 3 — Rollback parcial en `generate_evaluator_pair` (≈ 45 min)

**Por qué antes del rate-limit:** afecta correctness del dato, no perf. Si después medimos el ratio de huérfanos en logs, conviene tenerlo limpio cuanto antes.

**Cambios en `infrastructure/services/story_generation_service.py`:**

Patrón propuesto:

```python
with ThreadPoolExecutor(max_workers=2) as ex:
    fut_a = ex.submit(_generate_and_judge_one, ..., side="A", ...)
    fut_b = ex.submit(_generate_and_judge_one, ..., side="B", ...)
    done, not_done = wait([fut_a, fut_b], timeout=GENERATION_TIMEOUT_S)

results: dict[str, GenSideResult | Exception] = {}
for side, fut in (("A", fut_a), ("B", fut_b)):
    try:
        results[side] = fut.result(timeout=0)  # ya están done o pendientes
    except Exception as e:
        results[side] = e

ok = {s: r for s, r in results.items() if not isinstance(r, Exception)}
errors = {s: r for s, r in results.items() if isinstance(r, Exception)}

if errors:
    # rollback: borrar los story_generations persistidos del lado OK
    for side, r in ok.items():
        try:
            _delete_story_generation(db, r.story_generation_id)
        except Exception:
            logger.exception("rollback de story_generation fallido",
                             extra={"side": side, "sgid": r.story_generation_id})
    raise HTTPException(502, "Falló la generación del par; ambas ramas fueron revertidas.")
```

- `_delete_story_generation` nuevo en repo o inline con `db.delete()` + `db.commit()` defensivo.
- Logs estructurados con `pair_id` (si ya existe; si la falla es antes de crearlo, sólo con `side` y `story_generation_id`).

**Verificación:**
- Patchear monkey-style en un test ad-hoc, o simular forzando `raise` en uno de los futures vía env-flag temporal `EVALUATOR_PUBLIC_FAULT_INJECT=A|B`.
- Query post-error: `SELECT COUNT(*) FROM story_generations WHERE source='evaluator_public' AND id NOT IN (...)` debe ser 0.

**Commit:** `fix(evaluator-public): rollback parcial cuando falla un lado del par`

---

### Bloque 4 — Mutex en cache + timeout (≈ 30 min)

**4a. Mutex en `_load_presets()`:**
- `threading.Lock` module-level.
- `with _cache_lock:` envolviendo la sección que lee mtime, decide reload y reescribe el cache.

**4b. Timeout en el wait:**
- Ya implícito en el patrón del bloque 3 (`wait(..., timeout=GENERATION_TIMEOUT_S)`).
- Si quedan futures en `not_done`: cancelar (`fut.cancel()`) y propagar `HTTPException(504, "Generación tardó más de 180s")`.
- `GENERATION_TIMEOUT_S` lee de env `EVALUATOR_GENERATION_TIMEOUT_S` (default 180).

**Verificación:**
- `_load_presets`: lanzar dos requests con `ab -n 20 -c 4 /presets` mientras se modifica el JSON; no debe haber `KeyError`/`AttributeError` en logs.
- Timeout: `monkeypatch` que duerme 200s → respuesta 504 a los ~180s.

**Commit:** `fix(evaluator-public): mutex en cache de presets y timeout 504 en generación`

---

### Bloque 5 — Frontend (≈ 60 min)

**5a. Cleanup en `frontend/src/lib/api.ts`:**
- Sacar `credentials: "include"` del `fetchJson` global; pasarlo SÓLO en los endpoints autenticados (`/api/me`, `/api/admin/*`, `/api/story/*`).
- O más simple: invertir el default a `credentials: "same-origin"` (FastAPI lo trata igual si es mismo origen) y dejar `include` sólo donde haga falta. **Decisión:** ir por el segundo enfoque porque toca menos call-sites.
- TTL del fingerprint: cambiar el valor en `localStorage` a `{"fp": "...", "issuedAt": <ms>}`. Helper rota si `Date.now() - issuedAt > 7*24*60*60*1000`.

**5b. `EvaluatorApp.tsx`:**
- `useCallback` en `onChangeA` / `onChangeB` que pasan a `RubricCard` memoizada.
- `characters.map((c, idx) => ..., key={`${idx}-${slug(c.name)}`})`. `slug` simple: `c.name.toLowerCase().replace(/\s+/g, '-')`.
- `GenerationProgress`: timer con `setTimeout(120_000)` que setea `isStalled=true`. Mostrar mensaje + botón "Reintentar" (reuso de handler existente).

**Verificación:**
- `cd frontend && npx tsc --noEmit` → 0 errores.
- Network tab: `/api/public/*` sin header `Cookie`.
- React DevTools Profiler en una sesión de evaluación: `RubricCard` del lado A no se re-renderiza al mover el slider del B.
- Forzar latencia (chrome devtools throttling "offline" mid-request) → mensaje "está tardando" después de 2 min.

**Commit:** `refactor(frontend): useCallback/keys/timeout en evaluator + TTL en fingerprint`

---

### Bloque 6 — `TrustedHostMiddleware` (≈ 15 min)

**Cambios en `infrastructure/api/app_factory.py`:**

```python
from fastapi.middleware.trustedhost import TrustedHostMiddleware
import os

allowed_hosts = [h.strip() for h in os.getenv("ALLOWED_HOSTS", "*").split(",") if h.strip()]
app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)
```

- Default `*` mantiene el comportamiento actual en dev.
- `.env.example`: `ALLOWED_HOSTS=tesis.tu-dominio.com,www.tesis.tu-dominio.com` (comentado).

**Verificación:**
- `curl -H 'Host: evil.com' http://localhost/api/public/health` con `ALLOWED_HOSTS=localhost` → 400.
- Sin la env (default `*`) → 200.

**Commit:** `feat(api): TrustedHostMiddleware configurable por ALLOWED_HOSTS`

---

### Bloque 7 — Rate-limit con SlowAPI (≈ 90 min)

**Por qué último:** dependencia nueva, toca app factory + router; el resto del repo ya está limpio para integrar.

**Cambios:**
- `requirements.txt`: `slowapi>=0.1.9`.
- `infrastructure/api/rate_limit.py` (nuevo): `Limiter` configurado con `key_func` custom:

```python
def _client_key(request: Request) -> str:
    fp = request.headers.get("x-client-fingerprint")
    if fp:
        return f"fp:{fp[:64]}"
    return f"ip:{get_remote_address(request)}"
```

- `infrastructure/api/app_factory.py`:
  - `app.state.limiter = limiter`
  - `app.add_exception_handler(RateLimitExceeded, _rate_limit_handler)` (custom para devolver JSON `{"detail": "..."}` y header `Retry-After`).
  - `app.add_middleware(SlowAPIMiddleware)`.
- `infrastructure/api/routers/evaluator_public.py`:
  - `@limiter.limit(os.getenv("EVALUATOR_PAIRS_RATE_LIMIT", "5/minute"))` en `create_pair`.
  - `@limiter.limit(os.getenv("EVALUATOR_EVAL_RATE_LIMIT", "20/minute"))` en `submit_evaluation`.
  - Cap diario: segundo decorador `@limiter.limit("50/day")` / `"200/day"` (SlowAPI los AND-ea).

**Riesgo:** SlowAPI requiere que el endpoint reciba `request: Request` como primer arg después de path params. Ya está así en `create_pair`. ✅

**Verificación:**
- Script bash: `for i in {1..10}; do curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost/api/public/pairs -d '{}' -H 'content-type: application/json'; done` → primeros 5 = 200/400, resto = 429.
- Response 429 incluye header `Retry-After`.
- `.env.example` documenta las dos env vars.

**Commit:** `feat(evaluator-public): rate-limit con SlowAPI (5/min pairs, 20/min eval, caps diarios)`

---

## Checkpoints de verificación

Entre bloques, antes de pasar al siguiente:

| Después de... | Smoke test |
|---|---|
| Bloque 1 | `curl` con/sin env → 400/200 |
| Bloque 2 | `alembic upgrade && downgrade && upgrade` |
| Bloque 3 | golden path manual del flujo evaluador (1 pair completo, score, persistencia) |
| Bloque 4 | mismo golden path, mirar logs de mutex |
| Bloque 5 | `tsc --noEmit` + golden path en browser |
| Bloque 6 | `Host: evil` → 400 |
| Bloque 7 | script de 10 requests → 429 a partir del 6º |

**Antes del PR final:** docker compose down -v + up --build limpio + golden path completo.

## Riesgos identificados

1. **Bloque 2 (SET NULL)**: si algún query del admin asume FK not-null, rompe a tiempo de ejecución, no de schema. **Mitigación:** grep `story_generation_a_id` / `story_generation_b_id` en `infrastructure/repos/` antes de implementar.
2. **Bloque 5b (key change)**: si algún hook depende de `key={c.name}` para preservar foco/estado, cambiar la key fuerza remount. **Mitigación:** revisar refs/inputs dentro de la celda del personaje.
3. **Bloque 7 (SlowAPI con frontend behind proxy)**: si Vite dev server proxy enmascara la IP del cliente, en dev todos los requests parecen mismo cliente. **Mitigación:** documentar en `.env.example` que en dev conviene usar `x-client-fingerprint` (que SlowAPI prefiere por el `key_func`).

## Qué se puede paralelizar

- Bloque 5 (frontend) es independiente del resto: se podría hacer en paralelo si fuera un equipo. Solo developer → secuencial igual.
- Bloque 6 es independiente, podría ir en cualquier momento.

---

**Próximo paso:** review humana → si OK, paso a TASKS (descomposición fina por archivo + criterios de aceptación por tarea).

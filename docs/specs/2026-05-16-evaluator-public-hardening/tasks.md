# TASKS: Hardening de evaluator-public (pre-prod)

**Spec:** [`spec.md`](./spec.md)
**Plan:** [`plan.md`](./plan.md)
**Rama:** `feature/no-task/evaluator-public-hardening`
**Estado:** TASKS (pendiente OK humano antes de IMPLEMENT).

## Reglas no negociables (input explícito del humano)

1. **No modificar la lógica original.** El comportamiento del happy-path se mantiene bit-a-bit. Todos los cambios son aditivos: middleware, decoradores, gates en bordes, cleanup en error-paths, índice/FK en DB. Donde un bloque inevitablemente toca flujo (Bloque 3: rollback parcial), sólo se agrega lógica al **camino de error** — el happy-path queda idéntico.
2. **Todos los cambios deben ser testeados.** Cada bloque tiene una task explícita de "Verificar" que produce evidencia reproducible (script, spec Playwright, log de psql). No se commitea un bloque sin su task de verificación cerrada.

## Infra de tests disponible

- `tests/e2e/` — Playwright (suite existente, agregar specs nuevos `12-*` en adelante).
- No hay pytest. Para backend usamos scripts `scripts/test-hardening/*.sh` con curl. (Agregar pytest formal queda OUT — deuda en backlog.)
- DB: psql via `docker compose exec db psql -U postgres -d tesis -c "..."`.

## Convenciones

- **Una task = un commit** (cuando es código) o una verificación (cuando es test).
- Acceptance criteria SIEMPRE testeable (con comando concreto).
- Si una task escala a > ~5 archivos o > 1 h, partirla.

---

## Bloque 1 — Gate de `pair_type` server-side

### Task 1.1 — Implementar gate por env
- **Archivos:** `infrastructure/api/routers/evaluator_public.py`, `.env.example`.
- **Acceptance:**
  - Helper `_is_dev_mode()` lee `EVALUATOR_DEV_MODE` (truthy: `1`/`true`/`yes`/`on`).
  - En `create_pair`: si `body.pair_type is not None and not _is_dev_mode()` → `HTTPException(400, "pair_type override no disponible")`.
  - `.env.example`: línea `EVALUATOR_DEV_MODE=false  # espejo backend de VITE_EVALUATOR_DEV`.
- **Verificar:** `docker compose exec web python -m py_compile infrastructure/api/routers/evaluator_public.py` OK.
- **Commit:** `feat(evaluator-public): gatear pair_type override por EVALUATOR_DEV_MODE`.

### Task 1.2 — Script de test para el gate
- **Archivos:** `scripts/test-hardening/01-pair-type-gate.sh` (nuevo).
- **Acceptance:** script con dos casos:
  - `EVALUATOR_DEV_MODE=false`: POST con `pair_type` → 400.
  - `EVALUATOR_DEV_MODE=true`: POST con `pair_type` → 200 y body trae `debug`.
- **Verificar:** correr el script localmente, ambos casos pasan.

---

## Bloque 2 — Migración: índice + SET NULL

### Task 2.1 — Auditar dependencias de FK no-null
- **Acceptance:** grep `story_generation_a_id\|story_generation_b_id` en `infrastructure/repos/` y `infrastructure/api/routers/admin*.py`. Anotar en el commit message qué queries asumen not-null y cómo se manejan (filtrar `IS NOT NULL` o tolerar `None`).
- **Verificar:** comando grep + nota en el commit de la task 2.2.

### Task 2.2 — Crear migración Alembic 0012
- **Archivos:** `alembic/versions/20260516_0012_story_pairs_set_null_index.py` (nuevo), `infrastructure/db/models.py`.
- **Acceptance:**
  - `upgrade()`: create_index `ix_story_pairs_is_evaluated`; drop FKs `story_pairs.story_generation_a_id/_b_id` y recrearlas con `ondelete="SET NULL"`; columnas `nullable=True`.
  - `downgrade()`: revertir exactamente.
  - `models.py`: `ondelete="SET NULL"`, `nullable=True`, `index=True` en `is_evaluated`.
- **Commit:** `feat(db): índice is_evaluated y FK SET NULL en story_pairs (migración 0012)`.

### Task 2.3 — Verificación de la migración
- **Acceptance:**
  - `docker compose exec web alembic upgrade head` OK.
  - `docker compose exec db psql -U postgres -d tesis -c "\d story_pairs"` muestra el índice y `ON DELETE SET NULL` en ambas FKs.
  - `alembic downgrade -1 && alembic upgrade head` OK (idempotencia).
- **Verificar:** ejecutar los tres comandos, capturar output en el commit message si quedan dudas.

### Task 2.4 — Smoke E2E para regresión del admin
- **Archivos:** `tests/e2e/specs/12-admin-pairs-after-migration.spec.ts` (nuevo).
- **Acceptance:** spec que loggea como admin, lista pares y abre el detalle de uno. Confirma 200 OK (regresión por si SET NULL rompe algún query).
- **Verificar:** `cd tests/e2e && npx playwright test 12-admin-pairs-after-migration` pasa.

---

## Bloque 3 — Cancelación de future pendiente + regresión de no-huérfanos

> 📌 **Re-scope tras auditar el código (2026-05-16).** La review original asumía que `_generate_and_judge_one` persistía en DB y que un fallo dejaba huérfanos. **No es así:** la función NO persiste (línea 1344 del service), la persistencia es secuencial y monothread, dentro de una sola transacción, con `db.rollback()` ya presente. La lógica de datos ya es correcta y se respeta la regla "no modificar lógica original".
>
> El único problema real (menor) era que al fallar una rama, la otra seguía corriendo en el ThreadPoolExecutor gastando tokens LLM. Bloque 3 ahora sólo agrega un `fut.cancel()` best-effort en el error path y un test de regresión.

### Task 3.1 — Cancelar future pendiente en error path
- **Archivos:** `infrastructure/services/story_generation_service.py`.
- **Acceptance:**
  - Tras submit de ambos futures, esperar A con try/except: si raise, `fut_b.cancel()` y re-raise. Idem para B.
  - Cancelación best-effort (concurrent.futures no soporta interrupción real si B ya empezó).
  - Happy-path (ambos `fut.result()` OK) sin cambios funcionales.
- **Commit:** `fix(evaluator-public): cancelar future pendiente cuando una rama falla`.

### Task 3.2 — ~~Fault injection~~ (eliminada por re-scope)
- No se agrega hook de fault injection: requeriría modificar código de producción para tests, y la lógica de rollback ya existe y es correcta (cubierta por la task 3.3).

### Task 3.3 — Regresión de no-huérfanos
- **Acceptance:** correr `tests/e2e/specs/11-persistence-invariants.spec.ts`. Si pasa, ningún flujo previo dejó huérfanos en la DB → el rollback existente sigue funcionando.
- **Verificar:** `npx playwright test 11`.

---

## Bloque 4 — Mutex en cache (timeout descartado)

### Task 4.1 — Mutex en `_load_presets()`
- **Archivos:** `infrastructure/services/story_generation_service.py`.
- **Acceptance:** `threading.Lock` module-level; `with _PRESETS_LOCK:` envuelve la lectura de mtime + decisión de reload + reescritura.
- **Commit:** junto a la task 4.3.

### Task 4.2 — ~~Timeout 504 explícito~~ (descartada)
- **Por qué:** `with ThreadPoolExecutor` llama `shutdown(wait=True)` en `__exit__` y bloquea hasta que los workers terminen. Aunque `fut.result(timeout=N)` raise, el `with` espera al worker antes de devolver control → el 504 no se entrega antes de que el LLM termine. Implementarlo correctamente requiere refactorizar a executor sin `with` + `shutdown(wait=False, cancel_futures=True)`, lo que cae bajo "modificar lógica original" y queda fuera de scope.
- **Mitigación alternativa:** SlowAPI (Bloque 7) limita la cantidad de requests concurrentes, conteniendo el peor caso. Si más adelante se quiere timeout real, refactor dedicado.

### Task 4.3 — Test de concurrencia del cache
- **Archivos:** `scripts/test-hardening/04a-cache-concurrency.sh` (nuevo).
- **Acceptance:** dispara 40 GET /presets con concurrencia 8 mientras `touch` reescribe el JSON 5 veces. Logs sin `Traceback`/`KeyError`/`AttributeError`/`TypeError`.
- **Verificar:** correr el script (OK 2026-05-16).

### Task 4.4 — ~~Test de timeout~~ (descartada)
- Cae con 4.2 — no hay timeout que testear.

---

## Bloque 5 — Frontend

### Task 5.1 — Limpieza de `credentials` + TTL fingerprint
- **Archivos:** `frontend/src/lib/api.ts`.
- **Acceptance:**
  - `fetchJson` default `credentials: "same-origin"`; pasar `"include"` SÓLO desde los wrappers que lo necesitan (auth, me, admin). Identificarlos por grep en una iteración.
  - Fingerprint: storage value pasa a JSON `{"fp": "...", "issuedAt": <ms>}`. Helper `publicEvaluatorFingerprintHeaders()` rota si `Date.now() - issuedAt > 7*24*60*60*1000`. Compatible con valor legacy string (parse fallido → rotar).
- **Verificar:** `cd frontend && npx tsc --noEmit` OK.
- **Commit:** parte del commit de la task 5.3.

### Task 5.2 — `useCallback` + keys estables + timeout visual
- **Archivos:** `frontend/src/pages/EvaluatorApp.tsx`, `frontend/src/components/GenerationProgress.tsx` (si aplica).
- **Acceptance:**
  - `onChangeA`/`onChangeB` envueltos en `useCallback` con deps mínimas.
  - `characters.map((c, idx) => ..., key={`${idx}-${slugify(c.name)}`})`. `slugify` simple inline.
  - `GenerationProgress`: prop opcional `onTimeout?: () => void` + `timeoutMs?: number` (default 120_000). Tras el timeout, mostrar mensaje "Está tardando más de lo normal." + botón "Reintentar" (handler ya existe en el padre, pasarlo como prop).
- **Commit:** parte del commit de la task 5.3.

### Task 5.3 — Verificación Playwright
- **Archivos:** `tests/e2e/specs/13-evaluator-ux-hardening.spec.ts` (nuevo).
- **Acceptance:**
  - Caso 1: cargar `/evaluador`, generar par (golden path), puntuar A, verificar via DevTools (o `data-rendered-at` opcional) que la card B no re-renderiza. **Nota:** si DevTools Profiler no es scriptable, basta con cubrir el golden path y dejar comentario "verificar manualmente con Profiler".
  - Caso 2: mockear respuesta `/api/public/pairs` con delay >130s (`route.continue()` con sleep o `route.fulfill()` diferido) → mensaje "está tardando" visible.
- **Verificar:** `npx playwright test 13` verde.
- **Commit:** `refactor(frontend): useCallback/keys/timeout en evaluator + TTL en fingerprint`.

---

## Bloque 6 — `TrustedHostMiddleware`

### Task 6.1 — Agregar middleware configurable
- **Archivos:** `infrastructure/api/app_factory.py`, `.env.example`.
- **Acceptance:**
  - `ALLOWED_HOSTS=*` por default (mantiene comportamiento actual en dev).
  - `add_middleware(TrustedHostMiddleware, allowed_hosts=...)`.
  - `.env.example` con ejemplo comentado para prod.
- **Commit:** `feat(api): TrustedHostMiddleware configurable por ALLOWED_HOSTS`.

### Task 6.2 — Test del middleware
- **Archivos:** `scripts/test-hardening/06-trusted-host.sh` (nuevo).
- **Acceptance:** script con dos casos:
  - `ALLOWED_HOSTS=localhost`: `curl -H 'Host: evil.com' /api/public/health` → 400.
  - `ALLOWED_HOSTS=*`: mismo curl → 200.
- **Verificar:** ambos casos pasan.

---

## Bloque 7 — Rate-limit con SlowAPI

### Task 7.1 — Agregar dependencia
- **Archivos:** `requirements.txt`.
- **Acceptance:** `slowapi>=0.1.9`. `docker compose build` OK.
- **Commit:** parte del commit de la task 7.3.

### Task 7.2 — Setup limiter + handler
- **Archivos:** `infrastructure/api/rate_limit.py` (nuevo), `infrastructure/api/app_factory.py`.
- **Acceptance:**
  - `key_func` prefiere `x-client-fingerprint` (truncado a 64 chars) sobre IP.
  - Handler custom para `RateLimitExceeded` devuelve JSON `{"detail":"..."}` + header `Retry-After`.
  - `SlowAPIMiddleware` registrado.
- **Commit:** parte del commit de la task 7.3.

### Task 7.3 — Decoradores en endpoints públicos
- **Archivos:** `infrastructure/api/routers/evaluator_public.py`, `.env.example`.
- **Acceptance:**
  - `create_pair`: `@limiter.limit(env("EVALUATOR_PAIRS_RATE_LIMIT","5/minute"))` + `@limiter.limit("50/day")`.
  - `submit_evaluation`: `@limiter.limit(env("EVALUATOR_EVAL_RATE_LIMIT","20/minute"))` + `@limiter.limit("200/day")`.
  - `.env.example` documenta las dos env vars.
- **Commit:** `feat(evaluator-public): rate-limit con SlowAPI (5/min pairs, 20/min eval, caps diarios)`.

### Task 7.4 — Test del rate-limit
- **Archivos:** `scripts/test-hardening/07-rate-limit.sh` (nuevo).
- **Acceptance:** loop de 10 POST /pairs → primeros 5 con status 200/400/502 (cualquier no-429), restantes con 429 + header `Retry-After`.
- **Verificar:** correr el script, contar `grep -c 429`.

---

## Pre-PR final

### Task X.1 — Smoke completo
- **Acceptance:**
  - `docker compose down -v && docker compose up --build` limpio.
  - Golden path completo del evaluador en browser (generar 1 par, puntuar, submit).
  - `npx playwright test` suite entera verde.
- **Verificar:** todos los pasos OK.

### Task X.2 — Actualizar docs
- **Archivos:** `docs/EVALUATOR_DATA.md`, `docs/PRE_PROD_REVIEW.md`.
- **Acceptance:** marcar como cerrados los ítems atacados; agregar referencia a esta spec.
- **Commit:** `docs(evaluator): cerrar ítems pre-prod cubiertos en hardening`.

### Task X.3 — Abrir PR
- **Acceptance:** PR desde `feature/no-task/evaluator-public-hardening` → `feature/no-task/evaluator-public`. Body referencia spec + plan + tasks. Lista los 7 commits con resumen.

---

**Próximo paso:** review humana → si OK, paso a IMPLEMENT (arranco por Bloque 1).

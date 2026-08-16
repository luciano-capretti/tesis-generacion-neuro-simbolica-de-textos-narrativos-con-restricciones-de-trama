# Spec: Hardening de evaluator-public (pre-prod)

**Rama:** `feature/no-task/evaluator-public-hardening` (sale de `feature/no-task/evaluator-public`)
**Origen:** code review sobre PR #24.
**Estado:** SPECIFY (pendiente OK humano antes de avanzar a PLAN).

## Objetivo

Cerrar los huecos que separan al flujo `evaluator-public` de poder exponer una URL pública real para evaluadores externos de la tesis. Hoy el endpoint es funcional pero:

- cualquier script puede quemar la cuota de OpenAI/Gemini en minutos (no hay rate-limit),
- una falla parcial en la generación del par deja `story_generations` huérfanos,
- el `pair_type` override (que en el frontend es dev-only) sigue siendo aceptado por el backend,
- hay race condition en el cache de presets,
- borrados ON CASCADE pueden perder evaluaciones humanas (el dato más caro del estudio).

**Usuario objetivo:** evaluadores externos anónimos puntuando pares de cuentos vía URL pública.

**Éxito = la URL puede publicarse sin riesgo razonable de abuso económico, pérdida de datos o inconsistencia.**

## Supuestos

1. El deploy final puede quedar en mismo origen (SPA servida por FastAPI) o separado (Vercel + Railway). **A definir cuando se decida hosting**; mientras tanto, `TrustedHostMiddleware` con env var configurable.
2. SlowAPI in-memory es aceptable como backend de rate-limit. Si más adelante se escala horizontalmente se migra a Redis — no es bloqueador ahora.
3. No hay datos legacy en prod (la URL nunca se expuso). Toda migración asume rows controlados; no requiere backfill.
4. El generador en prod es `gpt-5.5` y el juez `gemini-3.1-pro-preview` (fijos por env / hardcode existente). Esta spec no toca eso.

→ Corregir cualquier supuesto antes de avanzar a PLAN.

## Alcance (in)

### Backend

1. **`pair_type` override gateado por env** — `infrastructure/api/routers/evaluator_public.py`. Si la env `EVALUATOR_DEV_MODE` no está activa, ignorar/rechazar el campo. 400 explícito en prod.
2. **Rollback parcial en `generate_evaluator_pair`** — `infrastructure/services/story_generation_service.py`. Si un future del `ThreadPoolExecutor` falla después de que el otro persistió, marcar el huérfano como inválido (soft-delete o eliminar) y propagar 500 limpio.
3. **Mutex en `_load_presets()`** — `threading.Lock` para el cache por mtime.
4. **Timeout en `concurrent.futures.wait()`** — devolver `504 Gateway Timeout` con mensaje explícito si la generación tarda más de N segundos (N configurable, default 180s).
5. **Migración Alembic**:
   - `CREATE INDEX ON story_pairs (is_evaluated)`.
   - Cambiar FK `story_pairs.story_generation_a/b_id` de `ON DELETE CASCADE` a `ON DELETE SET NULL`.
6. **Rate-limit con SlowAPI**:
   - `POST /api/public/pairs` → `5/min/IP`.
   - `POST /api/public/pairs/{id}/evaluation` → `20/min/IP`.
   - Cap diario por `client_fingerprint`: máx 50 `/pairs` y 200 `/evaluation` por día.
   - 429 con `Retry-After`.
7. **`TrustedHostMiddleware`** — `infrastructure/api/app_factory.py` con env `ALLOWED_HOSTS` (lista separada por comas). Default permisivo en dev.

### Frontend

8. **`useCallback`** en los `onChange` que se pasan a `RubricCard` memoizada (`EvaluatorApp.tsx`).
9. **Keys estables** en `characters.map(...)` — usar `${idx}-${slug(name)}` en vez de `c.name`.
10. **Timeout visual** en `GenerationProgress` — si pasan >120s sin respuesta, mostrar "Está tardando más de lo normal. Reintentar.".
11. **Sacar `credentials: "include"`** en los `fetchJson` de los endpoints `/api/public/*` (no usan cookie).
12. **Rotación semanal del `x-client-fingerprint`** en `localStorage` (TTL 7 días, refresh on demand).

## Alcance (out — deuda explícita)

- Split de `EvaluatorApp.tsx` en múltiples archivos (refactor cosmético, sin valor de producto inmediato).
- i18n de `AdminPairs.tsx` / `AdminPairDetail.tsx`.
- Captcha (esperamos a ver si el rate-limit alcanza).
- Migrar SlowAPI a Redis (cuando se escale horizontalmente).
- Cambiar topología de hosting (separar SPA/API).

## Stack

- Python 3.11 + FastAPI + SQLAlchemy + Alembic + PostgreSQL.
- SlowAPI `>=0.1.9`.
- React 18 + Vite + TypeScript.

## Comandos

```bash
docker compose up --build
docker compose exec -e PYTHONPATH=/app web python -m py_compile <archivo.py>
docker compose exec -e PYTHONPATH=/app web alembic upgrade head
cd frontend && npx tsc --noEmit
```

## Estructura del proyecto (archivos afectados)

```
infrastructure/api/routers/evaluator_public.py        (pair_type gate, decoradores rate-limit)
infrastructure/api/app_factory.py                     (TrustedHost, setup de SlowAPI)
infrastructure/services/story_generation_service.py   (rollback parcial, mutex de cache, timeout en wait)
infrastructure/db/migrations/versions/<nueva>.py      (índice + SET NULL)
infrastructure/db/models.py                           (ondelete='SET NULL', index=True)
frontend/src/pages/EvaluatorApp.tsx                   (useCallback, keys, timeout visual)
frontend/src/lib/api.ts                               (limpieza de credentials)
frontend/src/lib/clientFingerprint.ts (o equivalente) (TTL 7d)
.env.example                                          (EVALUATOR_DEV_MODE, ALLOWED_HOSTS, *_RATE_LIMIT)
requirements.txt                                      (+slowapi)
```

## Estilo de código

- Comentarios sólo cuando el porqué no es obvio.
- Errores LLM tipados (`openai.AuthenticationError`, etc.), nada de string-sniff.
- Logs `logger.exception(..., extra={"run_id": ..., "pair_id": ..., ...})`.
- Excepciones de dominio nuevas en el módulo afectado (no `ValueError` genéricos).

## Estrategia de testing

- **Manual / curl-based** para rate-limit (script que dispare 10 `/pairs` seguidos y verifique 429).
- **psql** para verificar migración (`\d story_pairs` debe mostrar el índice y `ON DELETE SET NULL`).
- **Test E2E manual** del flujo evaluador en docker post-cambios (golden path + 1 caso de error inducido en el par).
- `npx tsc --noEmit` y `py_compile` antes de cada commit.

## Límites

- **Siempre:** validar con `py_compile` + `tsc` antes de commitear; migración con `downgrade()` real; logs estructurados.
- **Preguntar primero:** cambiar el modelo del generador o juez; agregar dependencias nuevas más allá de SlowAPI; tocar schema de `pair_evaluations` o `story_pairs` por fuera de los cambios listados.
- **Nunca:** subir secrets; bumpear `FLOW_VERSION` del onboarding (no estamos en prod aún); hacer `--no-verify` en commits.

## Criterios de éxito

Por ítem (todos verificables manualmente o por log):

1. `POST /api/public/pairs` con `pair_type` en prod → 400 con mensaje claro.
2. Forzar excepción en una rama del par → no quedan `story_generations` huérfanos (la query `WHERE source='evaluator_public' AND id NOT IN (SELECT story_generation_a_id FROM story_pairs UNION SELECT story_generation_b_id FROM story_pairs)` debe devolver 0).
3. `_load_presets()` con dos requests concurrentes + reescritura del JSON → no aparecen logs de inconsistencia; ambos requests ven la misma versión.
4. `concurrent.futures.wait(timeout=180)` excedido → 504 con cuerpo JSON `{"detail": "..."}`.
5. `\d story_pairs` muestra `is_evaluated_idx` y FK con `ON DELETE SET NULL`. `alembic downgrade -1 && alembic upgrade head` no rompe.
6. Script `for i in 1..10: POST /pairs` → primeros 5 OK (o lo que indique la config), resto 429 con `Retry-After`.
7. `Host: evil.com` → 400 con `Invalid host header`.
8. React DevTools Profiler: `RubricCard` no re-renderiza al cambiar el score del otro lado.
9. Crear preset con dos personajes de mismo nombre → no warning de React.
10. Inducir colgada >120s → mensaje "está tardando" visible.
11. Network tab en `/api/public/*` → request sin `Cookie`/`credentials`.
12. `localStorage` del fingerprint con TTL → tras 7d se rota.

## Preguntas abiertas

- ¿Hosting final mismo-origen o separado? (Afecta CORS pero no esta spec).
- Threshold del cap diario por fingerprint: 50 `/pairs` / 200 `/evaluation` es conjetura; ¿valor concreto del experimento?

---

**Próximo paso:** review humana de esta spec → si OK, paso a la fase PLAN.

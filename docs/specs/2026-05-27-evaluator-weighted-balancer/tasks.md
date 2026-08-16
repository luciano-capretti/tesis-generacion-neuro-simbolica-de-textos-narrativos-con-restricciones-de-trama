# Tasks: Balanceador configurable + reserva atómica del evaluador público

> Fase TASKS del workflow `spec-driven-development`. Deriva de [`./plan.md`](./plan.md).
> Pendiente de OK humano antes de IMPLEMENT. Orden = dependencias, no importancia.

## Fase A — Fundaciones (DB)

- [ ] **A1 — Modelos ORM de reserva y config**
  - Acceptance: `EvaluatorPresetReservation` y `EvaluatorBalanceConfig` definidos con los campos
    del plan; exportados en `src/core/db/models/__init__.py`; reusan el ENUM `pair_type`.
  - Verify: `docker compose ... py_compile` del módulo + import desde `src.core.db.models`.
  - Files: `src/core/db/models/evaluator_balance_models.py`, `src/core/db/models/__init__.py`.

- [ ] **A2 — Columna `generation_model` en `StoryPair`**
  - Acceptance: `StoryPair.generation_model: Mapped[str | None]` (String(120), nullable).
  - Verify: import OK; el modelo refleja la columna.
  - Files: `src/core/db/models/pairing_models.py`.

- [ ] **A3 — Migración Alembic**
  - Acceptance: crea las 2 tablas + la columna; índice parcial `(expires_at) WHERE consumed_at
    IS NULL`; `CHECK (id = 1)` en config; backfill de `story_pairs.generation_model` desde
    `story_a_id → story_generations.generation_model`; `downgrade` revierte todo.
  - Verify: `alembic upgrade head` y `alembic downgrade -1` limpios en DB ephemeral;
    `tests/unit/db/test_enums_pg_sync.py` sigue verde.
  - Files: `alembic/versions/xxxx_evaluator_balance.py`.

- [ ] **A4 — Env var del TTL**
  - Acceptance: `evaluator_reservation_ttl_minutes: int = 15` en `Settings` (sección
    Evaluator-public), leída vía `settings`.
  - Verify: `py_compile`; un test que la lee.
  - Files: `src/core/config.py`.

## Fase B — Núcleo de balanceo (lógica pura, sin HTTP)

- [ ] **B1 — `pick_weighted` + helpers de distribución**
  - Acceptance: `pick_weighted(counts, target_pct, options)` elige mayor déficit
    `target_share − current_share` (déficit redondeado a 6 decimales), tie-break `random.choice`;
    con counts en cero elige el de mayor target.
  - Verify: unit — uniforme reproduce min-count; sesgado converge sobre N iters (tolerancia +
    semilla fija); counts en cero.
  - Files: `src/domains/stories/services/story/balancing.py`, `tests/unit/stories/test_balancing.py`.

- [ ] **B2 — `current_counts` (story_pairs + reservas abiertas)**
  - Acceptance: devuelve `{preset|pair_type|model: {option: int}}` sumando `story_pairs`
    committeados + reservas con `consumed_at IS NULL AND expires_at > now()`; ignora
    vencidas/consumidas.
  - Verify: unit con fixtures de pares + reservas en distintos estados.
  - Files: `balancing.py`, `tests/unit/stories/test_balancing.py`.

- [ ] **B3 — `resolve_targets` (config → targets normalizados)**
  - Acceptance: lee `EvaluatorBalanceConfig`; opciones faltantes se completan uniforme; cada
    dimensión normaliza a 1.0; sin fila → uniforme puro.
  - Verify: unit — sin config = uniforme; config parcial se rellena y normaliza.
  - Files: `balancing.py`, `tests/unit/stories/test_balancing.py`.

- [ ] **B4 — `reserve_assignment` (sección crítica con advisory lock)**
  - Acceptance: bajo `pg_advisory_xact_lock(<key fija>)`, lee counts+targets, `pick_weighted`
    por las 3 dimensiones, inserta la reserva (`expires_at = now + TTL`), commit; devuelve la
    reserva. El lock se libera al cerrar la txn (no envuelve generación).
  - Verify: unit — dos llamadas secuenciales con ≥2 slots → presets distintos; la reserva queda
    con `expires_at` correcto y `consumed_at` null.
  - Files: `balancing.py`, `tests/unit/stories/test_balancing.py`.

- [ ] **B5 — Repo de config admin (read/update)**
  - Acceptance: `read_balance_config(db)` (devuelve targets o defaults) y
    `update_balance_config(db, *, targets, user_id)` (upsert de la fila singleton).
  - Verify: unit — read sin fila = default; update persiste y re-lee.
  - Files: `src/domains/admin/repositories/balance_repository.py` (+ export),
    `tests/unit/admin/test_balance_repository.py`.

## Fase C — HTTP backend

- [ ] **C1 — `/presets/next` reserva**
  - Acceptance: llama `reserve_assignment`; responde `{reservation_id, preset_id, next_preset_id}`
    (`next_preset_id == preset_id` por compat); si DB falla, log + `{reservation_id: null,
    next_preset_id: null}` (FE cae a random local).
  - Verify: test del endpoint — devuelve reservation_id + preset_id; error de DB no rompe.
  - Files: `src/api/routers/evaluator_public.py`, `tests/unit/...`.

- [ ] **C2 — `POST /pairs` consume `reservation_id`**
  - Acceptance: schema gana `reservation_id?`; `generate_evaluator_pair` nuevo param
    `reservation_id`. Reserva válida (abierta) → usa su terna; tras commit del par set
    `consumed_at=now`, `pair_id`. Inválida/ausente → fallback al sorteo actual (no 400).
    Persistir `generation_model` en `story_pairs`.
  - Verify: tests — con reservation_id usa la terna exacta y marca consumida; sin él usa fallback;
    vencida → fallback + log.
  - Files: `src/api/routers/evaluator_public.py`,
    `src/domains/stories/services/story/pairs.py`, `tests/unit/stories/test_pairs.py`.

- [ ] **C3 — Endpoints admin de balanceo**
  - Acceptance: `GET /api/admin/evaluator/balance` → `{targets, current}` (objetivo + distribución
    real); `PUT` valida cada dimensión suma ≈100 (±tol) y persiste vía repo; ambos detrás de
    `AdminUser` (403 sin admin); `PUT` audita con evento nuevo.
  - Verify: tests — GET default uniforme; PUT válido persiste; PUT inválido (no suma 100) → 422;
    sin admin → 403.
  - Files: `src/api/routers/admin.py`, `src/core/audit_events.py`, `tests/unit/admin/...`.

## Fase D — Frontend evaluador

- [ ] **D1 — Tipos + cliente**
  - Acceptance: `PublicNextPresetResponse` gana `reservation_id: string | null`;
    `PublicPairCreatePayload` gana `reservation_id?: string`.
  - Verify: `tsc --noEmit`.
  - Files: `frontend/src/lib/api.ts`, `frontend/src/lib/api.legacy.ts`.

- [ ] **D2 — Flujo: guardar y mandar `reservation_id`**
  - Acceptance: `useNextPresetId` expone `reservation_id`; `useEvaluatorFlow` lo guarda y lo
    manda en `createPair`; `again()` lo limpia; dev mode no reserva.
  - Verify: `pnpm test` de `useEvaluatorFlow`; handler MSW devuelve reservation_id.
  - Files: `frontend/src/api/queries/evaluator.ts`, `frontend/src/hooks/useEvaluatorFlow.ts`,
    `frontend/src/test/handlers.ts`, `*.test.tsx`.

## Fase E — Frontend panel admin

- [ ] **E1 — Cliente + query/mutation admin**
  - Acceptance: funciones `getEvaluatorBalance` / `putEvaluatorBalance` + hooks React Query.
  - Verify: `tsc --noEmit`.
  - Files: `frontend/src/lib/api(.legacy).ts`, `frontend/src/api/queries/admin*.ts`.

- [ ] **E2 — Panel de balanceo (sliders)**
  - Acceptance: 3 grupos de sliders (12 presets agrupados por trama 3×4, 3 pair_types, 2 modelos),
    normalización a 100% por grupo, "actual vs objetivo" en solo-lectura, botón guardar, "reset a
    uniforme"; i18n es+en; primitives + tokens; preserva el look del admin.
  - Verify: `tsc --noEmit` + `pnpm test` de componente; smoke en `/admin`.
  - Files: `frontend/src/pages/Admin/...`, claves i18n.

## Fase F — Docs + cierre

- [ ] **F1 — Documentación**
  - Acceptance: `evaluator-data.md` documenta reserva, TTL, balanceo ponderado y panel; carry-over
    si algo de "fuera de alcance" merece seguimiento.
  - Verify: lectura.
  - Files: `docs/architecture/evaluator-data.md`, `docs/process/carry-over.md`.

- [ ] **F2 — Verificación end-to-end + commit único**
  - Acceptance: `ruff check`+`format` limpios; `pytest tests/unit/{stories,evaluation,admin}` y
    `tsc --noEmit`+`pnpm test` verdes; `mypy` canarios sin regresión; smoke real (2 pestañas →
    tramas distintas; targets sesgados driftean; default uniforme). Spec+plan+tasks + código en
    **un solo commit** (Conventional Commits, sin `Co-Authored-By`), push.
  - Verify: comandos de la sección Comandos del spec.
  - Files: todo lo anterior.

## Notas de seguimiento (IMPLEMENT)

- Registrar en `./notas.md` cualquier hallazgo/desvío durante la implementación.
- Recordatorio operativo: en prod (Railway) los targets parten uniformes; el panel los ajusta en
  caliente sin deploy.

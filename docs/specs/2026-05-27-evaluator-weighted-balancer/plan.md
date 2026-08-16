# Plan: Balanceador configurable + reserva atómica del evaluador público

> Fase PLAN del workflow `spec-driven-development`. Implementa [`./spec.md`](./spec.md).
> Pendiente de OK humano antes de pasar a TASKS.

## Resumen de la arquitectura propuesta

Tres piezas que se apoyan en un mismo modelo de datos:

1. **Reserva atómica** (`EvaluatorPresetReservation`): al entrar a la landing, el server elige
   y **reserva** una terna `(preset_id, pair_type, generation_model)` dentro de una sección
   crítica serializada por `pg_advisory_xact_lock`. Devuelve `reservation_id` + `preset_id`. La
   reserva tiene `expires_at` (TTL env var, default 15 min). Al hacer "Generar", el FE manda el
   `reservation_id`; el BE consume la terna reservada, genera el par y marca la reserva
   `consumed_at` + linkea `pair_id`. Si no llega `reservation_id` o está vencida/consumida →
   fallback al sorteo on-the-fly actual (compat).

2. **Balanceo ponderado** (`pick_weighted`): para cada dimensión independiente —preset (12),
   pair_type (3), modelo (2)— se calcula la distribución actual (`story_pairs` committeados +
   reservas abiertas) y se elige la opción con mayor déficit `target_share − current_share`,
   tie-break random. Con targets uniformes reproduce el min-count actual.

3. **Config admin** (`EvaluatorBalanceConfig`, fila singleton): targets % por dimensión, editables
   vía `GET/PUT /api/admin/evaluator/balance` (auth `AdminUser`) y un panel con sliders. Default
   uniforme.

### Por qué `story_pairs` gana una columna `generation_model`

Hoy `story_pairs` ya tiene `preset_id` y `pair_type`, pero el modelo vive en
`story_generations.generation_model` (no a nivel par). Como el modelo es **un solo por par**
(decisión del PR #96), denormalizarlo en `story_pairs.generation_model` hace que las 3 consultas
de balanceo salgan directo de una tabla, sin JOINs. La migración lo agrega `nullable` y backfillea
los pares existentes desde `story_a_id → generation_model`.

## Modelo de datos (migración Alembic nueva)

```
evaluator_preset_reservations
├─ id (UUID PK)
├─ preset_id (String(64), NOT NULL)
├─ pair_type (ENUM pair_type, NOT NULL)            # reusa el PG type existente
├─ generation_model (String(120), NOT NULL)
├─ client_fingerprint (Text, nullable)
├─ created_at (timestamptz, server_default now, index)
├─ expires_at (timestamptz, NOT NULL, index)        # filtro de reservas abiertas
├─ consumed_at (timestamptz, nullable)
└─ pair_id (FK story_pairs.id ON DELETE SET NULL, nullable, index)
   # "reserva abierta" = consumed_at IS NULL AND expires_at > now()
   # índice parcial sugerido: (expires_at) WHERE consumed_at IS NULL

evaluator_balance_config            # fila singleton (id fijo = 1, CHECK id=1)
├─ id (SmallInt PK, CHECK id = 1)
├─ presets_target_json (JSONB, nullable)    # {preset_id: pct}; null = uniforme
├─ pair_types_target_json (JSONB, nullable) # {"0v3": pct, ...}
├─ models_target_json (JSONB, nullable)     # {"<openai_model>": pct, "<gemini_model>": pct}
├─ updated_by (FK users.id ON DELETE SET NULL, nullable)
└─ updated_at (timestamptz, server_default now)

story_pairs
└─ + generation_model (String(120), nullable)   # backfill desde story_a generation
```

- Migración **reversible**: `downgrade` dropea las 2 tablas y la columna. Sin pérdida de datos
  (todo lo nuevo). No se toca ningún PG ENUM (se reusa `pair_type`).
- Modelos ORM en `src/core/db/models/evaluator_balance_models.py`; export en
  `src/core/db/models/__init__.py`. Column nueva en `pairing_models.py:StoryPair`.

## Componentes y orden de implementación

Orden por dependencias (cada bloque verificable solo):

### Fase A — Fundaciones (DB)
1. Modelos ORM (`evaluator_balance_models.py`) + `StoryPair.generation_model`.
2. Migración autogenerada + ajuste manual (índice parcial, CHECK id=1, backfill de
   `generation_model`). Verificar `upgrade`/`downgrade` en DB ephemeral.
3. Env var `evaluator_reservation_ttl_minutes` en `config.py` (default 15).

### Fase B — Núcleo de balanceo (sin HTTP)
4. `src/domains/stories/services/story/balancing.py` (módulo nuevo, lógica pura):
   - `pick_weighted(counts, target_pct, options) -> str` (algoritmo de déficit, tie-break random).
   - `current_counts(db) -> {dimension: {option: int}}`: `story_pairs` + reservas abiertas,
     por las 3 dimensiones.
   - `resolve_targets(db) -> {dimension: {option: pct}}`: lee `EvaluatorBalanceConfig`, completa
     con uniforme las opciones faltantes y normaliza.
5. `reserve_assignment(db, *, fingerprint) -> Reservation`: bajo `pg_advisory_xact_lock(key)`,
   lee counts + targets, `pick_weighted` por dimensión, inserta la reserva, commit. **El lock se
   suelta al cerrar la transacción de la reserva — NUNCA se sostiene durante la generación LLM.**
6. Repo de config: `read_balance_config` / `update_balance_config` (en `src/domains/admin/`).

### Fase C — HTTP backend
7. `evaluator_public.py`:
   - `/presets/next` → ahora `reserve_assignment`; responde `{reservation_id, preset_id}`
     (mantiene `next_preset_id` por compat, = `preset_id`).
   - `POST /pairs` → schema gana `reservation_id?`; `generate_evaluator_pair` lo consume.
8. `pairs.py:generate_evaluator_pair`:
   - Nuevo param `reservation_id`. Si viene y es válida (abierta): usar su terna; tras el commit
     del par, set `consumed_at=now`, `pair_id`. Si inválida/ausente: sorteo actual (fallback).
   - Persistir `generation_model` también en `story_pairs`.
9. `admin.py`: `GET /api/admin/evaluator/balance` (targets + distribución actual) y
   `PUT` (valida cada dimensión suma ≈100±tol, persiste, audita con evento nuevo).

### Fase D — Frontend evaluador
10. `lib/api(.legacy).ts`: `PublicNextPresetResponse` gana `reservation_id`;
    `PublicPairCreatePayload` gana `reservation_id?`.
11. `api/queries/evaluator.ts` + `useEvaluatorFlow.ts`: guardar `reservation_id` del next-query,
    mandarlo en `createPair`. Limpiar en `again()`. Dev mode sin reserva.

### Fase E — Frontend admin (panel)
12. Cliente admin (`lib/api`) + query/mutation (`api/queries/admin`).
13. Página/panel de balanceo en `frontend/src/pages/Admin`: 3 grupos de sliders (12 + 3 + 2),
    normalización a 100% por grupo, "actual vs objetivo" en solo-lectura, botón guardar. i18n
    es+en, primitives, tokens (preservar look del admin).

### Fase F — Docs + cierre
14. `docs/architecture/evaluator-data.md`: documentar reserva, TTL, balanceo ponderado, panel.
15. `docs/process/carry-over.md`: si algo queda afuera (ver "Fuera de alcance").

## Testing (paralelo a cada fase)

- **B (núcleo):** `pick_weighted` uniforme == min-count; targets sesgados convergen (N iters,
  tolerancia); déficit con counts en cero. `current_counts` suma reservas abiertas e ignora
  vencidas/consumidas. `resolve_targets` rellena uniforme + normaliza.
- **C (reserva/consumo):** dos reservas "concurrentes" (secuenciales bajo lock) con ≥2 slots →
  presets distintos; reserva vencida no se reusa pero libera slot; consumir linkea `pair_id`;
  `/pairs` sin reservation_id usa fallback; con reservation_id usa la terna exacta.
- **C (admin):** GET default uniforme; PUT valida suma y auth `AdminUser` (403 sin admin); audita.
- **D/E (FE):** `useEvaluatorFlow` guarda/manda reservation_id; panel normaliza sliders y
  pinta actual vs objetivo (tests de componente).
- **Smoke real:** dos pestañas simultáneas → tramas distintas; setear 70/30 modelo y ver el
  drift en DB; default → uniforme.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Sostener el advisory lock durante la generación LLM (serializaría todo) | El lock vive SOLO en la txn de `reserve_assignment` (select+insert). La generación ocurre después, en `/pairs`, sin lock. |
| Igualdad de floats en el tie-break de déficit | Redondear el déficit a N decimales antes de comparar (`round(.., 6)`). |
| Reserva huérfana si el user nunca llama `/pairs` | TTL + filtro `expires_at > now()`: deja de contar al vencer (Caso B1 auto-corrige). |
| `reservation_id` vencido enviado a `/pairs` | No 400: log + fallback al sorteo on-the-fly. |
| Modelo null en pares viejos para el conteo | Backfill en la migración; los pocos que queden null no suman a ningún bucket de modelo. |
| Flakiness del test estadístico de convergencia | Tolerancia amplia + semilla fija de `random` en el test. |
| 12 sliders de preset abruman la UI | Agruparlos visualmente por trama (3×4) y permitir "reset a uniforme". |
| Lock contention si el key es global | Key dedicada del balanceador (constante), no global; sección crítica de milisegundos. |

## Qué se puede paralelizar

- Fase B (núcleo puro) y el repo de config (B6) son independientes del HTTP.
- Fase D depende del contrato de C7/C8; Fase E depende de C9. FE y BE de admin pueden ir en
  paralelo una vez fijado el contrato.

## Checkpoints de verificación

1. Tras Fase A: `alembic upgrade head` + `downgrade -1` limpios en DB ephemeral.
2. Tras Fase B: unit del núcleo en verde (sin HTTP).
3. Tras Fase C: tests de reserva/consumo/admin en verde; `mypy` canarios sin regresión.
4. Tras Fase D/E: `tsc --noEmit` + `pnpm test` verdes; smoke real con 2 pestañas.
5. Pre-commit: `ruff check`+`format`, suite `tests/unit/{stories,evaluation,admin}` verde.

## Fuera de alcance (explícito)

- Balanceo **joint** sobre las combinaciones preset×pair_type×modelo (se balancea por marginales
  independientes).
- TTL configurable desde el panel (queda env var, P2).
- Cupos/topes duros y "frenar al llegar a N" (la semántica es distribución %, no caps).
- Job/cron de limpieza de reservas vencidas (limpieza lazy, P4).
- Cambiar la base del conteo a evaluaciones enviadas (se mantiene `story_pairs`).
- Correr el juez a posteriori (CO-29, PR aparte).

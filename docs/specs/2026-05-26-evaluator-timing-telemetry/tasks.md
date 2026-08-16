# Tasks: Telemetría de tiempos + IP del evaluador público

Implementa el [`plan.md`](./plan.md). Tareas ordenadas por dependencia; cada una
toca ≤5 archivos y tiene su criterio de aceptación + verificación.

## Bloque A — Backend / persistencia

- [ ] **T1 — Modelo: 5 columnas en `PairEvaluation`**
  - Acceptance: `PairEvaluation` tiene `time_init_config`, `time_finish_config`,
    `time_init_readevaluate`, `time_finish_readevaluate` (`DateTime(timezone=True)`
    nullable) y `client_ip` (`postgresql.INET` nullable), tipadas para mypy strict.
  - Verify: `mypy src/core` limpio; `py_compile` del archivo.
  - Files: `src/core/db/models/pairing_models.py`.

- [ ] **T2 — Migración 0047**
  - Acceptance: revisión `20260526_0047` con `down_revision = "20260526_0046"`;
    `upgrade` agrega las 5 columnas a `pair_evaluations`; `downgrade` las dropea.
  - Verify: round-trip `alembic upgrade head` → `downgrade -1` → `upgrade head`
    OK contra la DB de dev; `\d pair_evaluations` muestra las 5 columnas.
  - Files: `alembic/versions/20260526_0047_add_evaluator_timing_and_ip.py`.

- [ ] **T3 — Schema `EvaluatorTimingIn` + `timing` en `PublicPairEvalIn`**
  - Acceptance: `EvaluatorTimingIn` con los 4 campos `datetime | None = None`;
    `PublicPairEvalIn` gana `timing: EvaluatorTimingIn | None = None`. Export en
    `__all__` si corresponde.
  - Verify: `py_compile`; un POST con `timing` ISO8601 valida; sin `timing` valida.
  - Files: `src/domains/evaluation/schemas.py`.

- [ ] **T4 — Helper `get_client_ip`**
  - Acceptance: `get_client_ip(request) -> str | None` devuelve el leftmost de
    `X-Forwarded-For` si es IP válida (`ipaddress.ip_address`), si no el
    `get_remote_address`, si no parsea → `None`.
  - Verify: test unitario directo del helper (XFF con lista, sin XFF, valor basura).
  - Files: `src/api/rate_limit.py`.

- [ ] **T5 — Servicio: `submit_pair_evaluation` setea timing + IP**
  - Acceptance: la firma acepta `timing: dict | None = None` y `client_ip: str |
    None = None`; setea las 5 columnas en la `row` antes del flush; `timing` None →
    columnas NULL; no rompe el guardado de scores.
  - Verify: tests de T7.
  - Files: `src/domains/stories/services/story/pairs.py`.

- [ ] **T6 — Router: capturar IP + pasar timing**
  - Acceptance: `submit_evaluation` calcula `client_ip = get_client_ip(request)` y
    pasa `timing` (`body.timing.model_dump()` si viene) + `client_ip` al servicio.
  - Verify: tests de T7 (la fila queda con IP y timestamps).
  - Files: `src/api/routers/evaluator_public.py`.

- [ ] **T7 — Tests backend**
  - Acceptance: 3 tests nuevos —
    `test_post_evaluation_persists_timing` (4 ts seteados),
    `test_evaluation_captures_forwarded_ip` (`X-Forwarded-For: 1.2.3.4, proxy` →
    `client_ip == "1.2.3.4"`),
    `test_evaluation_succeeds_without_timing` (sin `timing` → 200, ts NULL, IP set).
  - Verify: `pytest tests/unit/evaluation tests/unit/stories -q` verde; `ruff`.
  - Files: `tests/unit/evaluation/test_pair_evaluation_http.py`.

**Checkpoint A**: pytest evaluation+stories verde · migración round-trip · `mypy
src/core` · `ruff check`/`format` limpios.

## Bloque B — Frontend / captura

- [ ] **T8 — Tipo `EvaluatorTiming` + payload**
  - Acceptance: `EvaluatorTiming` (4 `string` ISO opcionales) en `api.legacy.ts`;
    `PublicPairEvaluationPayload`/`PublicPairEvalIn` con `timing?: EvaluatorTiming`.
  - Verify: `tsc --noEmit`.
  - Files: `frontend/src/lib/api.legacy.ts`.

- [ ] **T9 — Mutation lleva `timing`**
  - Acceptance: `PublicPairEvaluationPayload` en la mutation incluye `timing?`.
  - Verify: `tsc --noEmit`.
  - Files: `frontend/src/api/mutations/evaluator.ts`.

- [ ] **T10 — `useEvaluatorFlow`: capturar y enviar los 4 timestamps**
  - Acceptance: refs para los 4 ts; `time_init_config` al entrar a `idle`
    (onboarding cerrado), `time_finish_config` en `requestPair`,
    `time_init_readevaluate` al pasar a `evaluating`, `time_finish_readevaluate` en
    `submit`; reset en `resetForAgain`; se mandan en el body del submit como ISO.
  - Verify: `tsc --noEmit`; revisión manual de que el body incluye `timing`.
  - Files: `frontend/src/hooks/useEvaluatorFlow.ts`.

**Checkpoint B**: `npx tsc --noEmit` limpio.

## Bloque C — Docs + verificación e2e

- [ ] **T11 — Documentar en `evaluator-data.md`**
  - Acceptance: sección con las 5 columnas nuevas de `pair_evaluations`, su
    semántica (client-reported vs server-side) y nota de PII (IP no se expone).
  - Verify: render markdown OK.
  - Files: `docs/architecture/evaluator-data.md`.

- [ ] **T12 — Verificación e2e (humano)**
  - Acceptance: corrida real generar→leer→evaluar→enviar; la `pair_evaluation`
    queda con los 4 timestamps + IP; ninguna respuesta pública expone IP/timestamps.
  - Verify: `SELECT time_init_config, time_finish_config, time_init_readevaluate,
    time_finish_readevaluate, client_ip FROM pair_evaluations ORDER BY submitted_at
    DESC LIMIT 1;` muestra los 5 valores.
  - Files: — (verificación, sin código).

## Orden y dependencias

`T1 → T2` (migración usa el shape del modelo) · `T3, T4` independientes ·
`T5` depende de T1/T3 · `T6` depende de T4/T5 · `T7` depende de T5/T6.
Bloque B (T8→T9→T10) depende de que el backend acepte `timing` (T3/T6). T11/T12 al
final.

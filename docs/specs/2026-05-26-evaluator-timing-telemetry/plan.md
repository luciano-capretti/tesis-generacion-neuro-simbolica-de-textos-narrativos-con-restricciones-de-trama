# Plan: Telemetría de tiempos + IP del evaluador público

Implementa el [`spec.md`](./spec.md). Resumen: 5 columnas nuevas en
`pair_evaluations` (4 timestamps client-reported + `client_ip`), capturadas en el
FE (timestamps) y server-side (IP), persistidas en el submit de la evaluación de
forma **best-effort**.

## Enfoque general

- **Anclar a `pair_evaluations`** (1:1, sin tabla nueva): los timestamps y la IP
  son columnas más de la fila de evaluación, junto a `submitted_at` y
  `client_fingerprint`.
- **Timestamps**: el FE los junta con un solo reloj (`new Date().toISOString()`) en
  4 anclas del flujo y los manda en el body del submit.
- **IP**: server-side desde `X-Forwarded-For` (leftmost) con fallback a
  `request.client.host`. Parse seguro → si no es IP válida, NULL.
- **Best-effort**: la telemetría nunca aborta el guardado de scores.

## Anclas de los 4 timestamps (FE, en `useEvaluatorFlow`)

| Timestamp | Ancla en el hook |
|---|---|
| `time_init_config` | al entrar a la pantalla de config (phase `idle`, onboarding cerrado), por ciclo |
| `time_finish_config` | al invocar `requestPair()` (click Generar) |
| `time_init_readevaluate` | al pasar a phase `evaluating` (se setea `pair`, aparecen los 2 cuentos) |
| `time_finish_readevaluate` | al invocar `submit()` (click Enviar) |

Se guardan en `useRef` (no state → no re-render) y se resetean por ciclo
(`resetForAgain`), para que la 2ª/3ª evaluación tengan sus propias marcas.

## Orden de implementación (secuencial, con checkpoints)

### Bloque A — Backend / persistencia

1. **Modelo** (`pairing_models.py`): 5 columnas en `PairEvaluation`
   (`time_init_config`, `time_finish_config`, `time_init_readevaluate`,
   `time_finish_readevaluate` → `DateTime(timezone=True)` nullable; `client_ip` →
   `postgresql.INET` nullable). Importar `INET`. Tipado para mypy strict.
2. **Migración 0047** (`down_revision = 20260526_0046`): `ALTER TABLE
   pair_evaluations ADD COLUMN` ×5; downgrade `DROP COLUMN` ×5.
3. **Schema** (`schemas.py`): `EvaluatorTimingIn` (4 `datetime | None`) + campo
   opcional `timing: EvaluatorTimingIn | None = None` en `PublicPairEvalIn`.
4. **Helper IP** (`rate_limit.py`): `get_client_ip(request) -> str | None` —
   leftmost de `X-Forwarded-For`, fallback `get_remote_address`; valida con
   `ipaddress.ip_address` y devuelve None si no parsea.
5. **Servicio** (`pairs.py`): `submit_pair_evaluation` acepta `timing: dict | None`
   y `client_ip: str | None`; setea las 5 columnas en la `row` antes del flush
   (best-effort: si `timing` es None, quedan NULL).
6. **Router** (`evaluator_public.py`): `submit_evaluation` captura `client_ip =
   get_client_ip(request)` y pasa `timing=body.timing.model_dump() if body.timing`.

**Checkpoint A**: `pytest tests/unit/evaluation tests/unit/stories` + migración
round-trip up/down/up + `mypy src/core` + `ruff`.

### Bloque B — Frontend / captura

7. **`api.legacy.ts`**: tipo `EvaluatorTiming` (4 ISO strings opcionales) y
   `PublicPairEvaluationPayload`/`PublicPairEvalIn` con `timing?`.
8. **`mutations/evaluator.ts`**: `PublicPairEvaluationPayload` incluye `timing?`.
9. **`useEvaluatorFlow.ts`**: refs de los 4 timestamps + seteo en las anclas
   (effects para `idle`/`evaluating`, asignación directa en `requestPair`/`submit`)
   + reset en `resetForAgain` + envío en el body de `submit()`.

**Checkpoint B**: `npx tsc --noEmit`.

### Bloque C — Docs + verificación e2e

10. **`evaluator-data.md`**: documentar las 5 columnas + nota de PII (IP no se
    expone en respuestas públicas).
11. **Corrida real e2e** (humano): generar → leer → evaluar → enviar; verificar por
    SQL que la `pair_evaluation` quedó con los 4 timestamps + IP, y que la IP no
    aparece en ninguna respuesta pública.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Clock skew del browser (client-reported) | Aceptado para el piloto; `submitted_at` server-side queda como ancla confiable |
| Valor de IP inválido en `X-Forwarded-For` | Parse con `ipaddress`; si falla → NULL (no rompe el insert en `INET`) |
| `src/core` bajo mypy strict | Columnas tipadas `Mapped[... | None]`; correr `mypy src/core` |
| Onboarding cubre el Landing | `time_init_config` se setea al estar `idle` con onboarding cerrado (no al montar oculto) |
| Telemetría rompe el submit de scores | Las 5 son columnas de la misma row; setearlas no puede fallar (IP ya saneada). `timing` ausente → NULL |
| `timing` malformado de un cliente rogue → 422 | Aceptable: nuestro FE manda ISO válido u omite; no degrada flujos reales |

## Qué NO se hace en este PR

- No se exponen los timestamps/IP en el admin ni en ningún endpoint (solo SQL).
- No se calculan duraciones derivadas (se hacen en análisis, fuera de la app).
- No se captura telemetría de flujos abandonados (solo evaluaciones enviadas).

## Verificación final

- Backend: suite `evaluation` + `stories` verde; migración round-trip; `mypy
  src/core` limpio; `ruff check`/`format` limpios.
- Frontend: `tsc --noEmit` limpio.
- E2E manual + verificación SQL de las 4 marcas + IP.

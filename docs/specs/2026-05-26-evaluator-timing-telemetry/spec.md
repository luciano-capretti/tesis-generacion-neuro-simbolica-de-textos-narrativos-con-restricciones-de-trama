# Spec: Telemetría de tiempos + IP del evaluador público

## Objetivo

Registrar, por cada **evaluación completada** del evaluador público (`/`), métricas
de comportamiento del evaluador para el análisis del piloto:

- **4 timestamps** que delimitan las dos pantallas-clave del flujo:
  - `time_init_config`: aparece la pantalla de configuración (Landing: trama +
    personajes, que puede modificar, o usar el preset tal cual).
  - `time_finish_config`: click en **Generar**.
  - `time_init_readevaluate`: aparecen los **2 cuentos** (pantalla de lectura +
    puntuación).
  - `time_finish_readevaluate`: click en **Enviar** la evaluación.
- **IP completa** del evaluador (capturada server-side).

De estos 4 timestamps se derivan los dos tiempos que interesan al estudio:
*tiempo de configuración* (`finish_config − init_config`) y *tiempo de lectura +
evaluación* (`finish_readevaluate − init_readevaluate`).

### Decisiones tomadas (preguntas resueltas con el humano)

1. **Solo flujos completos**: se persiste todo junto al enviar la evaluación. Si
   el evaluador genera pero abandona antes de enviar, no se guarda telemetría.
2. **Sin tabla nueva**: la telemetría es estrictamente 1:1 con `pair_evaluations`,
   que ya guarda atributos de la misma sesión (`submitted_at`, `client_fingerprint`).
   → Se **agregan 5 columnas a `pair_evaluations`** (4 timestamps + `client_ip`),
   sin join ni tabla aparte.
3. **IP completa** (columna `inet`, al lado de `client_fingerprint`). Es PII: no se
   expone en ninguna respuesta pública/blinded y se documenta en
   `docs/architecture/evaluator-data.md`.
4. **Sin columnas derivadas**: se guardan los 4 timestamps crudos; las duraciones
   (config / readevaluate) se calculan después en las consultas de análisis.
5. **Guardar crudo**: el backend no valida orden lógico (init ≤ finish); guarda lo
   que manda el cliente. El análisis filtra outliers. (Sí hay un test que cubre el
   caso feliz.)
6. **Rama actual** `fix/evaluator-public-ui-tweaks` (#95). Mezcla concerns con los
   tweaks de UI, decisión explícita del humano.

### Modelo de confianza (client vs server)

Los 4 timestamps son inherentemente **del cliente**: solo el browser sabe cuándo
apareció una pantalla o cuándo se clickeó un botón. Se capturan **todos en el
cliente con un mismo reloj** (evita mezclar relojes cliente/servidor) y se mandan
en el body del submit. Se guardan como *client-reported* (sujetos a clock skew del
browser; aceptable para un piloto). El servidor mantiene su propio `submitted_at`
(ya existe en `pair_evaluations`) como ancla server-side confiable.

La **IP** se captura server-side del request (`X-Forwarded-For` detrás de Railway,
con fallback a la IP remota directa).

## Stack

- Backend: FastAPI + SQLAlchemy 2 (Mapped) + PostgreSQL, Alembic.
- Tipo de IP: `postgresql.INET` (nativo PG).
- Frontend: React 18 + Vite + TS, `react-i18next`, hook `useEvaluatorFlow`.
- Tests: pytest + httpx AsyncClient (DB ephemeral por test).

## Comandos

```bash
# Migración (override dev = bind mount, ve ediciones del host)
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
    -e PYTHONPATH=/app --entrypoint "" web alembic upgrade head

# Tests backend
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm \
    -e PYTHONPATH=/app --entrypoint "" web pytest tests/unit/evaluation tests/unit/stories -q

# Lint/format + typecheck FE
docker compose ... web ruff check <archivos> && ruff format --check <archivos>
cd frontend && npx tsc --noEmit
```

## Estructura del proyecto (archivos a tocar)

```
src/
  core/db/models/pairing_models.py     # + 5 columnas en PairEvaluation (4 ts + client_ip)
  api/
    rate_limit.py                      # extraer helper get_client_ip (reusa get_remote_address + X-Forwarded-For)
    routers/evaluator_public.py        # capturar IP en submit_evaluation + pasar timing al servicio
  domains/evaluation/schemas.py        # + sub-schema EvaluatorTimingIn (4 timestamps opcionales) en PublicPairEvalIn
  domains/stories/services/story/pairs.py  # submit_pair_evaluation setea ts + ip (best-effort)
alembic/versions/20260526_0047_*.py    # ALTER pair_evaluations ADD COLUMN x5
frontend/src/
  hooks/useEvaluatorFlow.ts            # capturar los 4 timestamps + mandarlos en el submit
  lib/api.legacy.ts                    # PublicPairEvalIn lleva timing opcional
  api/mutations/evaluator.ts           # pasar timing en la mutation
tests/unit/evaluation/test_pair_evaluation_http.py  # asserts de timestamps + IP
docs/architecture/evaluator-data.md    # documentar columnas nuevas + nota de PII
```

> `src/core/db/models/` está bajo **mypy strict** (canario). Las columnas nuevas
> van tipadas (`Mapped[datetime | None]`, `Mapped[str | None]`) y se corre mypy.

## Estilo de código

- Columnas nuevas en `PairEvaluation` (mismo archivo y estilo que `client_fingerprint`):

```python
class PairEvaluation(Base):
    # ... id, pair_id, submitted_at, client_fingerprint (existentes) ...

    # Telemetría client-reported de las dos pantallas del flujo (best-effort).
    time_init_config: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    time_finish_config: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    time_init_readevaluate: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    time_finish_readevaluate: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # IP server-side (PII; nunca en respuestas públicas).
    client_ip: Mapped[str | None] = mapped_column(INET, nullable=True)
```

- Columnas **nullable**: telemetría best-effort; si el FE no manda los timestamps,
  la fila se guarda igual (al menos con IP) y el submit de scores nunca falla.
- IP y timestamps **nunca** en `PublicPairOut` ni en respuestas blinded.

## Estrategia de testing

- `test_post_evaluation_persists_timing`: submit con `timing` → la `PairEvaluation`
  queda con los 4 timestamps seteados + `client_ip`.
- `test_evaluation_captures_forwarded_ip`: header `X-Forwarded-For: 1.2.3.4, proxy`
  → `client_ip == 1.2.3.4`.
- `test_evaluation_succeeds_without_timing`: submit sin `timing` → scores OK,
  timestamps NULL pero IP seteada (best-effort, no 422).
- Migración: round-trip `upgrade`/`downgrade`/`upgrade` contra DB de dev (downgrade
  dropea las 5 columnas).

## Límites

- **Siempre**: telemetría best-effort (jamás romper el submit de scores por
  telemetría); IP capturada server-side; tests + ruff + migración round-trip antes
  de commit; artefactos SDD en español.
- **Preguntar primero**: cambiar el shape de `pair_evaluations`; exponer IP/timestamps
  en cualquier endpoint; agregar dependencias nuevas; bumpear versiones de flujo.
- **Nunca**: exponer la IP en respuestas públicas/blinded; romper el flujo de
  evaluación por un fallo de telemetría; `DROP`/`TRUNCATE`/`down -v` manual sobre la
  DB `tesis`.

## Criterios de éxito

1. Al enviar una evaluación, la `PairEvaluation` queda con los 4 timestamps
   client-reported + IP completa.
2. El submit de scores **no falla** si el `timing` viene ausente (degradación
   elegante: igual guarda IP).
3. La IP y los timestamps **no aparecen** en respuestas públicas (`PublicPairOut`,
   `read_pair`, etc.).
4. Migración up/down/up OK; el modelo coincide con la tabla; mypy strict OK en
   `src/core`.
5. Una corrida real end-to-end deja las 4 marcas con la semántica correcta
   (config init/finish, readevaluate init/finish) + IP, verificable por SQL.

## Preguntas abiertas

Ninguna pendiente — las tres dudas iniciales se resolvieron (ver "Decisiones
tomadas": sin tabla nueva, sin columnas derivadas, guardar crudo).
```

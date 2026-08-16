# Tasks: Panel de admin — métricas de valor + reorganización

Referencia: [`./spec.md`](./spec.md), [`./plan.md`](./plan.md).
Decisiones de layout (gate 2): bloque "Resumen" fijo arriba + tabs Experimento / Recolección /
Sistema / Usuarios / Stories; Pairs y Balance se mueven dentro de Recolección; Endpoints +
Actividad van dentro de Sistema.

> **Estilo visual (criterio de aceptación transversal a TODA tarea de frontend):** la UI nueva
> debe ser visualmente indistinguible del resto del panel. Usar los design tokens existentes
> (`var(--ink)`, `var(--ink-2/3)`, `var(--accent)`, `var(--accent-ink)`, `var(--paper-2)`,
> `var(--rule-soft)`), las tipografías (`font-display`, `font-serif`, `font-mono` con el
> tracking/uppercase del header), y **reusar los primitivos** (`Card`, `Tabs`, `Button`,
> `Separator`, `PaginationBar`, `SortableHead`, `Sparkline`) y los charts de recharts ya estilados
> en `TimeSeriesSection`/`BreakdownSection`. Prohibido introducir estética nueva o colores fuera de
> los tokens. Referencia: `frontend/DESIGN.md`.

Comandos de verificación:
```bash
docker compose exec web pytest tests/unit/admin/ -v
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check --fix .
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format .
cd frontend && npx tsc --noEmit
```

---

## Fase 0 — Navegación esqueleto

- [ ] **T0.1**: Reorganizar `Dashboard/index.tsx` con los tabs nuevos por tema (Experimento /
      Recolección / Sistema / Usuarios / Stories), con Experimento/Recolección/Sistema como
      placeholders vacíos. Mantener Resumen (Stats/TimeSeries/Breakdown/Jobs) fijo arriba.
  - Acceptance: el panel muestra los 5 tabs; Usuarios y Stories siguen funcionando idénticos;
    los 3 tabs nuevos renderizan un placeholder ("próximamente"/loading vacío).
  - Verify: `npx tsc --noEmit` limpio; navegación manual en `/admin`.
  - Files: `Dashboard/index.tsx` (+ placeholders mínimos en `parts/`).
- [ ] **T0.2**: Mover los botones Pairs/Balance del header global hacia el tab Recolección
      (placeholder de momento con esos dos links).
  - Acceptance: header global solo tiene rango + refresh; los links Pairs/Balance viven en
    Recolección y navegan a `/admin/pairs` y `/admin/evaluator-balance`.
  - Verify: `tsc` limpio; navegación manual.
  - Files: `Dashboard/index.tsx`, `parts/CollectionTab.tsx`.
- [ ] **T0.3**: Claves i18n base de los 3 tabs (títulos + "sin datos") en `es.json` y `en.json`.
  - Acceptance: sin texto hardcodeado en los placeholders.
  - Verify: `tsc` limpio; no warnings de i18n key faltante en consola.
  - Files: `frontend/src/locales/{es,en}.json`.

**Checkpoint Fase 0**: commit `feat(admin): reorganizar navegación del panel por tema`.

---

## Fase A — Experimento (A1 win-rate, A2 dimensiones)

- [ ] **TA.1**: `experiment_repository.py` con `win_rate(db)` y `dimension_averages(db, *, by)`.
  - Acceptance: `win_rate` devuelve por `pair_type` los wins por modo + ties + total (margen 0.5);
    `dimension_averages(by="mode")` y `by="method"` devuelven avg de 5 dims + `n`.
  - Verify: `pytest tests/unit/admin/test_experiment_metrics.py -v`.
  - Files: `src/domains/admin/repositories/experiment_repository.py`,
    `tests/unit/admin/test_experiment_metrics.py`.
- [ ] **TA.2**: Endpoints `GET /api/admin/experiment/win-rate` y
      `GET /api/admin/experiment/dimensions?by=mode|method` en `admin.py` (instancia
      `_experiment_repo`).
  - Acceptance: 200 con el shape del repo; 403 sin admin; `by` validado por `Literal`.
  - Verify: test de router (auth + shape) en el mismo archivo de test.
  - Files: `src/api/routers/admin.py`, test.
- [ ] **TA.3**: Front — tipos + `get*` en `lib/api.ts`, hooks en `queries/admin.ts`, keys en
      `keys.ts`.
  - Acceptance: `useAdminExperimentWinRate()` y `useAdminExperimentDimensions(by)` tipados.
  - Verify: `tsc` limpio.
  - Files: `frontend/src/lib/api.ts`, `frontend/src/api/queries/admin.ts`, `frontend/src/api/keys.ts`.
- [ ] **TA.4**: `ExperimentTab` + `WinRateChart` (barras apiladas win/tie/loss por pair_type) +
      `DimensionHeatmap` (dims × modo/método, toggle by) + i18n.
  - Acceptance: con datos sembrados, el win-rate y los promedios se ven; `n` visible; "sin datos"
    si vacío.
  - Verify: `tsc` limpio; revisión visual.
  - Files: `parts/ExperimentTab.tsx`, `parts/experiment/*.tsx`, `locales/{es,en}.json`.

**Checkpoint Fase A**: tests verdes + `tsc` + ruff → commit `feat(admin): métricas de experimento (win-rate + dimensiones)`.

---

## Fase B — Recolección (B1 embudo, B2 evaluadores, B3 encuesta)

- [ ] **TB.1**: `collection_repository.py` con `funnel(db)`, `evaluators(db)`, `surveys(db, *, limit, offset)`.
  - Acceptance: `funnel` → creados/evaluados/conversión/pendientes + balance (reusa `balancing`
    + `BalanceConfigRepository`); `evaluators` → únicos + evals/evaluador + segundos por segmento
    + count <60s; `surveys` → comentarios no vacíos paginados.
  - Verify: `pytest tests/unit/admin/test_collection_metrics.py -v`.
  - Files: `src/domains/admin/repositories/collection_repository.py`, test.
- [ ] **TB.2**: Endpoints `GET /api/admin/collection/{funnel,evaluators,surveys}` en `admin.py`.
  - Acceptance: 200 con shape; 403 sin admin; surveys con limit/offset validados.
  - Verify: test de router.
  - Files: `src/api/routers/admin.py`, test.
- [ ] **TB.3**: Front — tipos + get* + hooks + keys.
  - Verify: `tsc` limpio.
  - Files: `lib/api.ts`, `queries/admin.ts`, `keys.ts`.
- [ ] **TB.4**: `CollectionTab` + `FunnelCards` + `EvaluatorTimes` (histograma 2 segmentos + flag
      <60s) + `SurveyList` (paginada con `PaginationBar`) + links Pairs/Balance + i18n.
  - Acceptance: embudo, tiempos y encuesta visibles; flag de evaluación rápida marcado.
  - Verify: `tsc` limpio; revisión visual.
  - Files: `parts/CollectionTab.tsx`, `parts/collection/*.tsx`, `locales/{es,en}.json`.

**Checkpoint Fase B**: tests verdes + `tsc` + ruff → commit `feat(admin): métricas de recolección (embudo + evaluadores + encuesta)`.

---

## Fase C — Sistema (C1 tokens, C2 fallos, C3 latencia + Endpoints + Activity)

- [ ] **TC.1**: `system_repository.py` con `tokens(db, *, days)`, `failures(db)`, `latency(db)`.
  - Acceptance: `tokens` → serie diaria + total por modelo; `failures` → tasa
    `finish_reason != stop` global + por modelo; `latency` → p50/p95 por modelo + `n`
    (guard regex en el cast del JSONB).
  - Verify: `pytest tests/unit/admin/test_system_metrics.py -v`.
  - Files: `src/domains/admin/repositories/system_repository.py`, test.
- [ ] **TC.2**: Endpoints `GET /api/admin/system/{tokens,failures,latency}` en `admin.py`.
  - Verify: test de router.
  - Files: `src/api/routers/admin.py`, test.
- [ ] **TC.3**: Front — tipos + get* + hooks + keys.
  - Verify: `tsc` limpio.
  - Files: `lib/api.ts`, `queries/admin.ts`, `keys.ts`.
- [ ] **TC.4**: `SystemTab` + `TokensChart` + `FailureRate` + `LatencyTable`, y **embeber**
      `EndpointsTab` + `ActivityTab` existentes dentro de Sistema + i18n.
  - Acceptance: métricas C visibles; Endpoints y Activity siguen funcionando dentro de Sistema.
  - Verify: `tsc` limpio; revisión visual.
  - Files: `parts/SystemTab.tsx`, `parts/system/*.tsx`, `Dashboard/index.tsx`, `locales/{es,en}.json`.

**Checkpoint Fase C**: tests verdes + `tsc` + ruff → commit `feat(admin): métricas de sistema (tokens + fallos + latencia)`.

---

## Fase Z — Pulido y cierre

- [ ] **TZ.1**: Barrido i18n es/en (todas las claves nuevas en ambos), revisar que no quede texto
      hardcodeado.
  - Verify: grep de strings sospechosos; `tsc` limpio.
- [ ] **TZ.2**: `ruff check` + `ruff format` sobre todo lo tocado; `pytest tests/unit/admin/` full;
      `mypy` canarios (no debería tocar módulos strict, confirmar).
  - Verify: las 3 corridas limpias/verdes.
- [ ] **TZ.3**: `notas.md` con decisiones de implementación; revisar si `docs/architecture/database.md`
      necesita nota (no hay schema nuevo → probablemente no).
  - Verify: revisión manual.
- [ ] **TZ.4**: Pasada de la skill `simplify` sobre repos y componentes nuevos (reuso, duplicación).
  - Verify: revisión.

**Checkpoint Fase Z**: commit final + push de la rama; PR referenciando este spec.

---

## Notas de dependencia

- Fase 0 antes que A/B/C (establece la estructura de tabs).
- Dentro de cada fase: repo+endpoint+test → luego front (el front consume el endpoint).
- A, B, C son independientes entre sí (repos separados); se hacen en orden por reviewabilidad.
- Ninguna tarea toca > ~5 archivos de producción (los tests + i18n se cuentan aparte).
- Cero migraciones / cero columnas nuevas (regla del spec).

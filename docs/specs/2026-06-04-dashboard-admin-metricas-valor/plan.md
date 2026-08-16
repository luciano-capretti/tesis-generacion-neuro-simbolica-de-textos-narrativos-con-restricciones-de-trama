# Plan técnico: Panel de admin — métricas de valor + reorganización

Referencia: [`./spec.md`](./spec.md). Patrones a seguir tal cual el repo:
`src/api/routers/admin.py` (instancia repos directos: `_balance_repo`, `_audit`),
`src/domains/admin/repositories/metrics_repository.py` (queries agregadas + soft-delete),
`frontend/src/api/queries/admin.ts` + `frontend/src/lib/api.ts` + `frontend/src/api/keys.ts`,
y `frontend/src/pages/admin/Dashboard/` (tabs + `parts/`).

## Componentes (qué se crea / qué se toca)

### Backend (3 repos nuevos, independientes entre sí)

```
src/domains/admin/repositories/
  experiment_repository.py    # A1 win-rate, A2 dimensiones × modo/método
  collection_repository.py    # B1 embudo+balance, B2 evaluadores+tiempos, B3 encuesta
  system_repository.py        # C1 tokens, C2 fallos/refusals, C3 latencia (JSONB)
```

Se instancian en `admin.py` como `_experiment_repo`, `_collection_repo`, `_system_repo`
(igual que `_balance_repo`). **No** se cuelgan de `AdminRepository` para no engordar esa fachada.

Endpoints nuevos (todos `GET`, todos detrás de `AdminUser`):

| Endpoint | Repo.método | Devuelve |
|---|---|---|
| `GET /api/admin/experiment/win-rate` | `experiment_repo.win_rate()` | win/tie/loss por `pair_type` y por modo, con `n` |
| `GET /api/admin/experiment/dimensions?by=mode\|method` | `experiment_repo.dimension_averages(by)` | avg de 5 dims × modo (o × method/strategy), con `n` |
| `GET /api/admin/collection/funnel` | `collection_repo.funnel()` | creados, evaluados, conversión, pendientes + balance real vs target |
| `GET /api/admin/collection/evaluators` | `collection_repo.evaluators()` | únicos, evals/evaluador, histograma de tiempo (2 segmentos), flag <60s |
| `GET /api/admin/collection/surveys?limit&offset` | `collection_repo.surveys()` | comentarios paginados (liked/disliked/comments + pairId + fecha) |
| `GET /api/admin/system/tokens?days` | `system_repo.tokens(days)` | serie diaria de tokens + total por modelo |
| `GET /api/admin/system/failures` | `system_repo.failures()` | tasa `finish_reason != stop` global + por modelo |
| `GET /api/admin/system/latency` | `system_repo.latency()` | p50/p95 de `latency_generation_ms` por modelo + `n` |

### Frontend

```
frontend/src/pages/admin/Dashboard/
  index.tsx                         # reorg de tabs por tema (ver "Navegación")
  parts/
    ExperimentTab.tsx               # A1 + A2
    CollectionTab.tsx               # B1 + B2 + B3 (+ links a Pairs/Balance)
    SystemTab.tsx                   # C1 + C2 + C3 (+ Endpoints + Activity embebidos)
    experiment/WinRateChart.tsx     # barras apiladas win/tie/loss por pair_type
    experiment/DimensionHeatmap.tsx # dims × modo/método (BarChart agrupado o grilla)
    collection/FunnelCards.tsx
    collection/EvaluatorTimes.tsx   # histograma de los 2 segmentos + flag
    collection/SurveyList.tsx       # tabla paginada (reusa PaginationBar)
    system/TokensChart.tsx          # AreaChart (reusa estilo de TimeSeriesSection)
    system/FailureRate.tsx
    system/LatencyTable.tsx
frontend/src/lib/api.ts             # tipos + funciones get* nuevas
frontend/src/api/queries/admin.ts   # hooks useAdminExperiment*, useAdminCollection*, useAdminSystem*
frontend/src/api/keys.ts            # keys nuevas bajo qk.admin
frontend/src/locales/{es,en}.json   # claves admin.experiment.* / admin.collection.* / admin.system.*
```

Sin dependencias nuevas: recharts (BarChart, AreaChart, Cell) ya está; UI primitives (Tabs,
Card, Tooltip, Separator) y `PaginationBar`/`SortableHead` ya existen.

## Navegación (reorganización propuesta — confirmar en gate)

Hoy: `StatsSection`/`TimeSeries`/`Breakdown`/`Jobs` siempre arriba; tabs = Activity/Users/Endpoints/Stories;
botones sueltos Pairs/Balance en el header.

Propuesta:
- **Header**: queda el selector de rango + refresh. Se **quitan** los botones sueltos Pairs/Balance
  (se reubican dentro de Recolección, que es su tema).
- **Bloque "Resumen" siempre visible arriba** (vistazo rápido): se mantienen StatsSection +
  TimeSeries + Breakdown + Jobs como están.
- **Tabs reagrupados por tema**:
  1. **Experimento** — A1 win-rate, A2 dimensiones.
  2. **Recolección** — B1 embudo+balance, B2 evaluadores+tiempos, B3 encuesta + botones a
     `/admin/pairs` y `/admin/evaluator-balance`.
  3. **Sistema** — C1 tokens, C2 fallos, C3 latencia + Endpoints + Activity (auditoría).
  4. **Usuarios** — `UsersTab` (sin cambios).
  5. **Stories** — `StoriesTab` (sin cambios).

Rutas existentes intactas (`/admin/pairs`, `/admin/pairs/:id`, `/admin/evaluator-balance`,
`/admin/stories/:id`, `/admin/users/:id`). Solo cambia desde dónde se accede.

## Diseño de queries (lo central)

### A1 — win-rate (`experiment_repository.py`)
Solo pares **evaluados**. Paso 1 (SQL): promedio humano por (pair_evaluation, side) desde
`pair_dimension_scores`. Paso 2 (SQL): join a `story_pairs` para traer `pair_type`, `a_mode`,
`b_mode`. Paso 3 (Python, n chico en piloto): por par, `avgA`/`avgB` → ganador con **margen 0.5**
(`A` si `avgA-avgB ≥ .5`, `B` si `avgB-avgA ≥ .5`, si no `tie`); se mapea el lado ganador a su
modo real (`a_mode`/`b_mode`). Salida: por `pair_type`, conteo de wins por cada modo + `ties` +
`total`. (El mapeo side→modo es más claro en Python que en SQL puro por la aleatorización de lados.)

### A2 — dimensiones × modo / método (`experiment_repository.py`)
`pair_dimension_scores` join `pair_evaluations` join `story_pairs`. `CASE` sobre `side` para
elegir `a_mode`/`b_mode` → `mode`. `AVG(score)` group by `(mode, dimension)`. Para **método**:
join extra a `story_generation_prompts` por `story_a_id`/`story_b_id` (según side) →
`generation_method` / `interleaving_strategy`; group by `(method, dimension)`. Se reporta `n`
(las gens sin fila satélite — pre-feature — no entran; se aclara en UI).

### B1 — embudo (`collection_repository.py`)
`created = count(story_pairs)`, `evaluated = count(story_pairs WHERE is_evaluated)`,
`conversion = evaluated/created`. Pendientes = `created - evaluated`. Balance real vs target:
**reusar** `balancing.current_counts(db)` + `BalanceConfigRepository.get_targets(db)` (ya existen).

### B2 — evaluadores (`collection_repository.py`)
Únicos = `count(distinct client_fingerprint)` en `pair_evaluations` (NULL = "anónimo sin huella",
se cuenta aparte). Evals/evaluador = group by fingerprint. Tiempos: por fila,
`EXTRACT(EPOCH FROM time_finish_config - time_init_config)` (segmento *config*) y idem
`readevaluate`, solo cuando ambos timestamps del segmento no son NULL. Se devuelve la lista de
segundos por segmento (para histograma en el front) + conteo de evals con total < 60 s.

### B3 — encuesta (`collection_repository.py`)
`pair_surveys` join `pair_evaluations` join `story_pairs`. Filtra filas con al menos un campo
no vacío. Orden `created_at desc`, paginado (limit/offset). Devuelve `{pairId, liked, disliked,
comments, createdAt}`.

### C1 — tokens (`system_repository.py`)
Serie diaria `date_trunc('day', created_at)` con `sum(total_tokens)` (patrón de `timeseries`),
soft-delete. Total por modelo: group by `generation_model` con sums de prompt/completion/total.

### C2 — fallos (`system_repository.py`)
`count(*) FILTER (WHERE finish_reason IS DISTINCT FROM 'stop')` / `count(*)`, global y group by
`generation_model`. Soft-delete.

### C3 — latencia (`system_repository.py`)
```sql
SELECT generation_model,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY (llm_response_json->>'latency_generation_ms')::float) AS p50,
       percentile_cont(0.95) WITHIN GROUP (ORDER BY (llm_response_json->>'latency_generation_ms')::float) AS p95,
       count(*) AS n
FROM story_generations
WHERE deleted_at IS NULL
  AND llm_response_json ? 'latency_generation_ms'
  AND (llm_response_json->>'latency_generation_ms') ~ '^[0-9]+(\.[0-9]+)?$'   -- cast seguro
GROUP BY generation_model;
```
El guard de regex evita romper el cast si algún blob viejo guardó un no-numérico/`null`.

## Estrategia de tests

`tests/unit/admin/test_experiment_metrics.py`, `test_collection_metrics.py`,
`test_system_metrics.py`. DB ephemeral + factories. Casos por repo:
- **A1**: sembrar 3 pares `0v3` evaluados donde modo 3 gana 2 y empata 1 → win-rate modo3 ≈ 2/3,
  1 tie. Verificar margen 0.5 (un par con diff 0.4 cuenta tie).
- **A2**: 2 modos con scores conocidos → avg por dimensión correcto; método solo cuenta gens con
  satélite.
- **B1**: 5 pares, 3 evaluados → conversión 0.6, pendientes 2.
- **B2**: 2 fingerprints, una eval con total 40 s (flag) y otra con 120 s; segmentos calculados.
- **B3**: surveys con campos vacíos se excluyen; paginado correcto.
- **C1**: suma de tokens por día/modelo.
- **C2**: 4 gens, 1 con `finish_reason='length'` → tasa 0.25.
- **C3**: latencias `[100,200,300]` en JSONB → p50≈200; gen sin la clave se excluye.

Frontend: `npx tsc --noEmit` limpio (no hay suite de componentes admin).

## Orden de implementación + checkpoints (incrementos verticales por tema)

> Cada fase es un incremento revisable. Pido OK/commit entre fases.

- **Fase 0 — Navegación esqueleto**: reorg de `index.tsx` con los tabs nuevos (Experimento /
  Recolección / Sistema) vacíos + reubicar botones Pairs/Balance. Checkpoint: `tsc` limpio, el
  panel navega sin romper nada existente.
- **Fase A — Experimento**: `experiment_repository.py` + 2 endpoints + tests; luego `ExperimentTab`
  + charts + queries/api/keys + i18n. Checkpoint: `pytest tests/unit/admin/test_experiment_metrics.py`
  verde + `tsc` + ver win-rate en la UI con datos sembrados.
- **Fase B — Recolección**: `collection_repository.py` + 3 endpoints + tests; luego `CollectionTab`.
  Checkpoint: tests verdes + `tsc` + embudo/encuesta visibles.
- **Fase C — Sistema**: `system_repository.py` + 3 endpoints + tests; luego `SystemTab` (embebe
  Endpoints + Activity actuales). Checkpoint: tests verdes + `tsc`.
- **Fase Z — Pulido**: barrido i18n es/en, `ruff check`/`ruff format` sobre lo tocado, `tsc`,
  suite admin completa, actualizar `docs/architecture/database.md` si hiciera falta (no hay schema
  nuevo, probablemente no), y dejar `notas.md` con decisiones de implementación.

## Riesgos y mitigaciones

1. **JSONB latency no numérico** (blobs viejos) → guard regex + cast `::float` (C3).
2. **A2 por método con muestra chica** (solo gens con satélite, post-feature anterior) → se muestra
   `n`; si `n=0`, la UI dice "sin datos aún".
3. **`pair_evaluations`/`story_pairs` NO tienen `deleted_at`** (verificado en los modelos) → no se
   filtra soft-delete ahí (solo en `story_generations`/`human_evaluation_records`).
4. **Reorg de nav rompe algo** → Fase 0 aislada y chequeada antes de meter métricas; rutas intactas.
5. **N+1 / performance** → escala piloto (cientos de filas); igual las queries son agregadas en una
   sola pasada, sin loops por fila.

## Preguntas para el gate

1. ¿OK con el layout de navegación propuesto (Resumen fijo arriba + tabs Experimento / Recolección /
   Sistema / Usuarios / Stories, y mover Pairs/Balance dentro de Recolección)?
2. ¿Embeber Endpoints + Activity dentro de "Sistema", o preferís que Actividad quede como tab propio?

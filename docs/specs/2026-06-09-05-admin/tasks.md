# Tasks: Rediseño v2 de Admin

> Fase TASKS del workflow `spec-driven-development`. Desglosa
> [`./plan.md`](./plan.md). Cada tarea ≤5 archivos, con acceptance + verificación.
> Las fases A→E son secuenciales; dentro de una fase las tareas van por dependencia.

Comandos de verificación recurrentes (desde `frontend/` salvo aclaración):
- `pnpm exec tsc -b --force` — type-check (gate del build).
- `pnpm exec vitest run --project=storybook` — stories.
- `docker compose exec web pytest tests/unit/admin/ -v` (desde la raíz) — tests backend.
- `docker compose exec web ruff check . && ruff format .` — lint/format `.py`.
- Smoke: Playwright MCP logueado, light+dark, screenshots a la raíz y limpiar.

---

## Fase A — Nav cuadrado

- [ ] **A1 · Cuadrar la barra de secciones top-level**
  - Acceptance: la barra de `Dashboard/index.tsx` deja de ser pastilla redonda;
    pasa a fila plana sobre la línea inferior, chips `rounded-sm` mono-uppercase
    (`font-mono text-[10.5px] tracking-[0.08em] uppercase px-3 py-[7px]`), activo
    `bg-bg-sunk text-ink` sin sombra. **Los 6 iconos lucide y el "● en vivo" se
    conservan.** Funciona el cambio de tab.
  - Verify: `tsc -b`; smoke nav light+dark (cuadra, iconos intactos, activo OK).
  - Files: `frontend/src/pages/admin/Dashboard/index.tsx` (+ `AdminSectionNav.tsx`
    nuevo si el override de `rounded-full` queda frágil).

- [ ] **A2 · Cuadrar el selector de rango `30d/90d`**
  - Acceptance: el selector de rango usa el mismo estilo cuadrado que A1.
  - Verify: `tsc -b`; smoke del selector.
  - Files: `frontend/src/pages/admin/Dashboard/index.tsx` (o `AdminSectionNav` si
    se extrajo).

- [ ] **A3 · Anotar decisión del nav**
  - Acceptance: `notas.md` registra si se usó override por className o componente
    dedicado, y por qué.
  - Verify: archivo existe con la nota.
  - Files: `docs/specs/2026-06-09-05-admin/notas.md`.

---

## Fase B — Dashboard: migración v2 + arreglos handoff

> Migración mecánica tokens legacy → utilities v2. Tras cada tarea: grep de
> `var(--ink|paper|rule|accent|card|mark|warning)` debe dar 0 en los archivos
> tocados.

- [ ] **B1 · Shell del Dashboard**
  - Acceptance: `index.tsx` (header, footer, separators) sin tokens legacy; firma
    editorial intacta (título Fraunces, KPIs).
  - Verify: grep 0 legacy en el archivo; `tsc -b`; smoke Resumen.
  - Files: `Dashboard/index.tsx`.

- [ ] **B2 · Resumen: stat-cards + sparklines (handoff 3.1)**
  - Acceptance: `StatsSection`/`StatCard`/`Sparkline` migrados; sparklines con
    aire/legibles; **sin bordes superiores de color accidentales** (acento solo
    donde signifique algo).
  - Verify: grep 0 legacy; stories de `StatCard`/`Sparkline` verdes; smoke Resumen
    light+dark.
  - Files: `parts/StatsSection.tsx`, `parts/StatCard.tsx`, `parts/Sparkline.tsx`.

- [ ] **B3 · Resumen: series + breakdown + jobs**
  - Acceptance: `TimeSeriesSection`/`BreakdownSection`/`JobsSection` migrados;
    charts en paleta (`--accent`/`--success`/`--accent-cool`/`--ink-soft`), grid
    `--line-soft`, ejes mono `--ink-mute`.
  - Verify: grep 0 legacy; `tsc -b`; smoke Resumen.
  - Files: `parts/TimeSeriesSection.tsx`, `parts/BreakdownSection.tsx`,
    `parts/JobsSection.tsx`.

- [ ] **B4 · Experimento: charts (handoff 3.2)**
  - Acceptance: `ExperimentTab`/`WinRateChart`/`DimensionChart` migrados; en
    `DimensionChart` **Modo 4 deja de ser `#000`** → tercer tono cálido
    (`--color-ink-soft`/oklch cálido). 0 hex crudos en charts.
  - Verify: grep 0 legacy + grep 0 `#000`/hex en los 3 archivos; `tsc -b`; smoke
    Experimento light+dark.
  - Files: `parts/ExperimentTab.tsx`, `parts/experiment/WinRateChart.tsx`,
    `parts/experiment/DimensionChart.tsx`.

- [ ] **B5 · Recolección: cards + tiempos + lista**
  - Acceptance: `CollectionTab`/`FunnelCards`/`EvaluatorTimes`/`SurveyList`
    migrados (solo visual; la feature 4.3 es C1).
  - Verify: grep 0 legacy; stories relevantes verdes; smoke Recolección.
  - Files: `parts/CollectionTab.tsx`, `parts/collection/FunnelCards.tsx`,
    `parts/collection/EvaluatorTimes.tsx`, `parts/collection/SurveyList.tsx`.

- [ ] **B6 · Sistema: tablas (handoff 3.3/3.4) — parte 1**
  - Acceptance: `SystemTab`/`LatencyTable`/`TokensChart`/`FailureRate` migrados;
    tablas con ritmo (zebra `--bg-sunk` sutil o más aire) + números a la derecha
    `tabular-nums` Geist Mono; headers en dark con contraste (header sobre
    `--bg-sunk`, borde inferior `--ink`, texto mono `--ink-mute`).
  - Verify: grep 0 legacy; `tsc -b`; smoke Sistema light+dark (tablas legibles en
    dark).
  - Files: `parts/SystemTab.tsx`, `parts/system/LatencyTable.tsx`,
    `parts/system/TokensChart.tsx`, `parts/system/FailureRate.tsx`.

- [ ] **B7 · Sistema/Endpoints/Actividad: tablas — parte 2**
  - Acceptance: `EndpointsTab`/`ActivityTab` migrados con el mismo tratamiento de
    tabla (3.3/3.4); badges de status (200/404) como pills.
  - Verify: grep 0 legacy; smoke Sistema/Actividad.
  - Files: `parts/EndpointsTab.tsx`, `parts/ActivityTab.tsx`.

- [ ] **B8 · Usuarios + Cuentos: tablas + helpers**
  - Acceptance: `UsersTab`/`StoriesTab` migrados (3.3/3.4); helpers compartidos
    `SortableHead`/`PaginationBar`/`ChartCardHeader` migrados.
  - Verify: grep 0 legacy en los 5 archivos; `tsc -b`; smoke Usuarios y Cuentos.
  - Files: `parts/UsersTab.tsx`, `parts/StoriesTab.tsx`, `parts/SortableHead.tsx`,
    `parts/PaginationBar.tsx`, `parts/ChartCardHeader.tsx`.

---

## Fase C — Features funcionales del Dashboard

### 4.3 — Puntuados sin comentarios (Recolección)

- [ ] **C1a · Backend: surveys() incluye pares sin comentario**
  - Acceptance: `collection_repository.surveys()` usa `LEFT JOIN PairSurvey` desde
    `PairEvaluation` (submitted); devuelve pares evaluados con y sin survey,
    `total` = todos los evaluados, orden estable, `limit/offset` intactos; cada
    item permite distinguir "sin comentarios".
  - Verify: `pytest tests/unit/admin/ -k survey -v`; `ruff`.
  - Files: `src/domains/admin/repositories/collection_repository.py`,
    `src/domains/admin/schemas.py`.

- [ ] **C1b · Test: surveys con y sin comentario**
  - Acceptance: test que crea pares evaluados con survey y sin survey → ambos en
    `items`, `total`/paginación correctos.
  - Verify: `pytest tests/unit/admin/ -k survey -v` verde.
  - Files: `tests/unit/admin/test_collection_*.py` (nuevo o existente).

- [ ] **C1c · FE: render "sin comentarios" en SurveyList**
  - Acceptance: `SurveyList` muestra los pares puntuados sin comentario con un
    estado claro ("sin comentarios"); los con texto siguen igual. i18n es+en.
  - Verify: `tsc -b`; smoke Recolección light+dark.
  - Files: `frontend/src/pages/admin/Dashboard/parts/collection/SurveyList.tsx`,
    `frontend/src/api/queries/admin.ts`, `frontend/src/locales/{es,en}.json`.

### 4.1 — Comparación de modelos (Experimento)

- [ ] **C2a · Backend: dimension_averages by="model"**
  - Acceptance: `DimensionBy` incluye `"model"`; el branch agrupa por
    `generation_model` (`coalesce("(sin modelo)")`), devuelve promedio por
    dimensión (humano + LaaJ) + `n` por modelo.
  - Verify: `pytest tests/unit/admin/ -k dimension -v`; `ruff`.
  - Files: `src/domains/admin/repositories/experiment_repository.py`,
    `src/api/routers/admin.py` (ampliar validación del `by` si aplica),
    `src/domains/admin/schemas.py` (si el shape lo requiere).

- [ ] **C2b · Test: agregación por modelo**
  - Acceptance: ≥2 modelos con scores → promedios y `n` correctos; sin datos →
    vacío sin crash; NULL → "(sin modelo)".
  - Verify: `pytest tests/unit/admin/ -k dimension -v` verde.
  - Files: `tests/unit/admin/test_experiment_*.py`.

- [ ] **C2c · FE: viz "por modelo" en Experimento**
  - Acceptance: el tab Experimento ofrece la vista por modelo (toggle/sección) y
    dibuja los promedios por dimensión por `generation_model` con `n`. Estado
    vacío manejado. i18n es+en. Reusa el chart de dimensiones.
  - Verify: `tsc -b`; smoke Experimento light+dark.
  - Files: `frontend/src/pages/admin/Dashboard/parts/experiment/DimensionChart.tsx`
    (y/o `ExperimentTab.tsx`), `frontend/src/api/queries/admin.ts`,
    `frontend/src/locales/{es,en}.json`.

---

## Fase D — Sub-páginas standalone

- [ ] **D1 · Pairs (lista) → v2**
  - Acceptance: `Pairs.tsx` sin tokens legacy; tabla con tratamiento 3.3/3.4.
  - Verify: grep 0 legacy; `tsc -b`; smoke `/admin/pairs`.
  - Files: `frontend/src/pages/admin/Pairs.tsx`.

- [ ] **D2 · UserDetail + StoryDetail → v2**
  - Acceptance: ambas páginas migradas; sin tokens legacy.
  - Verify: grep 0 legacy; `tsc -b`; smoke `/admin/users/:id` y
    `/admin/stories/:id`.
  - Files: `frontend/src/pages/admin/UserDetail.tsx`,
    `frontend/src/pages/admin/StoryDetail.tsx`.

- [ ] **D3 · EvaluatorBalance → v2 + handoff 3.5**
  - Acceptance: `EvaluatorBalance/index.tsx` + `DimensionCard`/`Meter`/`StackedBar`
    migrados; el "actual X%" sube a `--ink-soft` y el slider activo queda marcado.
  - Verify: grep 0 legacy; `tsc -b`; smoke `/admin/evaluator-balance` light+dark.
  - Files: `EvaluatorBalance/index.tsx`, `EvaluatorBalance/parts/DimensionCard.tsx`,
    `EvaluatorBalance/parts/Meter.tsx`, `EvaluatorBalance/parts/StackedBar.tsx`.

- [ ] **D4 · PairDetail → v2 (visual)**
  - Acceptance: `PairDetail.tsx` migrado a v2 (hoy ya usa varios tokens v2; cerrar
    los que falten); layout intacto.
  - Verify: grep 0 legacy; `tsc -b`; smoke `/admin/pairs/:id`.
  - Files: `frontend/src/pages/admin/PairDetail.tsx`.

- [ ] **D5 · Backend 4.2: temperatura + interleaving en pair-detail**
  - Acceptance: el builder de `AdminPairDetail` agrega, por cuento, `temperature`
    (de `story_generations`) e `interleaving_strategy` (join a
    `story_generation_prompts`); schema extendido con campos **opcionales** (nada
    se remueve/renombra).
  - Verify: `pytest tests/unit/admin/ -k pair -v`; `ruff`.
  - Files: `src/domains/admin/repositories/metrics_repository.py`,
    `src/domains/admin/schemas.py`.

- [ ] **D6 · Test 4.2 + FE render en PairDetail**
  - Acceptance: test confirma que el pair-detail devuelve ambos campos (valor y
    NULL); `PairDetail.tsx` los muestra por cuento (o "—" si NULL). i18n es+en.
  - Verify: `pytest tests/unit/admin/ -k pair -v` verde; `tsc -b`; smoke
    `/admin/pairs/:id`.
  - Files: `tests/unit/admin/test_*pair*.py`, `frontend/src/pages/admin/PairDetail.tsx`,
    `frontend/src/api/queries/admin.ts`, `frontend/src/locales/{es,en}.json`.

---

## Fase E — Limpieza + cierre

- [ ] **E1 · Remover alias legacy sin consumidor**
  - Acceptance: grep repo-wide de cada alias (`--ink`, `--paper(-2)`, `--card`,
    `--ink-2/3/4`, `--rule(-soft)`, `--accent(-ink/-soft/-fog)`, `--mark*`,
    `--warning`); los que queden con **0 consumidores en todo el repo** se
    remueven de `index.css`. Los aún usados fuera de admin se dejan, documentando
    cuáles.
  - Verify: `tsc -b`; `vitest run --project=storybook`; build dev; smoke rápido de
    una pantalla no-admin que pudiera usarlos.
  - Files: `frontend/src/index.css` (+ `notas.md` con la lista de removidos vs
    conservados).

- [ ] **E2 · Barrido i18n es+en**
  - Acceptance: toda clave nueva (nav, 4.1/4.2/4.3) existe en `es.json` **y**
    `en.json`; sin claves huérfanas.
  - Verify: `tsc -b`; revisión de las claves agregadas.
  - Files: `frontend/src/locales/es.json`, `frontend/src/locales/en.json`.

- [ ] **E3 · Verificación global + smoke final**
  - Acceptance: `tsc -b --force` limpio; `vitest run --project=storybook` verde;
    `pytest tests/unit/admin/ -v` verde; `ruff check`/`format` limpios; `docker
    compose up --build -d` → health 200; smoke de las **6 rutas** en light+dark con
    nav cuadrado, 0 tokens rotos, charts en paleta, tablas con ritmo y las 3
    features visibles.
  - Verify: todos los comandos de arriba verdes; screenshots revisados y limpiados.
  - Files: — (solo verificación).

- [ ] **E4 · PR**
  - Acceptance: commit del paquete SDD + implementación; PR contra la umbrella
    `design/audit-home-requerimiento` referenciando este spec; sin
    `Co-Authored-By`.
  - Verify: PR abierto, CI/checks que apliquen verdes.
  - Files: — (git/gh).

---

## Carry-overs a registrar (no se cierran acá)

- Si la migración deja algún alias legacy con consumidores no-admin, anotar en
  `docs/process/carry-over.md` que la limpieza total queda pendiente.
- CO-36 (`dark:` roto) se sigue mitigando con custom props; no se resuelve acá.

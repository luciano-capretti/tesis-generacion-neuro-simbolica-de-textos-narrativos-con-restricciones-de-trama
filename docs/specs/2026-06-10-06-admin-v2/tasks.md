# Tasks: Rediseño v2 de Admin (handoff `12-AdminV2`)

> FASE 3 · TASKS — pendiente de OK humano antes de IMPLEMENT.
> Referencias: [`./spec.md`](./spec.md) · [`./plan.md`](./plan.md).
> Verificación común por tarea: `cd frontend; pnpm exec tsc -b --force` (0 err) +
> `pnpm exec vitest run --project=storybook` (verde). Checkpoint por fase: commit +
> `docker compose up --build -d` + aviso al usuario de qué mirar.

## Fase A · Fundación (shell + componentes compartidos)

- [ ] **A1 · Componente `Panel`**
  - Acceptance: `Panel`/`PanelHeader` con eyebrow + título display (`em` acento) + meta opcional
    + body; tokens v2; sin `text-[Npx]`. Story con estados (con/sin meta, con acción).
  - Verify: tsc + vitest; render en Storybook.
  - Files: `pages/admin/_components/Panel.tsx`, `Panel.stories.tsx`.

- [ ] **A2 · Componente `TableToolbar`**
  - Acceptance: input de búsqueda (serif italic placeholder) + slots de filtro (select/pill)
    controlados; emite `{ q, filters }`; búsqueda con debounce 250ms. Story con search + 2 filtros.
  - Verify: tsc + vitest; interacción en Storybook.
  - Files: `pages/admin/_components/TableToolbar.tsx`, `TableToolbar.stories.tsx`.

- [ ] **A3 · Componente `DetailHeader`**
  - Acceptance: back link + título display (`em` acento) + fila meta mono + slot métrica derecha;
    tokens v2. Story con/ sin métrica.
  - Verify: tsc + vitest.
  - Files: `pages/admin/_components/DetailHeader.tsx`, `DetailHeader.stories.tsx`.

- [ ] **A4 · Masthead editorial del shell**
  - Acceptance: eyebrow + título "Taller administrado" (`em`) + sub + lado derecho con "en vivo"
    (punto success), botón **Actualizar** (`Button`) y `ThemeToggle` reusado; underline acento.
    Sin `text-[Npx]`. i18n es+en.
  - Verify: tsc + vitest; visual.
  - Files: `pages/admin/Dashboard/index.tsx`, `locales/{es,en}.json`.

- [ ] **A5 · Barra de 8 tabs + selector de rango reubicado + sync `?tab=`**
  - Acceptance: tabs `summary|experiment|collection|system|users|stories|pairs|balance`;
    `activeTab` sincronizado con `useSearchParams('tab')` (default `summary`); selector de rango
    (6 opciones) movido a la barra superior. Pares y Balanceo montan su contenido **existente**
    (funcional, aún sin re-skin).
  - Verify: tsc + vitest; navegar las 8 tabs; `?tab=pairs` abre Pares.
  - Files: `pages/admin/Dashboard/index.tsx`, `pages/admin/Dashboard/shared.ts`,
    `pages/admin/Pairs.tsx`, `pages/admin/EvaluatorBalance/index.tsx` (extraer contenido sin chrome).

- [ ] **A6 · Redirects de rutas viejas**
  - Acceptance: `/admin/pairs` → `/admin?tab=pairs` y `/admin/evaluator-balance` →
    `/admin?tab=balance` (`<Navigate replace>`); `/admin/pairs/:pairId`, `/admin/users/:id`,
    `/admin/stories/:id` intactas.
  - Verify: tsc; navegar las rutas viejas redirige; deep-link a ficha funciona.
  - Files: `App.tsx`.

## Fase B · Resumen

- [ ] **B1 · Ledger de KPIs + `Sparkline` línea**
  - Acceptance: tira conectada 4-col (número grande + delta + sparkline) usando `Panel`/ledger;
    `Sparkline` gana `variant="line"|"bars"` (default `bars`); ledger usa `line`. **No** se
    pierde delta ni tono. i18n.
  - Verify: tsc + vitest (story de Sparkline ambas variantes).
  - Files: `pages/admin/Dashboard/parts/StatsSection.tsx`, `parts/StatCard.tsx` (→ ledger),
    `parts/Sparkline.tsx`, `Sparkline.stories.tsx`.

- [ ] **B2 · Serie diaria (área dual) + breakdowns + jobs**
  - Acceptance: serie generaciones+evaluaciones (área dual) en `Panel`; breakdowns por origen y
    por modelo (barras h); salud de jobs (4 números). Sin `text-[Npx]`.
  - Verify: tsc + vitest; visual.
  - Files: `parts/TimeSeriesSection.tsx`, `parts/BreakdownSection.tsx`, `parts/JobsSection.tsx`.

## Fase C · Experimento + Recolección

- [ ] **C1 · Experimento**
  - Acceptance: win-rate como barra apilada con segmento de empate + labels; dimensiones
    agrupadas **conservando los 4 toggles** (Modo/Método/Estrategia/Modelo) y `DIM_PALETTE`.
    `Panel`. i18n.
  - Verify: tsc + vitest; el toggle Modelo sigue funcionando.
  - Files: `parts/ExperimentTab.tsx`, `parts/experiment/WinRateChart.tsx`,
    `parts/experiment/DimensionChart.tsx`.

- [ ] **C2 · Recolección**
  - Acceptance: ledger (creados/evaluados/pendientes/conversión) + funnel por tipo de par +
    tiempos por segmento + comentarios (Le gustó/No le gustó/Comentarios + fecha), conservando
    "puntuados sin comentarios". `Panel`.
  - Verify: tsc + vitest; visual.
  - Files: `parts/CollectionTab.tsx`, `parts/collection/FunnelCards.tsx`,
    `parts/collection/EvaluatorTimes.tsx`, `parts/collection/SurveyList.tsx`.

## Fase D · Sistema

- [ ] **D1 · Tokens + fallos + latencia (re-skin)**
  - Acceptance: tokens (área + tabla), fallos por finish_reason, latencia p50/p95 — todo en
    `Panel` con tablas v2 (zebra/hover, num mono right). Sin `text-[Npx]`.
  - Verify: tsc + vitest; visual.
  - Files: `parts/SystemTab.tsx`, `parts/system/TokensChart.tsx`, `parts/system/FailureRate.tsx`,
    `parts/system/LatencyTable.tsx`.

- [ ] **D2 · Actividad con `TableToolbar` + paginación circular + endpoints**
  - Acceptance: actividad API usa `TableToolbar` (method/status/q **wired** a `/recent-activity`);
    `PaginationBar` con botones circulares `‹ ›` + "1–N de M · pág/total"; **top-endpoints
    conservado**. Drilldown desde Usuarios sigue andando.
  - Verify: tsc + vitest; filtrar por status/method/q cambia resultados.
  - Files: `parts/ActivityTab.tsx`, `parts/EndpointsTab.tsx`, `parts/PaginationBar.tsx`.

## Fase E · Usuarios + Cuentos

- [ ] **E1 · Usuarios**
  - Acceptance: tabla v2 (zebra+hover, badges admin/user) + `TableToolbar` wired (`q`+`role` a
    `/users`) + paginación circular + acciones **Autorizar/Revocar** + drilldown a Actividad.
  - Verify: tsc + vitest; buscar/filtrar rol cambia resultados; revocar/autorizar funciona.
  - Files: `parts/UsersTab.tsx`, `parts/SortableHead.tsx`.

- [ ] **E2 · Cuentos**
  - Acceptance: tabla v2 + `TableToolbar` wired (`generation_model`/`judge_model`/`mode_id` a
    `/generations`) + paginación + columna Cuento al 30%, run_id truncado.
  - Verify: tsc + vitest; filtros cambian resultados.
  - Files: `parts/StoriesTab.tsx`.

## Fase F · Pares + Balanceo (re-skin de las tabs)

- [ ] **F1 · Pares (tab)**
  - Acceptance: tabla v2 (tipo con acento, LaaJ/Humano A·B num mono, "Ver →" a la ficha) dentro
    de la tab; sin chrome de página. Paginación.
  - Verify: tsc + vitest; "Ver →" abre `/admin/pairs/:id`.
  - Files: `pages/admin/Pairs.tsx`.

- [ ] **F2 · Balanceo (tab)**
  - Acceptance: `Panel` con sumbar apilada + sliders target/actual (fill + thumb + barra actual +
    meta) + footer "Σ 100%" + Guardar; **conserva** los toggles Presets/Consigna/Modelo y el
    guardado. Sin chrome de página.
  - Verify: tsc + vitest; guardar persiste (mismo endpoint).
  - Files: `pages/admin/EvaluatorBalance/index.tsx`, `EvaluatorBalance/parts/DimensionCard.tsx`,
    `EvaluatorBalance/parts/Meter.tsx`, `EvaluatorBalance/parts/StackedBar.tsx`.

## Fase G · Fichas de detalle

- [ ] **G1 · UserDetail**
  - Acceptance: `DetailHeader` editorial (nombre `em` + badge rol + meta con counts inline) +
    heatmap + estantería (`Shelf`) + evals recientes (tabla) + actividad (tabla) — **todo
    conservado**.
  - Verify: tsc + vitest; visual.
  - Files: `pages/admin/UserDetail.tsx`.

- [ ] **G2 · StoryDetail**
  - Acceptance: `DetailHeader` + promedio del juez en grande (display itálico acento) + drop cap
    en el texto; rúbrica (`ScoreCard` con "qué le falta para el 10") y **comparación de
    candidatos conservadas**; evals humanas + survey conservadas.
  - Verify: tsc + vitest; el toggle de candidatos sigue andando.
  - Files: `pages/admin/StoryDetail.tsx`.

- [ ] **G3 · PairDetail (reescritura visual)**
  - Acceptance: `DetailHeader` + bloque "trama + elenco" + 2 tarjetas de cuento (romano + header
    `bg-sunk` + scores LaaJ/Humano + fade-out); **conserva** survey, temperatura e interleaving.
    Sin chrome de página completo (usa el layout estándar).
  - Verify: tsc + vitest; visual; temp/interleaving y survey siguen visibles.
  - Files: `pages/admin/PairDetail.tsx`.

## Fase H · Cierre

- [ ] **H1 · Auditoría i18n + limpieza de escala**
  - Acceptance: todas las keys nuevas en `es.json` **y** `en.json` (sin huérfanas); 0 `text-[Npx]`
    arbitrarios residuales en lo tocado; ruff/format N/A (sin backend).
  - Verify: tsc + vitest; grep de `text-[` en `pages/admin`.
  - Files: `locales/{es,en}.json`, varios `pages/admin/**`.

- [ ] **H2 · Smoke + checklist "Nunca" (cero regresiones)**
  - Acceptance: Playwright recorre 8 tabs + 3 fichas, 0 errores de consola, dark mode invierte,
    filtros de Usuarios/Cuentos/Actividad cambian resultados; checklist "Nunca" del spec
    verificado (toggle Modelo, comparación candidatos, surveys, top-endpoints, Autorizar/Revocar,
    rangos 2D/4D, heatmap/Shelf). Actualizar `notas.md` con hallazgos.
  - Verify: smoke verde; checklist OK.
  - Files: `docs/specs/2026-06-10-06-admin-v2/notas.md`.

## Notas de cierre del paquete SDD

- Las 3 fases (spec + plan + tasks) se commitean **juntas en un solo commit** junto con
  `audit/design_handoff_tesis/prototipos/12-AdminV2.html`. **No** se commitean las imágenes de
  `assets/screenshots/` ni `11-Libro.html`.
- Backend: **sin cambios** previstos. Si IMPLEMENT descubre un dato faltante, se discute antes
  (Límite "Preguntar primero").

# Plan: Rediseño v2 de Admin (handoff `12-AdminV2`)

> FASE 2 · PLAN — pendiente de OK humano antes de avanzar a TASKS.
> Referencia: [`./spec.md`](./spec.md).

## Resolución de las preguntas abiertas del spec

- **Granularidad**: **un solo PR, súper completo, todo incluido** (pedido explícito del
  usuario — nada diferido a carry-over). Se organiza en **8 fases con checkpoint** (A–H);
  cada fase termina con commit + `docker compose up --build -d` para revisión en vivo.
- **Ubicación de componentes nuevos**: carpeta nueva `frontend/src/pages/admin/_components/`
  (`Panel`, `TableToolbar`, `DetailHeader`) — son específicos del admin; si alguno se vuelve
  genuinamente reutilizable fuera de admin, se promueve a `components/` en otro PR.
- **Botón "◐ Tema" del masthead**: se **reusa** el `ThemeToggle` existente (no se duplica
  lógica). El masthead suma `ThemeToggle` + botón "Actualizar" + indicador "en vivo".

## Arquitectura objetivo

```
/admin  (Dashboard = shell único)
  ├─ masthead editorial (eyebrow · título display · "en vivo" · Actualizar · ThemeToggle)
  ├─ barra de tabs (8) + selector de rango (6 opciones) a la derecha
  │    Resumen · Experimento · Recolección · Sistema · Usuarios · Cuentos · Pares · Balanceo
  └─ TabsContent → secciones (parts/*)
Rutas que se conservan como deep-link:
  /admin/users/:userId        → UserDetail   (ficha)
  /admin/stories/:generationId→ StoryDetail  (ficha)
  /admin/pairs/:pairId        → PairDetail   (ficha)
Rutas que pasan a redirect:
  /admin/pairs                → <Navigate to="/admin?tab=pairs" replace>
  /admin/evaluator-balance    → <Navigate to="/admin?tab=balance" replace>
```

**Tab ↔ URL**: el `activeTab` del Dashboard se sincroniza con el search param `?tab=`
(`useSearchParams`). Default = `summary`. Esto habilita: (a) los redirects de las rutas
viejas, (b) deep-links a una tab, (c) volver desde una ficha a la tab correcta.

## Componentes — inventario y plan

### Nuevos (`pages/admin/_components/`)
| Componente | Rol | Notas |
|---|---|---|
| `Panel` + `PanelHeader` | Contenedor editorial dominante (eyebrow + título `em` + meta + body) | Reemplaza el uso ad-hoc de `Card`/`ChartCardHeader`; `ChartCardHeader` se reescribe encima o se deja como wrapper fino |
| `TableToolbar` | Búsqueda (input) + filtros (pills/select) sobre una tabla | Controlado; emite `{ q, filters }`; debounce de la búsqueda (250ms) |
| `DetailHeader` | Header editorial de fichas (back link + título display `em` + meta mono + slot métrica derecha) | Usado por UserDetail / StoryDetail / PairDetail |

### Adaptados (existen — cambia visual, **no** la funcionalidad)
- `StatsSection`→**Ledger** conectado (4 col, número 46px, delta, sparkline **línea**).
- `Sparkline`: agregar `variant="line" | "bars"` (default `bars` para no romper otros
  consumidores); el ledger usa `line`.
- `TimeSeriesSection` (área dual), `BreakdownSection` (barras h por origen/modelo),
  `JobsSection` (4 números), `WinRateChart` (barra apilada con segmento empate + labels),
  `DimensionChart` (**conserva** el toggle de 4: Modo/Método/Estrategia/Modelo + `DIM_PALETTE`),
  `EvaluatorTimes`, `SurveyList`, `FunnelCards` (+ ledger de Recolección),
  `TokensChart` (ya tiene serie+tabla), `FailureRate`, `LatencyTable`,
  `ActivityTab`/`EndpointsTab` (Sistema), `UsersTab`, `StoriesTab`, `PaginationBar`
  (botones circulares `‹ ›`), badges→`Tag` (`ok/err/admin/user`).
- `Pairs.tsx` y `EvaluatorBalance/` → su **contenido** se monta dentro de las tabs (se les
  quita el chrome de página completa: `min-h-screen`, header propio, back link).
- `UserDetail` / `StoryDetail` → `DetailHeader` + drop cap; StoryDetail suma promedio juez
  grande y **conserva** comparación de candidatos.
- `PairDetail` → reescritura visual completa (la página menos alineada): `DetailHeader` +
  bloque "trama + elenco" + 2 tarjetas de cuento (romano + header `bg-sunk` + fade-out) +
  **conserva** survey.

### Se conservan tal cual (sólo se consumen)
`ContributionHeatmap`, `library/Shelf` + `ShelfSkeleton`, `ScoreCard` (rúbrica con
`missing_for_excellence`), `DataTable`, primitives (`Tag`, `Eyebrow`, `Button`), `ThemeToggle`.

### Backend
**Sin cambios.** Todos los filtros ya existen (`/users` `q`+`role`; `/generations`
`generation_model`+`judge_model`+`mode_id`; `/recent-activity` `method`+`status_class`+`q`;
todos con `sort_by`/`sort_dir`). Deltas de KPIs ya vienen en `/overview`.

## Fases (orden de implementación + checkpoint)

Cada fase: implementar → `tsc -b --force` limpio + vitest verde → commit → `up --build -d` →
avisar al usuario qué cambió y qué mirar.

- **A · Fundación**: `Panel`, `TableToolbar`, `DetailHeader` (con stories) + masthead editorial
  (eyebrow/título/"en vivo"/Actualizar/ThemeToggle/underline acento) + barra de 8 tabs +
  selector de rango reubicado + sync `?tab=` + redirects de `/admin/pairs` y
  `/admin/evaluator-balance`. Pares y Balanceo se montan **funcionales** (contenido existente,
  sin re-skin todavía) para no romper nada.
- **B · Resumen**: Ledger + serie diaria (área dual) + breakdowns + salud de jobs.
- **C · Experimento + Recolección**: win-rate apilado + dimensiones (4 toggles) + ledger de
  Recolección + funnel + tiempos + comentarios.
- **D · Sistema**: tokens (chart+tabla) + fallos + latencia + actividad con `TableToolbar`
  (method/status/q wired) + paginación circular + top-endpoints conservado.
- **E · Usuarios + Cuentos**: tablas v2 + `TableToolbar` wired (Usuarios `q`+`role`; Cuentos
  `generation_model`/`judge_model`/`mode_id`) + paginación + badges + acciones
  Autorizar/Revocar + drilldown a Actividad.
- **F · Pares + Balanceo (re-skin de las tabs)**: Pares tabla v2; Balanceo panel con sumbar +
  sliders target/actual + footer "Σ 100%" + Guardar.
- **G · Fichas de detalle**: UserDetail (`DetailHeader` + heatmap/Shelf existentes),
  StoryDetail (`DetailHeader` + promedio juez grande + drop cap + comparación conservada),
  PairDetail (reescritura completa).
- **H · Cierre**: auditoría i18n (es+en) de keys nuevas, limpieza de clases `text-[Npx]`
  residuales, stories nuevas verdes, smoke Playwright de las 8 tabs + 3 fichas + filtros +
  dark mode, y verificación del checklist "Nunca" (cero regresiones).

## Dependencias y paralelismo

- **A es bloqueante** (todo lo demás consume `Panel`/`TableToolbar`/`DetailHeader` y el shell).
- B–G son independientes entre sí una vez hecho A (se hacen en orden por prolijidad de review,
  pero no hay acople fuerte). H va al final.
- Dentro de cada fase, los `parts/*` son hojas → bajo riesgo de conflicto.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Tabs (estado local Radix) ↔ URL para redirects | `useSearchParams` sincroniza `?tab=`; default `summary`; redirects con `<Navigate replace>` |
| Lift de `Pairs`/`EvaluatorBalance` a tabs duplica chrome (doble padding, `min-h-screen`) | Extraer el **contenido** a un componente sin chrome; el shell aporta el layout |
| Cambiar `Sparkline` a línea rompe otros consumidores | `variant` con default `bars`; sólo el ledger pide `line` |
| Perder el toggle **Modelo** / `DIM_PALETTE` de Experimento (regresión) | Listado explícito en "Nunca"; el smoke de H lo verifica |
| Filtros disparan refetch storm | Debounce 250ms en `TableToolbar`; reset de page al cambiar filtro; TanStack `keepPreviousData` |
| Drop cap con `::first-letter` | Variante arbitraria `[&::first-letter]:…` (permitida; no es `text-[Npx]`) |
| Explosión de keys i18n | Reusar el namespace `admin.*` existente; auditoría es+en en H |
| PR grande difícil de revisar | Checkpoints A–H con commit por fase + descripción de qué mirar |

## Verificación por checkpoint

- `cd frontend; pnpm exec tsc -b --force` → 0 errores.
- `cd frontend; pnpm exec vitest run --project=storybook` → verde (incluye stories nuevas).
- `docker compose up --build -d` + `http://localhost:8000/health` → 200; revisión visual.
- Cierre (H): smoke Playwright (8 tabs + 3 fichas, 0 errores de consola, dark mode, filtros).

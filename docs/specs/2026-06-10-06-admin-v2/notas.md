# Notas de implementación — Admin v2 (fase 6)

Hallazgos y decisiones durante IMPLEMENT. Complementa [`./spec.md`](./spec.md),
[`./plan.md`](./plan.md) y [`./tasks.md`](./tasks.md).

## Decisiones tomadas en el camino

- **Tab ↔ URL**: el tab activo y el rango viven en la query (`?tab=`, `?range=`)
  vía `useSearchParams`. Habilita deep-links y los redirects de las rutas viejas
  (`/admin/pairs`, `/admin/evaluator-balance`).
- **Componentes nuevos** en `pages/admin/_components/`: `Panel`, `TableToolbar`,
  `DetailHeader` (con stories).
- **`TableToolbar.search` controlado** (sin debounce interno): el consumidor
  debounce con `useDebouncedValue`. Necesario para el "pulse" de drilldown
  (Usuarios → Actividad setea el search desde afuera).
- **`LedgerCell`** nuevo (no se repurpuso `StatCard`, que sigue usándose en
  Recolección). `Sparkline` ganó `variant="line"|"bars"`.
- **Filtros**: el backend ya soportaba todo (`/users` q+role, `/recent-activity`
  method+status+q, `/generations` model/judge/mode) salvo la **búsqueda de texto
  de Cuentos**, que se agregó (`q` ilike sobre `run_id` + `story_text`) — única
  excepción al "frontend-only" del spec, consultada y aprobada.
- **`AdminRepository` facade**: el `q` nuevo debía propagarse también por el
  facade (regresión 500 detectada en vivo); se agregó passthrough + test HTTP
  que recorre router → facade → repo.
- **Balanceo**: el sumbar ahora se muestra siempre (no sólo en modo custom) y el
  slider pasó a un track + fill de acento + thumb (range nativo transparente
  encima para accesibilidad), para que se lea como v2 también en modo automático.

## Cosas que el prototipo simplifica y se conservaron (no se quitó funcionalidad)

- Toggle **Modelo** en Experimento (4 ejes) + `DIM_PALETTE`.
- **Comparación de candidatos** (interleaving/winner) en StoryDetail.
- **Survey** en PairDetail y StoryDetail.
- **top-endpoints** en Sistema.
- Acciones **Autorizar/Revocar** + drilldown a Actividad en Usuarios.
- Rangos **2D/4D** (se mantienen los 6).
- KPIs de evaluadores (Únicos/Repetidores/…) en Recolección — el prototipo no los
  dibuja; se dejaron (apilados).
- Columnas `A/B (modo)` de Pares: se quitaron por ser redundantes con el Tipo
  (`0v4`); sin pérdida de información.

## Smoke (Playwright, build local)

Las 8 tabs (`?tab=…`) + las fichas cargan con **0 errores de consola**:

- Resumen (ledger + serie dual + breakdowns + jobs), Experimento (win-rate
  apilado + dimensiones con los 4 toggles), Recolección, Sistema, Usuarios
  (badges + Autorizar/Revocar), Cuentos (buscador filtra de verdad vía backend
  `q`), Pares, Balanceo (sumbar + sliders custom).
- Fichas: UserDetail, StoryDetail (drop cap + promedio juez), PairDetail
  (editorial, romanos + scores).
- **Dark mode** invierte correctamente en todo el panel.

## Carry-over

- Sin items nuevos. (Pendiente previo no relacionado: CO-44 — botones nativos en
  SortableHead/StoryDetail → primitive Button.)

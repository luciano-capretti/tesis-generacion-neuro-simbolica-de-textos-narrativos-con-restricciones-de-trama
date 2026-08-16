# Tasks: Rediseño v2 — Pantalla 07 · Documentación

> Fase TASKS del flujo `spec-driven-development`. Deriva de [`./plan.md`](./plan.md). Cada tarea es
> autocontenida (≤ ~5 archivos), con criterio de aceptación y verificación. Ordenadas por dependencia.

## T1 · Trigger externo para `CommandPalette` (context)

- [ ] Crear `frontend/src/context/CommandPaletteContext.tsx`: provider con estado `{ open, setOpen }`
      + hook `useCommandPalette()` (error si se usa fuera del provider, como `useAuth`).
- [ ] Refactor `frontend/src/components/CommandPalette.tsx`: quitar `useState(open)` local y leer
      `open`/`setOpen` del context. El effect de keydown `⌘K`/`Ctrl+K` queda **idéntico** (solo cambia
      la fuente del setter).
- [ ] Montar `CommandPaletteProvider` en `frontend/src/providers/AppProviders.tsx` envolviendo
      `children` (queda por dentro de Theme/Query/Auth, por fuera del router → cubre `RootLayout` y
      todas las páginas).
- **Acceptance:** `⌘K`/`Ctrl+K` y `Esc` siguen abriendo/cerrando la paleta; existe `useCommandPalette()`
      consumible desde cualquier página.
- **Verify:** `cd frontend && pnpm exec tsc -b --force` limpio. Smoke manual de `⌘K` al final (T11).
- **Files:** `context/CommandPaletteContext.tsx` (nuevo), `components/CommandPalette.tsx`,
      `providers/AppProviders.tsx`.

## T2 · Datos de presentación en `shared.ts`

- [ ] Agregar `ARC_PATHS: readonly string[]` (6 paths SVG, viewBox `0 0 150 56`), en el orden de
      `doc.arcs.items` (Viaje del héroe, Maduración, Búsqueda, Venganza, Tragedia, Redención). Tomados
      del prototipo `07-Documentacion.html`.
- [ ] Agregar `type ModeBarTone = "faint" | "accent" | "ink" | "accentInk"` y
      `MODE_DIAGRAMS: readonly (readonly { h: number; tone: ModeBarTone }[])[]` (una fila de barras por
      modo, en el orden de `doc.modes.items`).
- [ ] Extender `RubricItem` a `{ num; name; desc; lowAnchor; highAnchor; penalty }` y agregar
      `RUBRIC_PEAKS: readonly number[]` (enteros 1–10 ilustrativos del gauge, no traducible).
- **Acceptance:** los nuevos exports tipan sin error y las longitudes coinciden (6 arcos, 4 modos,
      5 criterios).
- **Verify:** `pnpm exec tsc -b --force` limpio.
- **Files:** `pages/Documentacion/shared.ts`.

## T3 · i18n: rúbrica real + anclas + search (es + en)

- [ ] Reescribir `doc.rubric.items` (es y en) a las 5 dimensiones reales con campos
      `name`/`desc`/`lowAnchor`/`highAnchor`/`penalty`:
      Sentido, Originalidad, Naturalidad, Desarrollo de personajes, Cierre/resolución
      (anclas/penalty según tabla del plan, fuente `judge_dimensions.py`).
- [ ] Ajustar `doc.rubric.lede` para que diga escala **1–10** (hoy "0 a 10").
- [ ] Agregar `doc.search` = `{ placeholder, kbd }` (es: "Buscar en la documentación…" / "⌘K";
      en: "Search the docs…" / "⌘K").
- [ ] Verificar que `es.json` y `en.json` tienen exactamente las mismas keys bajo `doc`.
- **Acceptance:** `t("doc.rubric.items")` devuelve 5 items con los 5 campos; no quedan keys huérfanas.
- **Verify:** `pnpm exec tsc -b --force` limpio (el cast de `returnObjects` matchea `RubricItem`).
- **Files:** `locales/es.json`, `locales/en.json`.

## T4 · `ReadingProgress` (componente nuevo + story)

- [ ] Crear `frontend/src/pages/Documentacion/parts/ReadingProgress.tsx`: barra `fixed inset-x-0 top-0
      h-[3px] z-[60] bg-accent`, `aria-hidden`, width = `scrollTop / (scrollHeight - clientHeight) * 100`.
      Listeners `scroll` (passive) + `resize`; `transition-[width]` con `motion-reduce:transition-none`.
- [ ] Crear `ReadingProgress.stories.tsx` con un render estático (width fijo vía prop opcional o wrapper)
      para que el harness de vitest-storybook no dependa de scroll real.
- **Acceptance:** al scrollear una página larga, el width crece monotónicamente de ~0 a ~100%.
- **Verify:** `pnpm exec vitest run --project=storybook` verde; smoke (T11) confirma el crecimiento.
- **Files:** `parts/ReadingProgress.tsx` (nuevo), `parts/ReadingProgress.stories.tsx` (nuevo).

## T5 · `ModesSection`: mini-diagrama + fix dark

- [ ] Renderizar bajo el texto de cada tarjeta un `<div aria-hidden>` con barras (`flex items-end`,
      altura fija ~26px) leyendo `MODE_DIAGRAMS[i]`; mapear `tone` → token bg
      (`bg-accent`/`bg-ink`/`bg-ink-faint`/`bg-accent-ink`).
- [ ] Reemplazar el `dark:text-[oklch(...)]` (roto, CO-36) y el `text-[oklch(...)]` arbitrario del
      número gigante por token / custom property theme-aware (definir `--doc-mode-num` en `index.css`
      si hace falta un valor por tema — ver T9).
- **Acceptance:** cada tarjeta de modo muestra su fila de barras; el número gigante se ve bien en light
      y dark sin usar `dark:`.
- **Verify:** `pnpm exec tsc -b --force` limpio; screenshots light+dark (T11).
- **Files:** `pages/Documentacion/parts/ModesSection.tsx` (+ `index.css` si T9).

## T6 · `RubricSection`: gauge real + anclas + "qué resta"

- [ ] Reescribir a layout de **filas** (1 criterio por fila; colapsa a 1 columna en angosto): nombre +
      gauge (10 segmentos, `< peak` en `bg-ink`, el pico `bg-accent` más alto, resto `bg-line`) +
      anclas `1 · {lowAnchor}` / `10 · {highAnchor}` + ejemplo `Resta: {penalty}`.
- [ ] Consumir `RUBRIC_PEAKS[i]` para el relleno del gauge. Todo lo gráfico `aria-hidden`; el dato real
      (nombre, desc, anclas, penalty) como texto legible.
- **Acceptance:** 5 filas con las dimensiones reales; gauge + anclas `1·`/`10·` + "Resta: …" visibles.
- **Verify:** `pnpm exec tsc -b --force` limpio; smoke confirma las 5 dims y anclas.
- **Files:** `pages/Documentacion/parts/RubricSection.tsx`.

## T7 · `ArcsSection`: curva de tensión SVG

- [ ] Reemplazar la barra de color superior por un chart: contenedor `bg-bg-sunk` con borde inferior,
      `<svg viewBox="0 0 150 56" preserveAspectRatio="none">` con eje (`line` horizontal `stroke-line`)
      + `path d={ARC_PATHS[i]}` (`stroke-accent`, `strokeWidth 2.2`, `strokeLinecap round`), y labels
      `inicio`/`final` (`aria-hidden`). Mantener term/def debajo y la grilla 3-col.
- **Acceptance:** los 6 arcos dibujan curvas SVG distintas con sus ejes y labels.
- **Verify:** `pnpm exec tsc -b --force` limpio; smoke verifica 6 `<path>` no vacíos.
- **Files:** `pages/Documentacion/parts/ArcsSection.tsx`.

## T8 · `index.tsx`: caja de búsqueda + montar barra

- [ ] Montar `<ReadingProgress />` al inicio del render.
- [ ] Agregar la caja de búsqueda en el hero (bajo el lead): primitive **`Button`** (`type="button"`,
      `variant` que permita estilo custom de "campo"), con icono `Search` (lucide) + `t("doc.search.placeholder")`
      + `kbd` con `t("doc.search.kbd")`. `onClick` → `useCommandPalette().setOpen(true)`.
- **Acceptance:** la caja aparece en el hero y al clickearla se abre la `CommandPalette`; la barra de
      progreso está montada.
- **Verify:** smoke (T11): click en la caja abre el panel `⌘K`.
- **Files:** `pages/Documentacion/index.tsx`.

## T9 · `index.css`: tokens theme-aware (condicional)

- [ ] Solo si T5/T6/T7 necesitan un color sin token theme-aware (caso probable: número gigante de
      modo). Agregar la custom property en `:root` + swap en `html[data-theme="dark"]` (patrón
      `--diff-*`). Si no hace falta, **omitir esta tarea**.
- **Acceptance:** ningún `var()` arbitrario nuevo ni `dark:`; colores correctos en ambos temas.
- **Verify:** screenshots light+dark (T11).
- **Files:** `frontend/src/index.css`.

## T10 · Checkpoint de tokens `bg-*`

- [ ] Verificar que `bg-accent`, `bg-ink`, `bg-ink-faint`, `bg-accent-ink`, `bg-line`, `bg-bg-sunk`
      generan utilidad en Tailwind v4 (están en `@theme`/`@theme inline`). Si alguno no, usar el token
      más cercano que sí exista o darlo de alta en `@theme`.
- **Acceptance:** todas las utilidades de color usadas en T5–T7 renderizan (no quedan clases inertes).
- **Verify:** inspección visual en el build (las barras/gauges/ejes tienen color) — smoke T11.
- **Files:** `frontend/src/index.css` (solo si falta dar de alta un token).

## T11 · Verificación integral

- [ ] `cd frontend && pnpm exec tsc -b --force` → limpio.
- [ ] `pnpm exec vitest run --project=storybook` → verde (incluye `ReadingProgress` story).
- [ ] `docker compose up --build -d` → `curl http://localhost:8000/health` = 200.
- [ ] Smoke Playwright (login local), `/documentacion`:
      (a) barra de progreso crece con scroll; (b) 6 `<path>` de arco no vacíos; (c) rúbrica con las 5
      dims reales + anclas `1·`/`10·`; (d) modos con barras; (e) `⌘K` por keydown y la caja del hero
      abren la paleta. Screenshots **light + dark**.
- **Acceptance:** todos los criterios de éxito del spec (§Criterios de éxito 1–8) verdes.
- **Verify:** este checklist completo.
- **Files:** ninguno (verificación).

## T12 · Cierre (commit único SDD + docs)

- [ ] `ruff`/`tsc` no aplican a backend (cambio FE); confirmar `tsc -b` + stories verdes.
- [ ] Commit único con spec+plan+tasks + código (Conventional Commits, sin `Co-Authored-By`, author
      `lucho.capretti@gmail.com`). Push.
- [ ] Si quedó algún ítem fuera de alcance accionable (ej. renumeración de modos 0–4), anotarlo en
      `docs/process/carry-over.md`.
- **Acceptance:** rama `feat/rediseno-v2/07-documentacion` pusheada; spec/plan/tasks commiteados con el
      código; carry-over actualizado si corresponde.
- **Verify:** `git log` / `git status` limpios; PR referencia la carpeta del spec.
- **Files:** `docs/specs/2026-06-09-07-documentacion/*`, `docs/process/carry-over.md` (si aplica).

## Notas

- **Mecanismo de un solo commit:** las 3 fases del SDD (spec/plan/tasks) se commitean **juntas** con el
  código en T12 (no 3 commits separados).
- **Estrategia de comentarios:** solo donde el porqué no es obvio (curvas keyed por orden, z-index de
  la barra vs nav, etc.).

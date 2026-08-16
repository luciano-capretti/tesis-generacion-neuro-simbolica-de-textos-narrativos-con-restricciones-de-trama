# Plan: Rediseño v2 — Pantalla 07 · Documentación

> Fase PLAN del flujo `spec-driven-development`. Deriva de [`./spec.md`](./spec.md). No avanzar a
> TASKS sin OK explícito del humano.

## Enfoque general

Cambio 100% frontend, aditivo sobre una página que ya tiene la osamenta correcta. Se agregan 4
visualizaciones de datos (barra de progreso, diagrama de modos, gauges de rúbrica, curvas de arco), se
cablea la caja de búsqueda a la `CommandPalette` existente y se corrige el contenido de la rúbrica a las
dimensiones reales. La geometría de presentación (paths de curvas, alturas de barras) vive en código
(`shared.ts`); el texto vive en i18n.

## Componentes y dependencias

```
[A] Trigger infra (CommandPalette)        ──┐
[B] Datos en shared.ts (curvas/diagramas) ──┤
[C] i18n (rúbrica real + anclas + search) ──┤
                                            ▼
[D] ReadingProgress (nuevo)        [E] ModesSection   [F] RubricSection   [G] ArcsSection
                                            │                                   │
                                            └───────────────┬───────────────────┘
                                                            ▼
                                            [H] index.tsx (hero search + ReadingProgress)
                                                            ▼
                                            [I] index.css (tokens theme-aware si hace falta)
                                                            ▼
                                            [J] Verificación (tsc -b, stories, docker, smoke)
```

- **[A], [B], [C], [D]** son independientes entre sí → se pueden hacer en cualquier orden / en paralelo.
- **[E], [F], [G]** dependen de [B] (datos) y [C] (i18n).
- **[H]** depende de [A] (para el search) y [D] (para montar la barra).
- **[I]** es reactivo: solo si una sección necesita un color que no existe como token theme-aware.

## Detalle por componente

### [A] Trigger externo para `CommandPalette`

Hoy `CommandPalette` (en `components/CommandPalette.tsx`, montada 1 vez en `RootLayout`) maneja `open`
con `useState` local y solo se abre por keydown `⌘K`/`Ctrl+K`. Para abrirla desde la caja del hero:

- Nuevo `context/CommandPaletteContext.tsx`: provider con `{ open, setOpen }` (estado mínimo) +
  hook `useCommandPalette()`.
- `CommandPalette` deja de tener `useState` propio y lee `open`/`setOpen` del context (el effect de
  keydown sigue igual, solo cambia la fuente del estado).
- Montar `CommandPaletteProvider` en `providers/AppProviders.tsx` (envuelve `children`, que contiene
  tanto el `RootLayout` con la paleta como todas las páginas) → ambos comparten estado.
- **Decisión:** context (idiomático, reusable, testeable) por sobre un `window` CustomEvent. Es el
  patrón del repo (`AuthContext`, `ThemeContext`).
- **Riesgo:** romper `⌘K`. Mitigación: no se toca el effect de keydown; smoke + story lo cubren.

### [B] Datos de presentación en `shared.ts`

- `ARC_PATHS: readonly string[]` (6 paths SVG normalizados a viewBox `0 0 150 56`), en el mismo orden
  que `doc.arcs.items` (Viaje del héroe, Maduración, Búsqueda, Venganza, Tragedia, Redención). Se
  toman del prototipo.
- `MODE_DIAGRAMS: readonly (readonly { h: number; tone: ModeBarTone }[])[]` — barras por modo (alturas
  0–100 + tono mapeado a token). `ModeBarTone = "faint" | "accent" | "ink" | "accentInk"`.
- Extender `RubricItem` a `{ num; name; desc; peak; lowAnchor; highAnchor; penalty }`.

### [C] i18n (`locales/es.json` + `locales/en.json`)

- **Reescribir `doc.rubric.items`** a las 5 dimensiones reales (fuente: `judge_dimensions.py`):

  | name | lowAnchor (1) | highAnchor (10) | penalty ("qué resta") |
  |---|---|---|---|
  | Sentido | sin sentido | prosa cristalina | contradicciones, saltos lógicos, personajes que cambian |
  | Originalidad | cliché | sorprende | giros previsibles, imágenes gastadas |
  | Naturalidad | robótico | transiciones invisibles | saltos de tono, transiciones forzadas |
  | Desarrollo de personajes | planos | arco completo | figurantes sin motivación visible |
  | Cierre / resolución | se corta | cierra con elegancia | finales colgados o abruptos |

  `desc` se conserva/ajusta al sentido real de cada dimensión. `peak` (entero 1–10 ilustrativo del
  gauge) va en `shared.ts` o en el item; se decide en TASKS (preferible en datos no traducibles).
- **`doc.rubric.lede`**: ajustar a "escala 1–10" (hoy dice 0–10) para no contradecir las anclas.
- **`doc.search`**: `{ placeholder: "Buscar en la documentación…", kbd: "⌘K" }`.
- es y en **sincronizados** (mismas keys).

### [D] `ReadingProgress.tsx` (nuevo, en `pages/Documentacion/parts/`)

- Barra fija arriba (`fixed inset-x-0 top-0 h-[3px] z-[60] bg-accent`), `aria-hidden`, `width` = % de
  scroll de la página (`scrollTop / (scrollHeight - clientHeight)`).
- Listener de `scroll` (passive) + `resize`; `transition-[width]` corta con `motion-reduce:transition-none`.
- `z-[60]` queda **debajo** del `TopProgressBar` de navegación (`z-[9999]`), que es transitorio → sin
  conflicto visual real.
- Story mínimo `ReadingProgress.stories.tsx` (render estático con un width fijo, por el harness de
  vitest-storybook que no scrollea).

### [E] `ModesSection.tsx`

- Agregar el mini-diagrama (`<div aria-hidden>` con barras `flex items-end`) bajo el texto de cada
  tarjeta, leyendo `MODE_DIAGRAMS[i]`. Tonos vía tokens (`bg-accent`, `bg-ink`, `bg-ink-faint`,
  `bg-accent-ink`).
- **Fix latente:** reemplazar el `dark:text-[oklch(...)]` (roto, CO-36) y el `text-[oklch(...)]`
  arbitrario del número gigante por tokens / custom property theme-aware.

### [F] `RubricSection.tsx`

- Cambiar a layout de **filas** (handoff "Crit row"): nombre + gauge con marca de pico + anclas
  `1 · low` / `10 · high` + ejemplo "Resta: …". Responsive: en angosto colapsa a 1 columna.
- Gauge = 10 segmentos; los `< peak` encendidos (`bg-ink`), el del pico resaltado (`bg-accent`, más
  alto), el resto apagado (`bg-line`). Todo `aria-hidden`; el dato real está en el texto.

### [G] `ArcsSection.tsx`

- Reemplazar la barra de color superior por un **chart SVG** (`bg-bg-sunk`, borde inferior) con eje
  (`line` horizontal) + `path` = `ARC_PATHS[i]` (`stroke-accent`), y labels `inicio`/`final`.
- Mantener term/def debajo. La grilla 3-col actual se conserva.

### [H] `index.tsx`

- Montar `<ReadingProgress />` al tope del componente.
- Agregar la **caja de búsqueda** en el hero (debajo del lead): trigger que abre la paleta vía
  `useCommandPalette().setOpen(true)`. Se usa el **primitive `Button`** (no `<button>` nativo),
  `type="button"`, estilado como campo de búsqueda (icono `Search` lucide + placeholder + `kbd ⌘K`).
  Texto vía `t("doc.search.*")`.

### [I] `index.css`

- Solo si [E]/[F]/[G] necesitan un color sin token theme-aware. `--accent`, `bg-bg-sunk`, `bg-line`,
  `bg-ink` ya son theme-aware. Probable: **ningún** token nuevo. Si el número gigante de modo (hoy
  arbitrario claro/oscuro) necesita un valor por tema, se agrega `--doc-mode-num` swapeado en
  `html[data-theme="dark"]` (patrón `--diff-*`).

## Orden de implementación

1. **[A]** Trigger infra (context + refactor palette + provider).
2. **[B]** Datos en `shared.ts`.
3. **[C]** i18n (rúbrica real + anclas + search), es+en.
4. **[D]** `ReadingProgress` + story.
5. **[E]** ModesSection (diagrama + fix dark).
6. **[F]** RubricSection (gauge + anclas + contenido).
7. **[G]** ArcsSection (curva SVG).
8. **[H]** `index.tsx` (search box + montar ReadingProgress).
9. **[I]** Tokens theme-aware en `index.css` (solo si surge necesidad).
10. **[J]** Verificación integral.

## Checkpoints de verificación

- Tras **[A]**: `tsc -b` limpio; `⌘K` sigue abriendo/cerrando la paleta (smoke).
- Tras **[C]**: es y en con las mismas keys (sin huérfanas); `tsc -b` (los tipos `returnObjects`
  matchean `RubricItem`).
- Tras **[E]/[F]/[G]**: verificar que los `bg-*` usados existen como utilidad de token (si alguno no
  genera utilidad en Tailwind v4, usar el token más cercano o definirlo en `@theme`).
- Final **[J]**:
  - `cd frontend && pnpm exec tsc -b --force` → limpio.
  - `pnpm exec vitest run --project=storybook` → verde (incl. nuevo story).
  - `docker compose up --build -d` → `/health` 200.
  - Smoke Playwright (login local): `/documentacion` →
    (a) barra de progreso crece con scroll; (b) 6 `<path>` de arco no vacíos; (c) rúbrica con las 5
    dims reales + anclas `1·`/`10·`; (d) modos con barras; (e) la caja abre la paleta `⌘K`.
    Screenshots **light + dark**.

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Refactor de `CommandPalette` rompe `⌘K` | No tocar el effect de keydown; smoke + story de la paleta. |
| Dos barras fijas arriba (nav vs lectura) | `z` de lectura (60) < nav (9999); la de nav es transitoria. |
| `bg-ink-faint`/`bg-accent-ink` sin utilidad en TW v4 | Checkpoint dedicado; fallback a token cercano o alta en `@theme`. |
| Contenido de rúbrica incorrecto | Tomar anclas literalmente de `judge_dimensions.py`; revisar en TASKS. |
| Colores de gauge/curva flojos en dark | Tokens theme-aware (`--accent`, `bg-ink`); screenshots dark en smoke. |
| `returnObjects` desalineado con tipos TS | Extender `RubricItem` y castear igual que el resto; `tsc -b` lo caza. |

## Fuera de alcance (explícito)

- Renumeración de modos 1–4 → 0–4 y nombres de autor (Hinton/Schank/…): NO en este PR (decisión del
  humano: modos con números). Posible carry-over de corrección de contenido.
- Cualquier otra pantalla, el shell, o el routing (`/documentacion` se mantiene).

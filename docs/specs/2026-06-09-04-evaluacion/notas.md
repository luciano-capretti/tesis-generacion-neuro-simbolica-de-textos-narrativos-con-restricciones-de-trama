# NOTAS — Evaluación (rediseño v2, fase 4)

Notas de implementación, hallazgos y desviaciones del IMPLEMENT.

## Resultado

`/evaluacion` (leer + puntuar) rediseñada per handoff. La página ya estaba en tokens v2, así
que fue un rediseño de layout/jerarquía, no migración.

## Los 3 arreglos P1

- **P1-1 título.** `splitTitleHighlight(title, 2)` (nuevo en `lib/storyDisplay.ts`) parte el
  título derivado en cabeza + últimas 2 palabras (estas en italic accent). Se renderiza en
  `font-display` a **1 línea** (`truncate`), con eyebrow mono "Corrida {run_id}" arriba. Se
  quitó el `<h1>` serif que mostraba la primera frase cortada.
- **P1-2 panel sticky.** El panel pasó a una card `bg-bg-sunk` con borde, sticky `lg:top-6`.
- **P1-3 espacio muerto.** Se movió "Datos de la corrida" (del `<details>` del header) adentro
  del panel como filas `[72px | 1fr]`, y los subrayados viven en el panel con su hint.

## Otros cambios

- Layout `[lectura 1fr | panel 350px]` (de `[1.2fr | 0.8fr]`).
- Rúbrica: `DotsRating` → **`Meter`** (gauge v2, interactivo). `DotsRating` sigue en el
  evaluador público (`RubricaForm`), no se tocó.
- **Score final** como card `bg-ink text-bg` + ★ accent; en dark invierte a
  `bg-surface-raised text-ink border-line-strong` vía `useTheme().darkModeEnabled` (no `dark:`,
  roto por CO-36).
- Light-touch grilla/empty: inline `style` (color/fontSize) → Tailwind/tokens, fix del no-op
  `text-ink-2` → `text-ink-soft` (CO-37), scale classes.

## Desviación importante — subrayados (note-card stack)

El plan (C2) pedía restilar cada subrayado a la lista plana del proto (barra accent + cita
italic + nota mono). **No se hizo:** el `note-card`/`note-stack` (post-it stack con swatches de
color, regenerar, pin) lo **comparte `pages/MisGeneraciones/Detail.tsx`** (+ 72 líneas en
`index.css`). Restilarlo rompería esa pantalla (fase 09, no rediseñada) y la regla de no tocar
UI compartida. Además es un **superset** funcional de lo que pide el proto. Se conservó tal
cual; sólo se alineó el **hint del empty** ("Seleccioná un pasaje para anotar", `eval.notesHint`)
y la sección quedó dentro del panel. → carry-over **CO-40**.

## i18n

Agregadas (es+en): `eval.runEyebrow`, `eval.runFallback`, `eval.rubricCriteriaCount`,
`eval.metaTitle`, `eval.notesHint`. Quitadas (huérfanas): `eval.rubricEyebrow`,
`eval.notesEmpty`, `eval.metaDetailsSummary`, `eval.metaDetailsAria`.

## Estrategia de commits

Bloques A+B+C son un mismo render continuo de un solo archivo (`Evaluacion.tsx`) y son
inseparables (sacar el `<details>` deja `meta` sin usar hasta que el panel lo consume) → van en
**un** commit de "rediseño del main view". D (light-touch grilla/empty + i18n) va con ese mismo
commit o uno chico aparte.

## Verificación

`tsc -b --force` + `pnpm build` limpios; 98 story tests verdes. Smoke en docker: main view
(leer+puntuar) claro+oscuro generando un cuento de prueba; grilla; empty; layout mobile del
evaluador.

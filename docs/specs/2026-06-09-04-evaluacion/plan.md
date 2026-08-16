# PLAN — Evaluación (rediseño v2, fase 4)

> Spec: `./spec.md` · Rama: `feat/rediseno-v2/04-evaluacion`
> Decisiones: D1 = resaltado heurístico · D2 = `Meter` · D3 = light-touch grilla/empty

## Estrategia

La página ya está en tokens v2 y es un solo archivo (`pages/Evaluacion.tsx`, ~820 líneas)
con mucho comportamiento (marks, blocker, 3 vistas, layout mobile). Se toca **sólo la
presentación de la vista "leer + puntuar"** (cuando hay `data`), en 4 bloques con gate. La
lectura ya usa `StoryReader` (drop-cap accent + serif) → no se toca. El score card invierte en
dark vía `useTheme().darkModeEnabled` (no `dark:`, roto por CO-36).

---

## Bloque A — Header del main view + helper de título

- **A1 · Helper `splitTitleHighlight`** en `lib/storyDisplay.ts`:
  `(title: string, n = 2) => { head: string; tail: string }` — parte el título en cabeza +
  últimas `n` palabras. Casos borde: ≤`n` palabras → `head=""`, `tail=title`. Test unitario
  chico en `storyDisplay.test.ts` (si existe el archivo; si no, inline).
- **A2 · Header.** Reemplazar el `<h1>` serif por:
  - Eyebrow mono "Corrida {slug}" (`eval.runEyebrow`), slug = `data.fullResponse?.run_id`
    (fallback: `t("eval.runFallback")`).
  - Título en `font-display` a **1 línea** (`truncate`/`line-clamp-1`, `max-w`), con `head` en
    `text-ink` y `tail` en `text-accent-ink italic`.
  - Conservar tabs (`SegmentedToggle`), `ExportMenu`, Regenerar, Guardar (sin cambio
    funcional; alinear paddings/tamaños al proto si hace falta).
  - **Quitar** el `<details>` de "Datos de la corrida" del header (se mueve al panel, bloque C).

**Gate A:** `tsc -b --force` + `pnpm build` + stories verdes.

## Bloque B — Layout + rúbrica con `Meter` + score card

- **B1 · Layout.** Grid `lg:grid-cols-[1fr_350px]` (de `[1.2fr_0.8fr]`). Columna de lectura
  con `border-r border-line` + padding; panel (`<aside>`) sobre `bg-bg-sunk` con `border-l`,
  sticky `lg:top-0`. < lg: 1 columna, panel estático. Mantener `annotationsAsideRef`,
  `MarkBubble` y `useEvaluatorMobileLayout`.
- **B2 · Rúbrica.** Header del panel "Evaluá la historia" + "5 criterios · /10". Por criterio:
  fila `[nombre | valor Fraunces]` + `Meter` (interactivo, `max={10}`, `value={scores[c]}`,
  `onValueChange`, `label`). **Reemplaza `DotsRating`** (que queda vivo en el evaluador
  público). Quitar el `<span>/10` del valor si el header ya dice "/10" (según proto, el valor
  es solo el número grande Fraunces).
- **B3 · Score final card.** `useTheme().darkModeEnabled` →
  - claro: `bg-ink text-bg`
  - dark: `bg-surface-raised text-ink border border-line-strong`
  con avg en `font-display` (4xl), `/10` mono, y **★** accent en la esquina (`after:` o span
  absoluto). Mantener el avg = promedio de `scores`.

**Gate B:** tsc + build + stories + smoke visual del main view (claro y oscuro).

## Bloque C — Datos de la corrida + subrayados (llenar el espacio)

- **C1 · Datos de la corrida** dentro del panel (debajo del score): título mono + filas
  `[72px | 1fr]` (`eval.meta.*`), reusando el array `meta` que ya se computa. En
  `evaluatorFlow` (`meta` vacío) → no se renderiza el bloque.
- **C2 · Subrayados restilados.** Conservar TODA la funcionalidad de marks (crear via
  `MarkBubble`, editar nota, swatches de color, regenerar, eliminar, pin) pero alinear la
  presentación al proto: cada marca con **barra `accent`** a la izquierda + **cita italic**
  (`storyBody.slice(start,end)`) + **nota mono**, y el hint "Seleccioná un pasaje para anotar"
  (`eval.notesHint`) con la hairline. Empty → el hint.

**Gate C:** tsc + build + smoke de subrayados (crear/editar/color/eliminar) + datos de corrida.

## Bloque D — Light-touch grilla/empty + i18n + cierre

- **D1 · Grilla/empty.** Alinear la cabecera de los estados grilla (tapas evaluadas) y empty
  al lenguaje del header rediseñado (eyebrow mono + título `font-display` con acento). Sin
  rehacer su estructura ni `EvaluatedCoversGrid`.
- **D2 · i18n.** Agregar `eval.runEyebrow`, `eval.runFallback`, `eval.notesHint`,
  `eval.rubricCriteriaCount` ("5 criterios · /10") en es+en. Quitar huérfanas
  (`eval.metaDetailsSummary`, `eval.metaDetailsAria` si el `<details>` se fue).
- **D3 · `notas.md`** + gates finales.

**Gate D (final):** `tsc -b --force` · `pnpm build` · story tests · smoke en docker de:
leer+puntuar (claro+oscuro), grilla, empty, y layout mobile del evaluador · `docker compose up
--build -d`.

---

## Archivos tocados (estimado)

**Editados:** `pages/Evaluacion.tsx` (el grueso), `lib/storyDisplay.ts` (helper),
`locales/{es,en}.json`. Posible: `lib/storyDisplay.test.ts` (test del helper).

**Nuevos:** ninguno (se reusan `Meter`, `StoryReader`, `MarkBubble`, etc.).

## Riesgos y mitigaciones

- **Regresión de comportamiento** (marks, blocker, vistas, mobile) → tocar sólo presentación;
  smoke por modo en el gate D.
- **`Meter` interactivo vs `DotsRating`** → verificar a11y (teclado ↑↓/click, `aria-label` por
  criterio) y que `onValueChange` recalcula `avg` y dispara `isDirty`/blocker.
- **Score card en dark** → `useTheme()` se re-evalúa al togglear tema; verificar el invert en
  vivo.
- **Subrayados** es lo más enredado (conserva features + cambia look) → no perder ninguna
  acción existente; comparar contra el comportamiento actual.

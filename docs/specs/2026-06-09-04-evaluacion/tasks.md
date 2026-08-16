# TASKS — Evaluación (rediseño v2, fase 4)

> Plan: `./plan.md` · Rama: `feat/rediseno-v2/04-evaluacion`
> El paquete SDD (spec+plan+tasks) va en **un** commit; los bloques A–D en commits propios.

---

## Bloque A — Header del main view + helper de título

- [x] **A1** — Helper `splitTitleHighlight(title, n=2): { head, tail }` en `lib/storyDisplay.ts`
      (≤n palabras → `head=""`, `tail=title`). Test chico si hay `storyDisplay.test.ts`.
- [x] **A2** — Header: eyebrow mono "Corrida {slug}" (`eval.runEyebrow`, slug =
      `data.fullResponse?.run_id` o `eval.runFallback`) + título `font-display` 1 línea
      (`truncate`) con `head` en `text-ink` y `tail` en `text-accent-ink italic`.
- [x] **A3** — Conservar tabs (`SegmentedToggle`) + `ExportMenu` + Regenerar + Guardar; **quitar**
      el `<details>` de "Datos de la corrida" del header.
- [x] **Gate A** — `tsc -b --force` · `pnpm build` · stories verdes.

## Bloque B — Layout + rúbrica (Meter) + score card

- [x] **B1** — Grid `lg:grid-cols-[1fr_350px]`; lectura con `border-r border-line`; panel
      (`<aside>`) `bg-bg-sunk border-l`, sticky `lg:top-0`; < lg 1 col + panel estático.
      Mantener `MarkBubble`, `annotationsAsideRef`, `useEvaluatorMobileLayout`.
- [x] **B2** — Header del panel "Evaluá la historia" + "5 criterios · /10"
      (`eval.rubricCriteriaCount`). Por criterio: `[nombre | valor Fraunces]` + `Meter`
      (interactivo, `max=10`, `onValueChange`, `label`). Reemplaza `DotsRating`.
- [x] **B3** — Score final card: `useTheme().darkModeEnabled` → claro `bg-ink text-bg` / dark
      `bg-surface-raised text-ink border border-line-strong`; avg `font-display` + `/10` mono +
      ★ accent en esquina.
- [x] **Gate B** — tsc + build + stories + smoke visual del main view (claro y oscuro).

## Bloque C — Datos de la corrida + subrayados

- [x] **C1** — Bloque "Datos de la corrida" dentro del panel (filas `[72px | 1fr]`, `eval.meta.*`),
      reusando el array `meta`; omitido en `evaluatorFlow`.
- [x] **C2** — Subrayados restilados (barra `accent` + cita italic + nota mono + hint
      `eval.notesHint`), **conservando** crear/editar nota/swatches/regenerar/eliminar/pin.
- [x] **Gate C** — tsc + build + smoke de subrayados (crear/editar/color/eliminar) + datos.

## Bloque D — Light-touch grilla/empty + i18n + cierre

- [x] **D1** — Alinear la cabecera de los estados grilla y empty al header rediseñado (eyebrow
      mono + título `font-display` con acento); sin rehacer estructura ni `EvaluatedCoversGrid`.
- [x] **D2** — i18n (es+en): agregar `eval.runEyebrow`, `eval.runFallback`, `eval.notesHint`,
      `eval.rubricCriteriaCount`; quitar huérfanas (`eval.metaDetailsSummary`,
      `eval.metaDetailsAria` si se fue el `<details>`).
- [x] **D3** — `notas.md` de la fase.
- [x] **Gate D (final)** — `tsc -b --force` · `pnpm build` · story tests · smoke en docker:
      leer+puntuar (claro+oscuro), grilla, empty, mobile evaluador · `docker compose up --build -d`.

---

## Definición de hecho (DoD)

- Los 3 arreglos P1 implementados (título 1-línea + slug · panel sticky · espacio lleno).
- Rúbrica con `Meter`; score card `bg-ink`/★ con invert correcto en dark.
- Comportamiento intacto: marks (todas las acciones), blocker, vistas edición/libro, export,
  layout mobile del evaluador, estados grilla/empty.
- Gates verdes (tsc/build/stories), claro y oscuro; i18n sin huérfanas.

# Notas de implementación

Hallazgos y decisiones durante IMPLEMENT del refactor de botones del evaluador público.

## Diseño final de variantes

Las variantes editoriales agregadas a `buttonVariants` son **solo "look"** (color, tipografía, sombra, hover); la **geometría** (padding, alto, ancho, gap) se pasa por `className` en cada uso. Razón: en cva el `size` default (`h-9 px-4 py-2`) se concatena DESPUÉS de la variante, así que pisaría cualquier padding puesto en la variante. `tailwind-merge` resuelve el conflicto a favor del `className` (que va último), por eso cada uso lleva `h-auto` + su padding exacto.

Se agregó `font-normal` a las variantes mono/display: la base cva trae `font-medium`, pero los `<button>` nativos originales no tenían peso explícito (= `normal`). Sin el reset, el texto mono/uppercase se veía más pesado que el original.

`letterpress` vs `accent`: el CTA "Generar" y el "Enviar" de la rúbrica llevan anillos inset (letterpress); el "otra vez" del ThankYou y el "Sí, enviar" del diálogo son accent **plano** (sin anillos). Confirmado en smoke que el ThankYou queda con `box-shadow: none`.

## Foco (resuelto en review)

Los `<button>` nativos heredaban el outline global `:where(button,a):focus-visible { outline: 2px solid accent }`. El primitive trae `focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring` (`--ring` = accent), que dejaba el foco en ring 1px. La review (#1) marcó que 2px→1px es una regresión a11y (WCAG 2.4.7) y contradice "visual idéntico", además de quedar inconsistente (al FAB se le había puesto ring-2 y al resto no). **Fix**: las 5 variantes editoriales (`letterpress`, `accent`, `editorial-ghost`, `pager`, `fab`) llevan `focus-visible:ring-2` (pisa el `ring-1` de la base), y se quitó el `focus-visible:ring-2` suelto del className del `HelpFab` (ahora lo aporta la variante `fab`). Grosor de foco uniforme y conservado.

## `disabled` + cursor (resuelto en review)

La base trae `disabled:pointer-events-none`, que evita mostrar `cursor: not-allowed` al hacer hover sobre un botón deshabilitado. Los `disabled:cursor-not-allowed` que habían quedado en el CTA "Generar", el `SubmitBar` y la variante `pager` eran **clases muertas** (nunca se disparan). La review (#3) pidió quitarlas para reflejar el comportamiento real; hecho. El botón deshabilitado se distingue por `opacity`.

## `whitespace` en CTAs `w-full` (resuelto en review)

La base trae `whitespace-nowrap`, que los nativos no tenían. La review (#2) marcó que en un CTA `w-full` con label i18n variable (ThankYou "otra vez") un label largo podría no envolver y desbordar. Los labels actuales son cortos y no desbordan, pero se restauró `whitespace-normal` en los dos CTA `w-full` con flecha (Landing CTA y ThankYou "otra vez") para conservar la capacidad de wrap del original y ser a prueba de i18n.

## Smoke (Playwright MCP, vía Vite dev server con proxy a backend real)

Recorrido completo del evaluador público con un par real generado:
- Landing: CTA "Generar" (letterpress, accent + anillos), pager ‹/›, FAB "?" → todos `cursor: pointer`, visual idéntico.
- Evaluación: "Ocultar" (link), gauges de rating (no migrados, intactos), "Enviar evaluación" (letterpress, disabled→habilitado).
- Diálogo: "Volver" (ghost, borde line, rounded-sm) + "Sí, enviar" (accent, rounded-sm).
- ThankYou: "Evaluar otro par" (accent plano, sin anillos) + "Terminar por ahora" (ghost).
- Farewell: "Volver al taller" (ghost).
- Onboarding (iframe HTML): "Generar"/"Empezar" (.letterpress) + "Saltar" → `cursor: pointer`.
- **0 errores de consola** en todo el flujo.

`npx tsc --noEmit`, `pnpm lint` (solo 1 warning pre-existente ajeno) y `prettier` limpios. 0 `<button>` nativos en `EvaluatorApp.tsx` y `HelpFab.tsx`.

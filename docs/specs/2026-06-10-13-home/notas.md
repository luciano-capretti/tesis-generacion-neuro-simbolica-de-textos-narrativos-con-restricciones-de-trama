# Notas de implementación — Home v2 (pliego editorial)

Hallazgos y desviaciones deliberadas respecto del plan, registradas durante IMPLEMENT.

## Backend (Fase A)

- El `top_mode_row` de `my_stats` ya traía el conteo (`row[1]`); solo faltaba exponerlo.
- La serie por día se unificó en **un solo query** (`func.date(created_at)` + `group_by`) que
  alimenta racha + sparkline + delta, reemplazando el `select(distinct)` previo.
- `sparkline` es densa de **14 días** (rellena ceros); el frontend omite el trazo si toda la
  serie es 0 (sin inventar señal).
- `test_my_stats.py` nuevo (6 casos). El `story_generation_factory` ganó un kwarg opcional
  `created_at` para fijar fechas (aditivo, backward-compatible).

## CSS: Tailwind-first (desvío de la Fase B "bloque CSS HOME v2")

Por pedido explícito de usar buenas clases de Tailwind, el cromado se hizo **en utilities
dentro de los componentes** en vez de un bloque grande en `index.css`:

- Highlight del título, cinta/sello del specimen, drop cap, rotaciones, sello circular,
  escena de biblioteca (pila/estante), sparkline → todo Tailwind (`before:`/`after:`,
  `[writing-mode:vertical-rl]`, arbitrary gradients, etc.).
- Los colores que dependen del tema (marginalia, cinta) **reusan las vars `--note-*`** ya
  existentes en `index.css` (swappean por `data-theme`). No se agregaron vars nuevas.
- Resultado: `index.css` no se tocó para esta pantalla.

## Decisiones de componentes

- **`FlowCard`**: el raíz pasó de `<button>` a `div[role=radio]` para poder anidar el `Button`
  real de la barra CTA sin caer en button-en-button (el prototipo usa el mismo patrón).
  Seleccionar ya **no navega**: despliega la barra; el botón "Empezar" navega (`onStart`).
- **`PreviewCard`**: se quitó `rubricLabel` (la rúbrica del prototipo no tiene fila de header)
  y la rúbrica pasó de `Meter` a **barras segmentadas de 10 celdas** (`Track`). Los 3 post-its
  se redujeron a **una marginalia** (`notes[0]`).
- **`HomeBitacora`**: sin story (depende de `useMyStats` + auth, igual que el viejo
  `HomeStats` que tampoco tenía). Sin usuario/datos rinde `null`; validado en vivo con
  Playwright (53 cuentos, sparkline, 7.9/10·69 evals).
- **`HomeLibrary`**: presentacional → sí tiene story (con `MemoryRouter`).
- `top_mode` se muestra como su `mode_id` crudo + conteo (p. ej. "4 · 35"), consistente con el
  comportamiento previo de `HomeStats`. Mapear id→label queda fuera de alcance.

## Responsive

Se usaron los breakpoints estándar del proyecto (`md` 768 / `lg` 1024) en vez del `1000px`
literal del prototipo. El hero apila bajo `lg`; bitácora/biblioteca/pipeline densifican entre
768–1024 y apilan bajo `md`. Verificado a 820px: sin overflow ni roturas.

## Validación final

`tsc -b --force` exit 0 · `vitest --project=storybook` 110/110 · i18n parity es↔en 0 ·
`pytest test_my_stats.py` 6/6 · build de prod OK · Playwright en `/dashboard`: pliego completo
con datos reales (light + dark), CTA fundido navega a `/requerimiento` con `state.flow`,
responsive a 820px.

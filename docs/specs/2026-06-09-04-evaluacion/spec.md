# SPEC — Evaluación (rediseño v2, fase 4)

> Rama: `feat/rediseno-v2/04-evaluacion` · base: umbrella `design/audit-home-requerimiento`
> Handoff: `audit/design_handoff_tesis/pantallas/04-evaluacion.md` + `prototipos/04-Evaluacion.html`
> Fecha SPECIFY: 2026-06-09

## 1. Objetivo

Aplicar el rediseño v2 del handoff a la pantalla **Evaluación** (`/evaluacion`,
`frontend/src/pages/Evaluacion.tsx`): leer el cuento generado y puntuarlo contra la rúbrica.
Implementar los **3 arreglos P1 obligatorios** del handoff y alinear el layout/visual al
prototipo, sin tocar el comportamiento (marks, blocker de cambios sin guardar, vistas
edición/libro, export, layout mobile del evaluador, estados grilla/vacío).

> **No es una migración de tokens:** la página ya está en el sistema v2 (`text-ink`,
> `border-line`, `bg-bg-sunk`, `bg-surface`…). Es un **rediseño de layout/jerarquía** per
> handoff. Tampoco usa `RubricaForm` (tiene rúbrica inline propia) → sin spillover a otras
> pantallas.

## 2. Contexto

- Tras generar en Requerimiento/Evaluadores, el runtime navega a `/evaluacion` con el cuento
  en `location.state` (`EvaluacionLocationState`). Sin state (deep-link/reload/navbar) la
  página muestra una **grilla de tapas evaluadas** o un **empty editorial** — eso queda fuera
  del rediseño (el handoff sólo cubre "leer + puntuar").
- La vista principal hoy: header (título serif derivado + tabs Edición/Vista/Libro + Export +
  Regenerar + Guardar; "Datos de la corrida" en un `<details>` colapsable), y un grid
  `[1.2fr | 0.8fr]` con la lectura (`StoryReader`) a la izquierda y un aside sticky con la
  rúbrica (`DotsRating` por criterio), el score final (card `bg-bg-sunk`) y los subrayados
  (note-cards).
- **Componentes que ya existen y se reusan:** `components/ui/meter.tsx` (gauge editorial v2:
  10 segmentos, pico accent, invitación punteada — reemplaza al BEM `.gauge`), `StoryReader`,
  `MarkBubble`, `SegmentedToggle`, `ExportMenu`, `UnsavedChangesModal`, `StoryBook`.

## 3. Los 3 arreglos P1 (obligatorios del handoff)

- **P1-1 · Título derivado, no la primera frase cortada.** Hoy `titleFromStory` corta el
  cuento a 80 chars → título roto ("…traía un cuaderno mojado en un"). Renderizar el título a
  **1 línea con elipsis controlada** (no wrap a varias líneas), en Fraunces (display), y
  agregar arriba un **eyebrow mono** con el slug de la corrida ("Corrida {run_id} ·
  {REQ/EV-###}"). Si no hay título derivable, fallback "Sin título · {slug}".
- **P1-2 · Panel de rúbrica sticky.** El panel "Evaluá la historia" queda fijo a la derecha
  mientras se lee (ya es sticky; se refina a `bg-bg-sunk` con `border-left`, `top: 0`).
- **P1-3 · Llenar el espacio muerto.** Mover **Datos de la corrida** (modo, modelo, juez,
  AOIs, tokens) del `<details>` del header **adentro del panel** como filas clave/valor mono;
  y restilar **Subrayados** con barra `accent` + cita italic + nota mono + hint
  ("Seleccioná un pasaje para anotar").

## 4. Alcance (cambios de diseño)

1. **Header de pantalla.** Eyebrow "Corrida …" (slug mono) + título Fraunces derivado a 1
   línea. Tabs Edición/Vista/Libro (pill segmented, ya existe `SegmentedToggle`) + Export +
   Regenerar + Guardar. (El accent-em sobre parte del título del proto no es generable de
   texto arbitrario → ver D1.)
2. **Layout.** Grid `[lectura 1fr | panel 350px]`; lectura con `border-right`, panel sobre
   `bg-bg-sunk` con `border-left`, sticky `top:0`. Drop cap `accent-ink` + Source Serif
   ~17.5px/1.74 en la lectura (verificar/asegurar en `StoryReader`). < 1000px: una columna,
   panel estático abajo.
3. **Rubric panel.** Header "Evaluá la historia" + "5 criterios · /10". Cada criterio:
   nombre + valor grande Fraunces + **`Meter`** (gauge 10, reemplaza `DotsRating`). 
4. **Score final.** Card `bg-ink text-bg` con el promedio en Fraunces grande + `/10` + **★**
   accent en la esquina; en dark, invertir a `bg-surface-raised` + `border-line-strong`.
5. **Datos de la corrida** dentro del panel (filas `72px | 1fr` mono/valor).
6. **Subrayados** restilados (barra accent + cita italic + nota mono + hint), conservando la
   funcionalidad de marks (crear/editar/color/eliminar/regenerar).

## 5. Fuera de alcance (se preserva tal cual)

- Estados **grilla de tapas** y **empty** (sin `data`): se conserva su estructura; sólo se
  ajusta la **cabecera** para que combine con el header rediseñado (light-touch, ver D3).
- Comportamiento: selección de texto/`MarkBubble`, blocker de cambios sin guardar
  (`useBlocker` + `UnsavedChangesModal`), vistas **edición**/**libro** (`StoryBook`), export,
  layout mobile del evaluador (`useEvaluatorMobileLayout`), nota de candidatos.
- Lógica de guardado (`useSubmitHumanEvaluation`), navegación, `titleFromStory` (su salida se
  re-renderiza, no se reescribe el algoritmo salvo lo mínimo para P1-1).

## 6. Decisiones resueltas (review del SPEC, 2026-06-09)

- **D1 — Accent-em en el título → HEURÍSTICA DE RESALTADO.** Render del título derivado en
  Fraunces a 1 línea con elipsis, resaltando las **últimas N palabras** (default 2) en italic
  `accent-ink`. Helper que parte el título en `head` + `tail` (últimas N palabras); casos
  borde: título de ≤2 palabras → todo el título en accent; 1 palabra → esa. Es decorativo y
  best-effort (no semántico), pero da el look del proto sin frase cortada.
- **D2 — `DotsRating` → `Meter` (gauge).** Reemplazar `DotsRating` por el `Meter` v2
  (interactivo) en el panel de Evaluación. `DotsRating` sigue vivo en el evaluador público
  (`RubricaForm`), no se toca.
- **D3 — Estados grilla/empty → LIGHT-TOUCH.** Ajustar el header de los estados grilla/empty
  para que combinen con el header rediseñado del main view (eyebrow + título Fraunces). Sin
  rehacer su estructura; solo coherencia visual de la cabecera.

## 7. Criterios de aceptación

- [ ] Título a 1 línea con elipsis (sin frase cortada a varias líneas) + eyebrow de corrida.
- [ ] Panel sticky sobre `bg-bg-sunk` con `border-left`; lectura con drop cap accent-ink.
- [ ] Rúbrica con `Meter` (gauge) por criterio; valor Fraunces; click setea y recalcula avg.
- [ ] Score final como card `bg-ink`/★ (e invertida en dark).
- [ ] Datos de la corrida dentro del panel (no más `<details>` en el header) + subrayados
      restilados.
- [ ] Comportamiento intacto: marks, blocker, vistas edición/libro, export, mobile evaluador,
      grilla/empty.
- [ ] `tsc -b --force` + `pnpm build` limpios + story tests verdes; claro y oscuro.
- [ ] i18n: copy nuevo (eyebrow corrida, "5 criterios · /10", hint de subrayados) en es+en.

## 8. Riesgos

- **Página con mucho estado** (marks, blocker, 3 vistas, mobile layout) → tocar sólo
  presentación; smoke de cada modo.
- **Drop cap / medida de lectura** dependen de `StoryReader` (compartido con MisGeneraciones)
  → si hay que ajustarlo, verificar que no rompa esa otra pantalla (o acotar el cambio a
  Evaluación).
- **`Meter` interactivo** debe replicar la a11y de `DotsRating` (teclado, `aria-label`).

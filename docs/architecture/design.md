# Design System · Taller de cuentos

> Sistema de diseño de la app. Actualizado en la rama `feature/no-task/design-system-overhaul`. Los tokens y primitives viven en `frontend/src/index.css` y `frontend/src/components/`.

## Concepto

**Editorial digital.** La app no es una "dashboard con cositas" ni una "writing app" aséptica. Es un **taller editorial** que produce cuentos; cada generación es un **libro** que se archiva en tu biblioteca personal. Las pantallas de operación (Admin) toman prestado de Linear/Raycast; las pantallas de lectura y escritura toman prestado de Readwise Reader, iA Writer y NYT Cooking.

**Principios operativos**:

1. **Identidad editorial antes que identidad SaaS.** Paleta tierra, tipografía con alma, papel granulado, stamps, números romanos, drop caps, highlights amarillo.
2. **La lectura tiene protagonismo.** Los cuentos se presentan como objetos terminados (libro con tapa), no como output técnico.
3. **Moderno en lo invisible.** Motion con spring, dark mode warm, inputs con capas de profundidad, tokens bien pensados — pero el usuario no "ve una app", ve un taller.
4. **Una pantalla pregunta "¿qué está haciendo el usuario AHORA?"**:
   - Requerimiento / Evaluadores → *armando un pedido*.
   - Evaluación / MisGeneraciones → *leyendo o anotando un cuento*.
   - Admin → *monitoreando el taller*.
   - Home → *entrando al taller*.

---

## Tokens

### Palette — light

```css
--bg:             oklch(0.975 0.008 85);
--bg-sunk:        oklch(0.955 0.010 85);
--surface:        oklch(0.995 0.003 85);
--surface-raised: oklch(0.998 0.002 85);

--ink:    oklch(0.14 0.015 75);   /* bajado de 0.18 → Readwise contrast */
--ink-2:  oklch(0.34 0.015 75);
--ink-3:  oklch(0.54 0.012 75);
--ink-4:  oklch(0.72 0.010 75);

--line:        oklch(0.88 0.010 75);
--line-soft:   oklch(0.92 0.008 75);
--line-strong: oklch(0.72 0.010 75);

--accent:       oklch(0.52 0.14 38);   /* terracota — CTAs + dropcaps + tapas */
--accent-ink:   oklch(0.42 0.14 38);
--accent-fog:   oklch(0.97 0.018 38);
--accent-soft:  oklch(0.94 0.035 38);

--accent-cool:      oklch(0.52 0.13 165); /* esmeralda — Admin live/success/active */
--accent-cool-ink:  oklch(0.42 0.13 165);
--accent-cool-fog:  oklch(0.97 0.020 165);
--accent-cool-soft: oklch(0.93 0.040 165);

--mark:    oklch(0.92 0.09 95);
--mark-bg: color-mix(in oklch, oklch(0.92 0.10 95) 60%, transparent);

--danger:  oklch(0.50 0.16 25);
--success: oklch(0.48 0.10 150);
```

### Palette — dark (warm, no puro negro)

```css
--bg:             oklch(0.145 0.008 70);
--bg-sunk:        oklch(0.115 0.008 70);
--surface:        oklch(0.185 0.010 70);
--surface-raised: oklch(0.215 0.012 70);

--ink:    oklch(0.97 0.008 85);   /* warm-white */
--ink-2:  oklch(0.84 0.008 85);
--ink-3:  oklch(0.62 0.010 85);
--ink-4:  oklch(0.46 0.012 85);

--line:        oklch(0.30 0.012 70);
--line-soft:   oklch(0.24 0.010 70);
--line-strong: oklch(0.46 0.014 70);

/* Acentos con L + 0.20 para leer bien sobre fondo oscuro. */
--accent:          oklch(0.72 0.16 38);
--accent-ink:      oklch(0.82 0.14 38);
--accent-fog:      oklch(0.28 0.06 38);
--accent-soft:     oklch(0.36 0.10 38);

--accent-cool:      oklch(0.70 0.15 165);
--accent-cool-ink:  oklch(0.82 0.14 165);
--accent-cool-fog:  oklch(0.26 0.05 165);
--accent-cool-soft: oklch(0.34 0.09 165);

--mark:    oklch(0.75 0.15 95);
--mark-bg: color-mix(in oklch, oklch(0.60 0.13 95) 38%, transparent);
```

### Typography

| Rol | Font | Self-host |
|---|---|---|
| Display | **Fraunces** (variable, italic dramático) | `@fontsource-variable/fraunces` |
| Body reading | **Source Serif 4** (variable) | `@fontsource-variable/source-serif-4` |
| UI sans | **Geist** (variable) | `@fontsource-variable/geist` |
| Metadata | **Geist Mono** (variable) | `@fontsource-variable/geist-mono` |

### Radii

```css
--radius-sm: 6px;
--radius-md: 10px;
--radius-lg: 14px;
--radius-xl: 20px;
/* Pills (buttons/chips/toggle) siempre rounded-full. */
```

### Shadows (layered, oklch)

```css
/* light */
--shadow-sm: 0 1px 2px oklch(0.2 0.02 75 / 0.04);
--shadow-md: 0 4px 12px oklch(0.2 0.02 75 / 0.06),
             0 1px 2px oklch(0.2 0.02 75 / 0.04);
--shadow-lg: 0 20px 40px oklch(0.2 0.02 75 / 0.10),
             0 8px 16px oklch(0.2 0.02 75 / 0.06);
/* dark escala opacities a 0.35 / 0.45 / 0.55 */

--shadow-focus-cool: 0 0 0 4px color-mix(in oklch, var(--accent-cool) 22%, transparent);
--shadow-focus-warm: 0 0 0 4px color-mix(in oklch, var(--accent) 22%, transparent);
```

### Motion

```css
--ease-out:    cubic-bezier(0.16, 1, 0.3, 1);  /* Linear curve */
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
--dur-fast: 120ms;
--dur-base: 200ms;
--dur-slow: 380ms;
```

Library: `motion` v12 (sucesor de framer-motion, ~30 KB gz).

---

## Primitivos

### Button
- `rounded-full`, altura 38px (md), 46px (lg), 30px (sm).
- Variantes: `primary` (bg ink), `accent` (bg terracota), `cool` (bg esmeralda, para Admin auth/live), `ghost` (border-strong, bg transparent).
- Shadow-sm base, shadow-md on hover + `translateY(-1px)`, `scale(0.98)` on active.

### Field (Input / Select / Textarea)
- **Wrapper `surface-raised`** (ligeramente más claro que el Card que contiene) con `border + shadow-sm + inset-shadow`. Da sensación de input "flotado".
- **Focus**: border `accent-cool`, bg sube a `surface` puro, `shadow-focus-cool` ring 4px.
- **Label-row**: label (Geist 12.5 weight 500) a la izquierda + hint (Geist Mono 10.5, puede ser `--ok` en `accent-cool-ink`) a la derecha.
- **SelectTrigger** custom: `value` arriba (font-weight 500, ellipsis) + `caption` debajo (mono 10.5, describe la opción) + chevron en chip redondeado (cambia a `accent-cool-fog` en focus).
- Textarea: Source Serif 16px leading 1.65 (no sans — es área de escritura).
- Search: ícono leading (SVG lucide) en grid 38px.

### SegmentedToggle
- Pill container con `rounded-full` + sliding pill animado con `--ease-spring`, width + transform.
- Variants: `role="tablist"` (cambia vistas) / `group` (toggle lógico).

### Card / Sheet / Popover / Dropdown
- Cards: `surface + border + shadow-sm`. Hover en cards interactivos: `shadow-md + translateY(-2px)`.
- Sheets: `surface + border-line + shadow-lg`, entrance con spring (fade + slide-in-right).
- Popovers/Dropdowns: `rounded-[8px] + surface + line + shadow-md`.

### Tabs
- Indicator underline con `motion.layoutId` shared — al cambiar tab la línea se desplaza con spring.

---

## Features wow

### 🥇 Biblioteca de Mis Generaciones — vista "estantería"

La lista tabular de `/mis-generaciones` se reemplaza (cuando hay ≥ 4 cuentos) por una **estantería** donde cada generación es un **lomo de libro**:

- **Color** derivado determinísticamente de `genre + mode` vía `spineTheme(genre, mode)`. Paleta de 8 combinaciones: fantasía=plum/gold, policial=navy/carmín, realismo=tierra/crema, sci-fi=slate/cyan, romántico=rosa/oro, histórico=sepia/oro, terror=charcoal/rojo, default=terracota/paper.
- **Altura** variable 180-280px según word_count.
- **Título** vertical en Fraunces italic (`rotate: -90deg`), ellipsis si excede.
- **Autor / número de serie** mono al pie del lomo.
- **Hover**: tilt 3D 8deg + shadow-lg.
- **Click**: scale-up + fly-away → route a `/mis-generaciones/:id` en book mode.
- **Favoritos**: salen 8px del estante con cinta marcador.
- **Estante físico**: baseline `border-bottom: 8px solid ink` + shadow debajo.
- **Bottom-shelf stats**: "N cuentos · M palabras · L modos" en mono.

Componentes nuevos:
- `components/library/BookSpine.tsx`
- `components/library/Shelf.tsx`
- `lib/spineTheme.ts`

### 🥈 Typewriter streaming durante la generación

Reemplaza el progress bar abstracto por el cuento **apareciendo letra por letra** en vivo:

- Render char-by-char con buffer de 30ms (o simulado a 18 ms/char si no hay streaming backend).
- **Pluma SVG** flotando en el margen izquierdo, tilt 8deg, sube/baja 3px por línea escrita.
- **Cursor parpadeante** al final del texto.
- Font: Source Serif 4 tamaño lectura.
- **Al terminar**: splash de tinta SVG + la tapa del libro se arma en esquina superior derecha (scale-up spring 400ms) + switch automático a book mode.
- **Sound design opt-in**: toggle en header, muteable, respeta `prefers-reduced-motion`.

Backend: fase 1 simula con el resultado ya recibido. Fase 3+ opcional: endpoint `/api/story/jobs/{id}/stream` SSE.

Componentes nuevos:
- `components/generation/TypewriterStream.tsx`
- `components/generation/QuillWriter.tsx`

### 🥉 Marginalia — notas al margen manuscrito

En `/evaluacion` y el detalle de `/mis-generaciones`, las notas asociadas a subrayados renderean **al margen derecho** (en vez de tooltip) con **línea curva SVG** conectándolas al pasaje:

- Grid `1fr 280px` para texto principal + margen derecho.
- Notas en Source Serif italic 13px, color `--accent-ink`.
- Path SVG bezier curvo (stroke-dasharray animado al aparecer).
- Collision resolver si dos notas quedan muy cerca verticalmente.
- Scroll sincronizado: las notas siguen al pasaje al scrollear.
- Mobile: degrada a tooltip on-hover.

Componentes nuevos:
- `components/mygen/Marginalia.tsx`
- `lib/useMarginaliaLayout.ts`

### 📖 Book mode (ya aprobado, va en Fase 4)

`react-pageflip` para renderear el cuento como libro 3D:

- Tapa hardcover con background terracota + AppMark (pluma + dot en paper color para no pelearse con el fondo) + stamp "Scriptorium · de · cuentos" + serial `№ 042 · MMXXVI` + flourish SVG + título Fraunces + autor en Source Serif italic + meta mono al pie. Layout en 3 bandas con rules hairline.
- Páginas con drop-cap en la primera, Source Serif 17px leading 1.72, text-indent 1.5em convención tipográfica, highlights amarillos, folio en números romanos.
- **Última página · colofón**: rúbrica humana completa (5 criterios con score) + LLM juez (3 criterios) + promedios Lector / Juez + sello circular con fecha rotado -6deg + firma del lector en Fraunces italic. La idea: que la evaluación quede *dentro* del libro como cierre, no afuera como metadata.
- Controls + **Toolbar superior** (pill): página actual, `Exportar PDF` (sigue pegándole a `/api/my/generations/:id/export.pdf`), flechas, y un **toggle `Lectura` / `Evaluar`** que oculta/restaura el panel lateral. El panel colapsa animado; el libro se centra.
- **Panel lateral sticky** (visible en modo Evaluar): rúbrica con dots de progreso por criterio, notas generales en textarea, lista de subrayados con la cita, y acciones *Deshacer* / *Guardar evaluación* (cool). El panel funciona simultáneamente con la lectura — pasar página no lo resetea.
- **Regenerar fragmento** · flujo en dos estados sobre un mismo popover contextual anclado al párrafo (no modal, no sheet):
  - **Estado A · preguntando** → header con rango (`línea 7 · 12 palabras`), preview del fragmento con border-left accent, chips de tono multi-select (`Más evocador`, `Más breve`, `Más sensorial`, `Menos poético`, `Cambiar acción`), instrucción libre en textarea, hotkey hint `⌘↵ regenerar · esc cerrar`, acciones `Cancelar` / `Regenerar`.
  - **Estado B · propuesta recibida (diff view)** → el mismo popover muta sin cerrar: header cambia a "Propuesta recibida" + paginador `⟨ 1·3 ⟩` si pediste varias; meta row con `gpt-5-mini · temp 0.8 · 2.4 s · 12→18 palabras`; bloque **Antes** (serif, muted, line-through sutil, border-left ink) sobre un bloque **Después** (serif full weight, border-left terracota, halo accent-8%, typewriter reveal al aparecer), separados por una flecha ↓ en accent; feedback 👍/👎 para aprendizaje; acciones `Descartar` (vuelve a estado A) / `Otra versión` (regen sin cerrar) / **`Reemplazar`** (cool, primary) que hace cross-fade 200ms del pasaje en la página y cierra el popover.
- **Edición in-book** · segmented toggle `Leer · Editar` en la toolbar. En modo *Editar* el cuerpo del leaf es `contenteditable`, muestra un outline dashed accent-40%, cada párrafo tiene un **rail** en el margen izquierdo (handle de drag + botón regenerar) que aparece en hover o cuando el párrafo está activo, el caret parpadea en accent, y un chip *"Edición · cambios guardados · 0.3 s"* en la toolbar confirma autosave. El modo *Leer* restaura la experiencia inmersiva (sin rails, sin outline, sin caret).
- Splitter algorítmico para cortar el texto en páginas dinámicamente.
- Keyboard ← →.

---

## Páginas · criterios de aplicación

| Pantalla | Lane | Componentes clave |
|---|---|---|
| `/` Home | Editorial first impression | Fraunces hero 72px, FlowCards, PreviewCard con stamp motion |
| `/login` `/registro` | Editorial + split | AuthShell con specimen animado |
| `/requerimiento` | Formulario denso | Field rework, FormAside, strat-grid, footer oscuro primary action |
| `/evaluadores` | Formulario simple | idem Requerimiento, menos steps |
| `/evaluacion` | **Lectura** | Source Serif 18px, Marginalia, Typewriter durante generación |
| `/mis-generaciones` (lista) | **Biblioteca** | Estantería con lomos + SegmentedToggle Lista/Estantería |
| `/mis-generaciones/:id` | **Lectura** | SegmentedToggle Edit/Vista/Libro, Marginalia, StoryBook |
| `/documentacion` | Editorial calmo | Source Serif, max-w 72ch |
| `/admin` | **Operación** | Linear-like, accent-cool para live, sparklines, tabs |

---

## Fases de implementación

1. ✅ **Fase 0** — preview estático light/dark con 7 secciones.
2. 🔄 **Fase 0.5** — mocks de las 3 features wow (biblioteca + typewriter + marginalia) en el preview.
3. **Fase 1** — tokens + fuentes + dark mode + ThemeToggle al código real.
4. **Fase 2** — primitivos re-skin (Button, Field, Sheet, Tabs, SegmentedToggle).
5. **Fase 3** — Admin (Linear lane).
6. **Fase 4** — lectura/escritura (Readwise lane): Marginalia, StoryBook, Typewriter.
7. **Fase 5** — Biblioteca (estantería).
8. **Fase 6** — Home + Auth.
9. **Fase 7** — QA + screenshots v5.


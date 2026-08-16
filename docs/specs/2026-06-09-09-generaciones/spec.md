# Spec · Rediseño v2 — Mis Generaciones (fase 9)

**Rama:** `feat/rediseno-v2/09-generaciones`
**Handoff:** `audit/design_handoff_tesis/pantallas/09-generaciones.md` · `prototipos/09-Generaciones.html`
**Rutas:** `/mis-generaciones` (lista/estantería) · `/mis-generaciones/:id` (detalle)
**Fecha SPECIFY:** 2026-06-09

---

## 1. Contexto y problema

Mis Generaciones es la biblioteca de cuentos generados, con tres vistas: **lista**,
**estantería** (la "firma" del producto) y **detalle** (lectura + evaluación de la corrida).

A diferencia de las pantallas anteriores del rediseño, esta **ya tiene una implementación
previa** (refactor MisGen PRs #69–#71 + componentes `library/*`), pero esa implementación
es **anterior al handoff v2 y diverge de él** en puntos concretos —algunos de los cuales
contradicen pedidos **explícitos** del usuario registrados en el handoff. El detalle, además,
sigue siendo el diseño viejo (la barra de score flota sobre el texto, etc.) y es un monolito
de ~1699 LOC (`Detail.tsx`, CO-18 item 13).

Esta fase **también cierra [CO-40]**: en Evaluación (fase 4) se dejó a propósito el stack de
`note-card`/subrayados sin restilar porque lo comparte `Detail.tsx`; el momento de reconciliarlo
es ahora.

### Divergencias verificadas en el código actual

**Vista Estantería** (`components/library/{Shelf,BookSpine}.tsx`):
- ❌ **Altura variable** de los lomos (`spineHeight(item.preview)` en `BookSpine`), cuando el
  handoff dice textual: *"todos de la MISMA altura (alineados, prolijos — el usuario pidió
  explícitamente que NO varíen de altura)"*.
- ❌ **Color por `id`/`mode`** (`spineTheme(item.id, item.mode_id)`), cuando el handoff pide
  **color ∝ score** (de apagado a saturado/cálido); sin evaluar = tono neutro.
- ❌ **Hover = tilt 3D** fuerte (perspective + rotateX/rotateY + translate3d + scale), cuando el
  handoff pide *"el libro se asoma (translateY hacia arriba) y muestra su nota/score flotando"*.
  Hoy el lomo **no muestra el score** en ningún lado.
- ❌ **Estante = baseline de `--ink`** (barra oscura), cuando el handoff pide
  *"estante de madera real: una repisa con textura/tono madera y sombra bajo los libros"*.
- ❌ **Sin leyenda** de color↔score; el prototipo la incluye (alto/medio/sin evaluar).
- ⚠️ La estantería actual es un **carousel horizontal** (embla, drag + flechas); el handoff dice
  *"Responsive: estantería: wrap de lomos"* → sugiere **wrap**, no scroll horizontal (decisión, §5).

**Vista Lista** (`components/misGeneraciones/MyGenerationListItem.tsx`):
- Cards con stripe + título derivado (✓ `titleFromStory`) + tags de meta + favorito.
- ❌ **No muestra score**; el handoff pide score en **mono tabular** + favorito como **ícono
  secundario** que no compita con el score.
- ❌ Favorito hoy en rojo `--color-danger` (compite visualmente); handoff lo quiere secundario.
- ⚠️ **Doble toggle** en el header (Lista/Estantería **y** Cómoda/Compacta); el handoff pide
  *"un solo control de vista… evitar dos toggles de densidad juntos"*.

**Vista Detalle** (`pages/MisGeneraciones/Detail.tsx`):
- ❌ **Score en barra fija flotante** (`fixed bottom-0 left-0 z-[100]`, línea 1643) sobre el
  texto; el handoff lo mueve **al panel lateral** (no flota).
- ❌ Rúbrica con **`DotsRating`**; el prototipo usa los **meters del sistema** (segmentos con
  pico accent, = componente `Meter`).
- ❌ **Subrayados = `note-card` post-it stack** (swatches de color + regenerar + pin); el
  prototipo "después" los muestra como **lista plana** (barra accent + cita italic + nota mono).
  → decisión **[CO-40]** (§5).
- Ya presentes (no se rompen): tabs Edición/Vista/Libro, drop-cap en el artículo, campo de
  título editable, export menu, historial.

---

> **⚠️ Alcance ajustado por el usuario (2026-06-09).** La vista **lista + estantería** de
> `/mis-generaciones` **le gusta como está** y se **conserva tal cual** (carousel, lomos de altura
> variable, color por id/mode, hover 3D, cards de la lista, doble toggle — **nada se borra**). El
> único retoque ahí es **agregar la "maderita"** (tablón de madera bajo el estante). El rediseño v2
> se aplica **sólo a la vista detalle** (`/mis-generaciones/:id`). En consecuencia, las divergencias
> de la estantería/lista listadas en §1 quedan como **decisión cerrada de conservar**, no como
> trabajo, y el cambio de backend del §5.0 se **descarta** (no se muestra score en lista ni se
> colorea por score).

## 2. Objetivo

Llevar la **vista detalle** (`/mis-generaciones/:id`) al diseño v2 del prototipo
`09-Generaciones.html` (score al panel, Meter, markdown limpio, subrayados con vida, controles
agrupados), cerrando CO-40 — **sin** refactorizar la arquitectura interna de `Detail.tsx`
(preservar comportamiento; sólo restyle + reubicaciones). En la vista lista/estantería, **único**
cambio: el tablón de madera bajo el estante.

## 3. Alcance (qué entra)

### Bloque B — Estantería: tablón de madera + hover
- **Tablón de madera ("maderita"):** convertir la baseline actual (gradiente `--ink`) en un **tablón
  de madera** con tono/textura y **sombra** bajo los libros, como el `.shelf-board` del prototipo
  (`oklch(0.42 0.04 50)` → `oklch(0.32 0.035 50)` + highlight superior + sombra inferior), con su
  override para dark.
- **Hover mejorado (pedido del usuario):** reemplazar el tilt 3D actual (perspective + rotateX/rotateY
  + translate3d + scale) por el **"asomarse"** del handoff — el lomo sube (`translateY` hacia arriba)
  con una sombra más marcada, más limpio y prolijo. Aparece un **tooltip flotante** sobre el lomo con
  el **título** + meta (fecha/modo). `prefers-reduced-motion`: sin desplazamiento, el tooltip se
  muestra en **foco**.
  - *Nota de datos:* el handoff muestra el **score** en el tooltip, pero el score no está en el
    payload de la lista (backend descartado, §5.0). Default: tooltip con **título + meta**. Si se
    quiere el score, se reactiva el backend chico (ajustable antes del plan).
- **Nada más** se toca de `Shelf`/`BookSpine`/lista: carousel, **altura variable** de los lomos,
  color por id/mode, cards, toggles y leyenda se **conservan**.

### Bloque C — Vista Detalle (`/mis-generaciones/:id`)
- **Score al panel lateral** (scorecard arriba del panel, sticky), **no** barra flotante sobre el texto.
- Rúbrica con el **`Meter`** del sistema (pico accent) en lugar de `DotsRating`.
- **Markdown limpio** en lectura (sin `**Título:**`/`#` crudos; ya hay derivación de título — verificar
  que no se filtre markdown en el cuerpo).
- **Notas + subrayados con vida** según prototipo: notas generales arriba, subrayados como **lista
  plana** (CO-40 resuelto, ver §5) con barra accent + cita italic + nota mono + hint de selección.
- **Controles agrupados**: tabs de vista | acciones (favorito, info, historial, exportar, guardar).
- Meta-strip de la corrida (modo · modelo · arco · tokens) sobre el artículo.

## 4. Fuera de alcance (no-goals)

- **La vista lista + estantería se conserva tal cual** (carousel, altura variable de lomos, color
  por id/mode, hover 3D, cards, doble toggle, leyenda ausente). **No se rediseña**; único toque = el
  tablón de madera (Bloque B). Decisión explícita del usuario.
- **Refactor estructural de `Detail.tsx`** (el monolito 1699 LOC / 64 hooks → CO-18 item 13 sigue
  abierto). Acá sólo restyle + reubicación del score + lista de subrayados; la máquina de estados de
  refine/marks/save **no se toca**.
- **Cambios de backend / contrato de datos** (el agregado de `score` a `MyGenerationItem` queda
  descartado al conservarse la lista/estantería).
- El **evaluador público** (02, diferido) y el resto de pantallas pendientes.
- Carry-overs no relacionados (CO-36/37/39/38.1) salvo que se crucen incidentalmente.

## 5. Decisiones (cerradas por el usuario, 2026-06-09)

0. **Backend / score en lista → DESCARTADO.** Al conservarse la lista/estantería como están, no se
   muestra score en la lista ni se colorea por score → **no** se toca `MyGenerationItem` ni el backend.
1. **[CO-40] Subrayados → lista plana.** En el **detalle** se adopta la **lista plana** del prototipo
   (barra accent + cita italic + nota mono), preservando las acciones esenciales por ítem
   (regenerar fragmento, quitar). Los swatches de color pasan a control secundario o se retiran si no
   aportan al flujo de archivo. ✅
2. **Estantería → se conserva el carousel.** No se migra a wrap; el carousel "está buenísimo".
   Agregados: el **tablón de madera** y el **hover mejorado** (asomarse + tooltip), pedidos del
   usuario. El resto (alturas, colores, cards, toggles) intacto. ✅
3. **Lista → se conserva tal cual** (cards, sin score, favorito como está). ✅
4. **Densidad → se conserva el toggle** Cómoda/Compacta como está. ✅

## 6. Criterios de aceptación

**Estantería**
- [ ] El estante tiene un **tablón de madera** (tono/textura + sombra) bajo los libros, con override
  para dark.
- [ ] El **hover** es el "asomarse" (translateY + sombra), más limpio que el tilt 3D, con **tooltip**
  flotante (título + meta); con `prefers-reduced-motion` no hay desplazamiento y el tooltip se ve en
  foco.
- [ ] El resto de la estantería/lista **queda idéntico** (carousel, alturas, colores, cards, toggles).

**Detalle**
- [ ] El score vive en el **panel lateral** (scorecard sticky), **no** flota sobre el texto.
- [ ] La rúbrica usa el **`Meter`** del sistema (pico accent).
- [ ] El cuerpo del cuento se lee **sin markdown crudo** (`**`, `#`, `Título:`).
- [ ] Los **subrayados** siguen la resolución de CO-40 (§5.1) y conservan crear/editar/guardar marca.
- [ ] Los controles de la cabecera están **agrupados** (tabs | acciones).
- [ ] El flujo de evaluación (puntuar + guardar), marcas, refine e historial **sigue funcionando**
  igual que antes (sin regresión funcional).

**Transversal**
- [ ] `tsc -b --force` limpio · `pnpm build` OK · `vitest run --project=storybook` sin romper stories.
- [ ] Todo texto user-facing con `t()` (es+en).
- [ ] Smoke en docker (light + dark) de las 3 vistas con datos reales.
- [ ] CO-40 marcado cerrado en `docs/process/carry-over.md`.

## 7. Plan de bloques (preliminar, se detalla en plan.md)

- **B** — Estantería: tablón de madera + hover "asomarse" con tooltip (aislado a
  `Shelf`/`BookSpine`/`index.css`).
- **C** — Vista Detalle: score→panel + `Meter` + markdown limpio + subrayados lista plana (CO-40) +
  controles agrupados + meta-strip. Es el grueso del PR.

Cada bloque va en su commit; cada uno verifica build + smoke (light + dark).

## 8. Riesgos

- `Detail.tsx` es un monolito con estado acoplado (refine/marks/save/historial). Restilar y mover el
  score sin tocar la lógica exige cuidado: verificar que mover el scorebar fijo (`fixed bottom-0`,
  línea ~1643) al panel no rompa el layout sticky ni el `pb-[…]` que hoy reserva espacio para la
  barra fija (líneas ~1003).
- **CO-40**: cambiar la presentación de subrayados afecta a `Detail.tsx` y comparte CSS con Evaluación
  (fase 4, ya mergeada): las ~72 líneas `note-*` de `index.css`. Si esas clases se restilan en vez de
  agregar variantes nuevas, hay que **verificar que `/evaluacion` no se rompa** (smoke de ambas). La
  ruta segura: dejar las clases `note-*` actuales intactas y construir la lista plana del detalle con
  su propio markup/clases, retirando el post-it stack sólo del detalle.

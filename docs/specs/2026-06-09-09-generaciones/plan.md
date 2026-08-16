# Plan · Rediseño v2 — Mis Generaciones (fase 9)

Implementación del [spec](./spec.md). Dos bloques con commit propio. Verificación
(`tsc -b --force` + `pnpm build` + `vitest --project=storybook` + smoke docker light/dark)
al cierre de cada uno.

> **Estado de partida (verificado en código).** La vista lista/estantería ya existe y se
> **conserva**. En el detalle, el **título ya está derivado** y el cuerpo ya viene sin la línea
> `Título:`/`#` (vía `previewPlainFromDraft`), así que los problemas "slug crudo" y "markdown crudo"
> del prototipo **ya están resueltos**. El trabajo real del detalle es: **mover el score** del bar
> fijo al panel, **Meter** en vez de `DotsRating`, y **subrayados lista plana** (CO-40).

---

## Bloque B — Estantería: tablón de madera + hover

**Archivos:** `components/library/Shelf.tsx`, `components/library/BookSpine.tsx`
(+ `index.css` sólo si hace falta una clase nueva). **No** se toca la lógica del carousel ni
`spineTheme`/`spineHeight`.

### B1 · Tablón de madera
- En `Shelf.tsx`, reemplazar la baseline actual (gradiente `--ink`, líneas 54-61) por un **tablón
  de madera**: gradiente `oklch(0.42 0.04 50)` → `oklch(0.32 0.035 50)`, **highlight** superior
  (`::after` o borde claro `oklch(0.55 0.05 55 / .5)`) y **sombra** inferior pronunciada bajo los
  libros (`box-shadow: 0 8px 18px -8px …`), como el `.shelf-board` del prototipo.
- **Dark:** override del tono madera para que no quede chillón sobre fondo oscuro (madera apenas
  más profunda / desaturada). Resolver con tokens que swapeen en `[data-theme="dark"]` o con
  `oklch` fijos elegidos para ambos temas (el estante es decorativo, fixed-palette aceptable).
- Mantener el ancho/márgenes actuales (`mx-12`) para que alinee con el riel del carousel.

### B2 · Hover "asomarse" + tooltip
- En `BookSpine.tsx`, **reemplazar** el bloque de transform 3D (perspective + rotateX/rotateY +
  translate3d + scale, líneas ~92-97) por el **"asomarse"**: `group-hover:-translate-y-3`
  (≈ translateY(-14px)) + **sombra más marcada** + brillo leve, con el mismo spring easing
  (`cubic-bezier(0.22,1,0.36,1)`). Sacar la perspectiva/rotaciones.
- **Tooltip flotante** (estilo `.book__score` del prototipo): elemento absoluto sobre el lomo
  (`top` negativo, `left-1/2 -translate-x-1/2`), oculto por defecto (`opacity-0 scale-90`) y visible
  en `group-hover`/`group-focus-visible` (`opacity-100 scale-100`), con `pill` oscuro
  (`bg-ink text-paper`). Contenido: **título + meta** (fecha o modo) — el score no está disponible
  (§5.0 del spec). `pointer-events-none`.
- **`prefers-reduced-motion`:** mantener `motion-reduce:[transform:none]!` (ya está) y que el tooltip
  igual aparezca en `group-focus-visible` (foco por teclado) → sin desplazamiento, info accesible.
- Preservar: View Transition al click (`book-jump`), `is_favorite` ♥, título vertical Fraunces,
  serial, focus ring, `memo`.

**Verificación B:** smoke de `/mis-generaciones` (vista estantería) light/dark — el estante se ve de
madera con sombra, el hover sube el lomo limpio y muestra el tooltip; con reduced-motion el foco
muestra el tooltip sin mover el lomo. El resto de la vista, idéntico.

---

## Bloque C — Vista Detalle (`/mis-generaciones/:id`)

**Archivo:** `pages/MisGeneraciones/Detail.tsx` (render JSX; **sin** tocar la máquina de estados de
refine/marks/save/historial). Imports nuevos: `Meter` de `@/components/ui/meter`.

### C1 · Score: del bar fijo → al panel lateral (scorecard)
- **Quitar** el `<div className="fixed right-0 bottom-0 left-0 …">` (líneas 1642-1683) que flota el
  rubric sobre el texto.
- **Quitar** la reserva `pb-[calc(env(safe-area-inset-bottom)+260px)] lg:pb-40` del outer div
  (líneas 998-1004) — ya no hay barra que tapar (en book mode quedaba `pb-0`, se simplifica).
- **Insertar** un **scorecard** arriba del `<aside>` de anotaciones (antes de las notas, ~línea
  1507), como el `a-scorecard` del prototipo:
  - encabezado: `Score final · 5 criterios` (mono uppercase) + el promedio grande
    (`evalAvg.toFixed(1)` en `font-display`/accent-ink + `/10` chico);
  - filas por criterio: label + **`Meter`** + valor numérico (ver C2);
  - botón **Guardar evaluación** (reusa `handleSaveHumanEvaluation` + `evalSaveState`) **arriba**,
    dentro del scorecard (junto al promedio/criterios), **no** sticky abajo. _(Pedido del usuario.)_
- **Comportamiento a preservar:** el guardado de evaluación, el `evalAvg`, los estados. El score
  ahora vive dentro del grid `edit|preview|book` (el aside). **Verificar** el caso `history`: hoy el
  bar fijo se mostraba en todas las vistas; al moverlo al aside deja de verse en `history`
  (aceptable: history es navegación de revisiones; el prototipo ubica el score en la lectura).
  Si se requiere, mantener el scorecard también accesible — decidir en smoke.

### C2 · Rúbrica con `Meter`
- Reemplazar `DotsRating` (líneas 1654-1659) por **`Meter`** interactivo:
  `<Meter interactive value={scores[c]} max={10} onValueChange={(v)=>setScores(...)} label={t(...)} />`
  + el **valor numérico** al lado (mono). El `Meter` ya trae el pico accent y a11y de slider
  (`role="slider"`, flechas) — encaja con el prototipo `.a-crit .cg`.
- `DotsRating` sigue existiendo (lo usan otros lugares); sólo se deja de usar **acá**.

### C3 · Subrayados: note-stack → lista plana (CO-40)
- Reemplazar el bloque `note-stack`/`note-card` (líneas 1564-1636) por una **lista plana** con markup
  y clases **propias** (Tailwind, **sin** tocar las clases `note-*` de `index.css` que comparte
  `/evaluacion`). Cada ítem:
  - **barra accent** a la izquierda (`w-[3px] bg-accent rounded`), grid `[auto_1fr]`;
  - **cita** del pasaje en italic serif (`<q>{draftText.slice(m.start,m.end)}</q>`);
  - **textarea** de nota editable (reusa `updateMarkNote`), sobria;
  - **acciones** discretas por ítem: **regenerar fragmento** (reusa el handler que abre el
    `selectionBubble` en modo refine), **quitar** (reusa `removeMark`) y **swatches de color**
    (ver abajo), como controles chicos/secundarios.
  - **hint** "Seleccioná un pasaje para anotar" al pie (como `.a-mark__hint`).
- **Swatches de color → se mantienen** (pedido del usuario), como un control **chico/secundario**
  dentro de cada ítem (reusa `NOTE_COLORS` + `updateMarkColor`). Se restilan con clases propias para
  encajar en la lista plana, **sin** reusar las reglas `note-card__swatch*` de `index.css`
  compartidas con `/evaluacion`.
- Quitar el toggle de pin (`marksPinned`/`note-stack--pinned`) que era del stack de post-its (ya no
  aplica a una lista plana); evaluar si conviene conservar el contador de marcas.
- **No** tocar `MarkBubble` ni el flujo de selección/confirmación de marcas.

### C4 · Controles agrupados + meta-strip
- **Agrupar** la cabecera en **tabs | acciones**: las tabs de vista (Edición/Vista/Libro/Historial)
  separadas visualmente del cluster de acciones (favorito, info, exportar, regenerar, guardar
  borrador), como `a-tools` del prototipo. Cambios sólo de layout/spacing; no se quitan acciones.
- **Meta-strip** sobre el artículo (como `.meta-strip` del prototipo): `modo · modelo · (arco) ·
  tokens` con la data disponible (`detail.mode_id`, `detail.model`, …). Es additive y chico; si la
  data de arco/tokens no está disponible, se omite ese campo. El popover ℹ de meta puede quedarse o
  replegarse según quede mejor en smoke.

### C5 · Markdown (verificación)
- **Verificar** en smoke que el cuerpo se lee sin `**`/`#`/`Título:` crudos (ya cubierto por
  `previewPlainFromDraft`). Si aparece markdown inline residual en algún cuento real, evaluar una
  limpieza ligera; **no** se agrega un renderer de markdown completo (fuera de alcance).

**Verificación C:** smoke de `/mis-generaciones/:id` light/dark — score en el panel (no flota),
rúbrica con Meter puntuable y guardable, subrayados como lista plana con crear/editar/regenerar/
quitar funcionando, controles agrupados, lectura limpia. Probar el flujo completo: seleccionar
pasaje → marcar → nota → guardar evaluación, en al menos un cuento real con marcas.

---

## Orden de commits

1. **B** — `feat(design): estante de madera + hover del estante (fase 9)`
2. **C** — `feat(design): rediseño del detalle de Mis Generaciones (fase 9)`
   (o subdividido C1+C2 / C3 / C4 si el diff queda muy grande para review).
3. Cierre: marcar **CO-40 cerrado** en `docs/process/carry-over.md` + i18n nuevas (es+en).

## Riesgos y mitigaciones

- **Mover el score al aside** es el cambio más delicado: el aside vive dentro del grid de lectura y
  scrollea distinto en book mode (`h-[calc(100vh-288px)]`). Mitigación: insertar el scorecard como
  primer hijo del aside, sticky donde corresponda, y revisar el scroll en las 3 sub-vistas
  (edit/preview/book) + el caso history. Quitar el `pb-40` recién cuando el bar fijo ya no exista.
- **CO-40 / `/evaluacion`:** construir la lista plana con clases propias y **no** editar las reglas
  `note-*` de `index.css`. Smoke obligatorio de `/evaluacion` (light/dark) para confirmar que su
  stack de notas sigue intacto.
- **i18n:** las labels nuevas (scorecard "Score final · N criterios", hint de subrayados, meta-strip,
  tooltip del estante) van con `t()` en es+en; reusar claves existentes donde las haya
  (`eval.scoreFinal`, `eval.criteria.*`, `eval.saveEval`, `myGen.*`).
- **Stories/tests:** si algún test de `Detail`/marks asume el `note-stack`/`DotsRating`, ajustarlo al
  nuevo markup (count-assertions frágiles → query por rol/label).

## Fuera de alcance (recordatorio)

Refactor estructural de `Detail.tsx` (CO-18 item 13), backend/score en lista, resto de pantallas.

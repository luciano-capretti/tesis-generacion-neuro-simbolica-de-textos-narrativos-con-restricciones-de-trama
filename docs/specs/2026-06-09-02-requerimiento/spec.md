# Spec: Rediseño v2 · Fase 2 — Requerimiento (form + preview colapsable)

> Tercer PR del stack `feat/rediseno-v2`. Rama `feat/rediseno-v2/02-requerimiento`,
> sale del umbrella `design/audit-home-requerimiento` y mergea de vuelta ahí (no a
> `main`). Consume la **fundación** del #131 (tokens + primitives) y el Navbar
> restilado del #132.
> Handoff de referencia: `audit/design_handoff_tesis/pantallas/03-requerimiento.md`
> + `prototipos/03-Requerimiento.html`.

## Objetivo

Rediseñar la pantalla **Requerimiento** (`/requerimiento`) al sistema visual del
handoff. El cambio estructural central es **convertir el panel de "Vista del
pedido" (hoy una tercera columna inline que ocupa media pantalla mientras escribís)
en un patrón colapsable**: un **recibo compacto** sticky abajo-derecha + un
**drawer lateral** que se despliega recién al revisar/generar. Alrededor de eso se
pulen los personajes, el select de modo, los estados de sección y se migra el CSS
BEM de la pantalla a Tailwind/primitives tokenizados.

Al terminar, la pantalla:
- arma el pedido en un layout de dos columnas (aside de progreso + form por
  secciones) idéntico en claro y oscuro al `03-Requerimiento.html`;
- muestra el resumen del pedido como **recibo → drawer** (no como columna fija);
- conserva **toda** la funcionalidad actual (validación condicional por modo,
  flujo guiado/experimentos, presets de interleaving, restore-from-eval,
  generación con progreso + navegación diferida a Evaluación, manejo de errores
  401/API).

### Usuario / éxito

El usuario es quien entra a `/requerimiento` (manual o guiado) a configurar el
pedido de un cuento: modo, modelo(s), trama, personajes, forma, AOIs. Hoy el
preview gigante le compite la atención con el form. Éxito =

1. **Paridad visual** con `03-Requerimiento.html` (columna "Después") en claro y
   oscuro: header del pedido, aside con steps + completitud + leyenda, secciones
   `§NN`, personajes pulidos, AOIs, recibo y drawer.
2. **El preview ya no ocupa pantalla**: vive como recibo compacto; el detalle se
   abre en drawer lateral con foot "Volver a editar" / "Confirmar y generar".
3. **Cero regresión funcional**: todos los modos (0/1/2/3/4) renderizan sus
   secciones correctas, validan igual, y generan → navegan a Evaluación como hoy.

## El cambio central: preview colapsable

| Hoy | Después |
|-----|---------|
| Botón "Revisar pedido" → `previewVisible=true` → `PreviewPanel` se monta como **3ª columna inline** (`req-layout--preview`) + el footer cambia a modo "paso 2". | **Recibo compacto** siempre visible (sticky abajo-derecha): ícono documento + `REQ-NNN` + completitud % + "Ver pedido". Click → **drawer lateral** (`Sheet side="right"`, ~460px, overlay oscurecido) con el resumen del pedido. Foot del drawer: "Volver a editar" / "Confirmar y generar". |

- El **contenido** del resumen (pares clave/valor, trama citada, elenco con su
  stat-strip, AOIs activos, input de título del cuento) se preserva — se reubica
  del `PreviewPanel` inline al **cuerpo del drawer**.
- La **validación de dos pasos** se mantiene: "Ver pedido" sólo abre el drawer si
  el form valida (igual que hoy `handleReviewClick`); "Confirmar y generar" dispara
  el POST (igual que hoy `handleConfirmGenerate`).
- **Progreso de generación**: mientras genera, el drawer permanece abierto y su
  foot muestra el estado `GenerationProgress` (reemplaza el progreso que hoy vive
  en `req-foot`). Al completar, se mantiene la **navegación diferida** a Evaluación.
- El drawer se cierra con overlay-click, ✕ y "Volver a editar"; cancela cualquier
  navegación pendiente (igual que `handleCloseReview`).

## Alcance

### Entra (todo el screen)

1. **`pages/Requerimiento/index.tsx`** — header del pedido, layout de 2 columnas,
   recibo + drawer, footer reducido. Migrar `req-head`/`req-layout`/`req-foot`
   (en el JSX de esta pantalla) a Tailwind. Preservar toda la lógica de estado,
   queries, mutación y efectos.
2. **Parts** (`ConfigStep`, `PlotStep`, `CharactersStep`, `FormaStep`, `AoisStep`)
   — migrar `rsection`/`rfield`/`aoi-*` a Tailwind. Sección por fila: columna
   izquierda `§NN` Fraunces italic + nombre + hint mono; derecha los campos.
3. **Config**: mode con **nombre limpio** en el trigger + **descripción larga como
   helper afuera, ancho completo** (ya implementado vía `modeHelpText`; se conserva
   y restila). Se mantienen **todos** los campos funcionales actuales (modelo, juez,
   método de generación, temperatura, estrategia base) — el mock del handoff es
   ilustrativo, no recorta params reales.
4. **Trama**: textarea **autosize** (empieza ~3 líneas, crece con el contenido en
   vez de caja fija) + contador de caracteres mono con estado `--live`.
5. **Personajes** (`CharacterBlock`, componente compartido): pulir a la tarjeta del
   handoff — borde `--line` / `--accent` si protagonista, header con handle ⋮⋮,
   nombre editable con **subrayado punteado** (sólido en hover) + lápiz ✎ que
   aparece en hover, rol mono uppercase, toggle de género segmentado (pill), estrella
   ★; 5 columnas de atributos con barra de 5 segmentos (lleno `--ink`, pico
   `--accent`). Botón "Agregar otro personaje" con borde punteado → sólido +
   `--accent-fog` en hover.
6. **Forma**: género (input) + arco (select), restilado.
7. **AOIs**: grid de cards seleccionables (nombre + código mono, `aria-pressed`),
   restilado a `aoi`/`aoi button` del handoff.
8. **Aside de progreso** (`FormAside`, componente compartido): steps con dot
   unificado (anillo = actual, check = completa, vacío = pendiente), barra de
   completitud y **leyenda** (Completa / Actual / Pendiente). Migrar a Tailwind.
9. **Responsive < 1180px**: aside pasa arriba como **stepper horizontal sticky**,
   form a una columna, recibo abajo full-width.
10. **i18n**: todo texto nuevo user-facing con `t()` (key en es + en). Reusar keys
    existentes de `req.*`; agregar sólo las que falten (recibo, drawer, leyenda).
11. **Retirar de `index.css` SOLO el BEM exclusivo de esta pantalla**: el bloque
    `preview-*` / `req-preview*` / `stat-strip` (únicos consumidores: `PreviewPanel`,
    que se reemplaza por el drawer). Verificar exclusividad con grep antes de borrar.

### No entra (fuera de scope, documentado)

- **Pantalla gemela Evaluadores** (`pages/Evaluadores/index.tsx`): comparte el
  markup BEM estructural (`rsection`, `aoi-card`, `pc-list`, `req-head/layout/foot/
  main`). **No se migra acá** y por eso **esos bloques BEM NO se retiran** de
  `index.css` en este PR — su retiro queda para el PR del gemelo (carry-over). El
  handoff lo nombra "gemelo: implementar el form una vez y reusar".
- **`EvaluatorApp`** también consume `rsection` → mismo motivo.
- **"Extensión (chips)" de la sección Forma** (mencionada en el handoff): **no hay
  campo de extensión en el modelo de datos** (`StoryRequestForm` no lo tiene, el
  payload/back tampoco). Agregarlo es un cambio funcional/backend, no visual → se
  excluye de este PR de rediseño. (Pregunta abierta #1.)
- **Drag-and-drop real de personajes**: el handle ⋮⋮ es afordancia visual (como
  hoy, `aria-hidden`); no se implementa reordenamiento real.
- **Cambios de payload, schema, endpoints o lógica de generación.**

### Efecto cross-screen aceptado

`CharacterBlock` y `FormAside` son **componentes compartidos** que Evaluadores
(y, FormAside, GenerationProgress) también renderizan. Pulirlos acá **también
restila esas tarjetas/aside en Evaluadores**. Es deseable (son piezas de DS
genuinamente compartidas, el handoff las trata como "componente" reusable), pero
implica un micro-shift visual en una pantalla aún no formalmente rediseñada. Se
acepta explícitamente y se valida en smoke que Evaluadores no rompe. (Riesgo #1.)

## Supuestos

1. **Se consume la fundación (#131) y el Navbar (#132) sin volver a tocarlos.**
   Si un primitive queda corto, se levanta como pregunta antes de modificarlo.
2. **El drawer usa el primitive `Sheet` (`side="right"`)** ya presente en
   `components/ui/sheet.tsx` (Radix Dialog: overlay oscurecido + panel lateral +
   focus-trap + Esc), con className para fijar el ancho (~460px). No se introduce
   un primitive nuevo si Sheet alcanza.
3. **El recibo es un `<button>`** (primitive `Button` o `Sheet.Trigger`), accesible
   por teclado, con label claro ("Ver pedido — completitud NN%").
4. **`PreviewPanel` se reescribe como cuerpo del drawer** (no se borra su
   contenido; se reubica). El input de **título del cuento** sigue viviendo ahí.
5. **Toda la lógica de `index.tsx`** (RHF, queries TQ, mutación, efectos de
   hidratación/guided/restore, validación condicional, navegación diferida) **se
   preserva intacta**; sólo cambia la capa de presentación y el wrapper del
   review (panel inline → recibo + drawer).
6. **Migración tipográfica a escala TW** (memoria `feedback_tw_scale_classes`):
   los `font-size`/`px` arbitrarios del BEM (`10.5px`, `text-[13px]`, etc.) se
   mapean a la clase de escala más cercana (`text-xxs`/`text-xs`/`text-sm`...).

## Criterios de aceptación

1. `/requerimiento` (manual y guiado) renderiza con el layout del handoff en claro
   y oscuro; sin clases BEM `preview-*`/`stat-strip` en el DOM de la pantalla.
2. El resumen del pedido aparece como **recibo compacto sticky** abajo-derecha;
   click abre un **drawer lateral** con el resumen completo y foot
   "Volver a editar" / "Confirmar y generar".
3. La generación funciona end-to-end desde el drawer: valida, dispara POST, muestra
   progreso, navega a Evaluación (con el delay actual); errores (incl. 401) se
   manejan igual que hoy.
4. Los 5 modos renderizan sus secciones correctas (mode 0: config+plot; mode 1:
   +forma+aois; mode 2/3/4: todas) y la numeración `§NN` se mantiene coherente.
5. La trama es un textarea autosize con contador mono; los personajes muestran la
   tarjeta pulida (subrayado punteado, lápiz en hover, barras finas pico-accent);
   los AOIs son cards `aria-pressed`; el aside muestra steps unificados + leyenda.
6. Responsive < 1180px: aside arriba como stepper horizontal, form a una columna,
   recibo full-width abajo.
7. `index.css` pierde **solo** el bloque exclusivo de Requerimiento (`preview-*`/
   `req-preview*`/`stat-strip`); los bloques compartidos con Evaluadores quedan.
8. **Evaluadores no regresiona** (smoke): renderiza, sus `CharacterBlock`/`FormAside`
   se ven con el nuevo estilo sin romper layout.
9. `pnpm build` limpio (tsc -b + vite), suite de tests verde, stories nuevas (si se
   agregan: Receipt/Drawer del pedido) pasan a11y.
10. Todo texto user-facing nuevo está en es + en.

## Riesgos

1. **Spillover a Evaluadores** por `CharacterBlock`/`FormAside` compartidos →
   mitigado con smoke explícito de Evaluadores + aceptación documentada.
2. **Estado mixto BEM/Tailwind** en `index.css` durante la transición (Evaluadores
   sigue en BEM) → aceptado; el retiro total se cierra en el PR del gemelo.
3. **Drawer vs flujo de progreso**: hoy el progreso vive en el footer; moverlo al
   drawer no debe romper la navegación diferida ni el `uiLocked`. Probar el camino
   completo generar→Evaluación.
4. **Autosize textarea**: implementarlo sin romper el `register` de RHF ni el
   contador; preferir solución controlada/`field-sizing` simple sobre dependencia
   nueva.

## Preguntas abiertas

1. **"Extensión (chips)" en Forma**: se excluye por no existir el campo en el
   modelo. ¿Confirmás que queda fuera (o lo levantamos como feature backend
   aparte)?  → **propuesto: fuera de este PR.**
2. **Recibo: ¿`Sheet.Trigger` o botón propio?** Propongo `Sheet` controlado
   (`open`/`onOpenChange`) para conservar la validación previa al abrir.
3. **Ancho del drawer**: el handoff pide ~460px. ¿OK fijarlo con className sobre el
   `Sheet` (override del `sm:max-w-sm` default)?  → **propuesto: sí, ~460px.**

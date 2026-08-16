# Plan: Rediseño v2 · Fase 2 — Requerimiento (form + preview colapsable)

> Plan técnico para `./spec.md`. Consume la fundación del #131 (tokens + primitives)
> y el Navbar del #132. Referencia: `audit/design_handoff_tesis/pantallas/03-requerimiento.md`,
> `prototipos/03-Requerimiento.html`.

## Inventario verificado (grep) — qué se toca y qué BEM es retirable

| Área | Componente(s) | BEM actual | ¿Exclusivo de Requerimiento? | Acción |
|---|---|---|---|---|
| Header del pedido | `Requerimiento/index.tsx` | `req-head*` | **No** (Evaluadores lo usa) | Migrar el **JSX** a Tailwind; **NO** borrar el BEM |
| Layout 2 col + footer | `Requerimiento/index.tsx` | `req-layout`, `req-main`, `req-foot*` | **No** (Evaluadores) | Migrar JSX a Tailwind; **NO** borrar BEM |
| Secciones del form | `parts/*Step.tsx` | `rsection*`, `rfield*` | **No** (Evaluadores, EvaluatorApp) | Migrar JSX a Tailwind; **NO** borrar BEM |
| AOIs | `parts/AoisStep.tsx` | `aoi-grid`, `aoi-card*` | **No** (Evaluadores) | Migrar JSX a Tailwind; **NO** borrar BEM |
| Personajes | `components/CharacterBlock.tsx` (**compartido**) | `pc-card*`, `pc-attr*`, etc. | Componente compartido (Evaluadores lo renderiza) | **Pulir el componente** → restila ambas pantallas |
| Aside de progreso | `components/FormAside.tsx` (**compartido**) | `req-aside*`, `req-steps*`, `order-stamp*`, `aside-progress*` | Componente compartido (Evaluadores) | **Migrar el componente** → restila ambas |
| Preview inline | `parts/PreviewPanel.tsx` (**Requerimiento-only**) | `preview-*`, `req-preview*`, `stat-strip` | **Sí** | **Reescribir como cuerpo del drawer** → **retirar BEM** |
| Drawer lateral | `components/ui/sheet.tsx` (existe) | — | — | **Reusar** `Sheet side="right"` |

**Hallazgo clave de alcance:** las clases estructurales del form (`rsection`,
`aoi-card`, `req-head/layout/foot/main`, `pc-list`) **las comparte la pantalla
gemela `Evaluadores`** (y `EvaluatorApp` usa `rsection`). Por eso este PR **migra el
JSX de Requerimiento a Tailwind pero NO retira esos bloques BEM** de `index.css`:
seguirían sin consumidor en Requerimiento pero con consumidor en Evaluadores. El
retiro total se cierra en el PR del gemelo (carry-over). **Único BEM retirable acá:**
`preview-*`/`req-preview*`/`stat-strip` (solo `PreviewPanel`, que se reemplaza).

**Efecto compartido:** `CharacterBlock` y `FormAside` son **componentes**; pulirlos
restila Evaluadores también (aceptado en spec, riesgo #1). Sus props/API no cambian
→ los call-sites de ambas pantallas siguen compilando sin tocarse.

## Orden de implementación

El cambio estructural (recibo + drawer) es el corazón; el resto es migración de
estilo BEM→Tailwind componente por componente. Las stories/verificación van al final.

```
1. FormAside           (aside: steps unificados + completitud + leyenda → Tailwind)
2. CharacterBlock      (tarjeta pulida: subrayado punteado, lápiz hover, barras finas)
3. parts/*Step         (rsection/rfield/aoi → Tailwind; trama autosize)
4. PreviewPanel → OrderDrawerBody  (reescribir como cuerpo del Sheet)
5. index.tsx           (header + layout + RECIBO + DRAWER + footer reducido)
6. i18n                (keys nuevas: recibo, drawer-foot, leyenda)
7. index.css           (retirar SOLO preview-*/req-preview*/stat-strip)
8. Stories + smoke + notas.md
```

### Paso 1 — `FormAside` (componente compartido)
- Migrar `req-aside*`/`req-steps*`/`order-stamp*`/`aside-progress*` a Tailwind/tokens.
- Steps con dot unificado: anillo `accent` = actual, relleno `ink` + ✓ = completa,
  borde `line-strong` = pendiente. Mantener `data-state` por si hay selectores.
- **Agregar la leyenda** (Completa / Actual / Pendiente) bajo la barra de completitud
  (hoy no está; el handoff la pide). `Progress` (Radix) ya migrado se reusa.
- API intacta (`steps`, `currentKey`, `orderNum`, `completionPct`,
  `allSectionsComplete`) → Evaluadores sigue compilando.
- **Checkpoint:** aside con steps + barra + leyenda en claro/oscuro.

### Paso 2 — `CharacterBlock` (componente compartido)
- Migrar `pc-card*`/`pc-head*`/`pc-name*`/`pc-attr*`/`pc-star`/`pc-del` a Tailwind.
- Header: handle ⋮⋮ (`cursor-grab`, decorativo), nombre editable con **subrayado
  punteado** (`border-b border-dashed border-line-strong`) que pasa a `accent` en
  `group-hover`, **lápiz ✎** mono que aparece en hover (`opacity-0 group-hover:opacity-100`),
  rol mono uppercase, `GenderToggle` (reuso) como pill segmentada, estrella ★.
- Atributos: 5 columnas, label mono + valor Fraunces italic, barra de 5 segmentos
  (`AttrBar`): lleno `bg-ink`, pico `bg-accent`. Mantener los `<button>` interactivos
  (role slider implícito) y `aria-label` por segmento.
- **Preservar** el `Tooltip` de la estrella y todos los handlers/props.
- **Checkpoint:** tarjeta protagonista vs secundaria, hover (lápiz + subrayado),
  barras pico-accent; verificar que Evaluadores no rompe (smoke al final).

### Paso 3 — `parts/*Step.tsx`
- Migrar el wrapper `rsection`/`rsection__aside`/`rsection__num`/`rsection__name`/
  `rsection__hint` a Tailwind: grid `120px 1fr` (1 col < 1180px), número `§NN`
  Fraunces italic `text-2xl` accent (el `§` en `accent`), nombre `ink` medium, hint
  mono `text-xxs`/`text-xs`. Hacerlo **una vez** (helper local `FormSection` o clases
  repetidas) y aplicarlo en los 5 steps.
- `rfield--inline` → `grid` Tailwind; `rfield__hint`/`--live` → mono + `text-accent-ink`.
- **ConfigStep**: conservar mode (nombre limpio) + `modeHelpText` afuera ancho
  completo; **todos** los campos actuales (modelo, juez, genMethod, temperatura,
  estrategia) se mantienen, solo restilados.
- **PlotStep**: textarea **autosize** — vía `field-sizing: content` (CSS nativo, sin
  dep) con fallback de `rows` mínimos, sin romper `register("plotText")` ni el
  contador. Mantener el `PresetSwitcher`.
- **CharactersStep**: la `<ul>` y el botón "Agregar personaje" (outline dashed →
  solid + `accent-fog` hover); limpiar el arbitrary `text-[13px]`/`text-[22px]` a
  escala (`text-sm`/`text-xl`) y el `text-ink-2` no-op → `text-ink-soft`.
- **AoisStep**: grid `aoi` (3 col → 2 < 1180px), cards `aria-pressed` con barra
  lateral `accent` en activo (`border-l-4` style del handoff via Tailwind).
- **FormaStep**: género input + arco select restilados. (Sin "extensión", spec.)

### Paso 4 — `PreviewPanel` → cuerpo del drawer
- Renombrar/reescribir `PreviewPanel` como **`OrderDrawerBody`** (o mantener nombre):
  mismo contenido (pares clave/valor, título del cuento, trama citada, elenco con
  stat-strip, AOIs) pero con clases Tailwind (sin `preview-*`/`stat-strip` BEM).
- El stat-strip del elenco → markup Tailwind inline o reuso de `<Meter size="sm">`
  si encaja (evaluar; si no, divs simples tokenizados).
- Quita el wrapper `req-preview-rail`/`req-preview` (ya no es columna).

### Paso 5 — `index.tsx` (header + layout + recibo + drawer)
- **Header del pedido** (`req-head*`): migrar a Tailwind (eyebrow mono, título
  Fraunces con `<em>` accent, sub Source Serif, stamp `REQ-NNN`/fecha mono).
- **Layout**: reemplazar `req-layout`/`req-layout--preview` por grid Tailwind
  `[aside 240px | form 1fr]`; **eliminar la 3ª columna** del preview.
- **RECIBO compacto** (sticky abajo-derecha, `position: sticky`/`fixed` dentro del
  contenedor): `<Button>`/trigger con ícono documento (SVG) + `REQ-NNN` + completitud
  % + "Ver pedido". Visible siempre. Responsive: full-width abajo < 1180px.
- **DRAWER**: `Sheet` controlado (`open=previewVisible`, `onOpenChange`):
  - `SheetContent side="right"` con ancho ~460px (`className="w-[460px] sm:max-w-[460px]"`
    override del default), overlay oscurecido (ya lo trae el primitive).
  - Header: "Vista del pedido" + chip "en vivo" + ✕.
  - Body: `<OrderDrawerBody>`.
  - Foot: "Volver a editar" (`handleCloseReview`) / "Confirmar y generar"
    (`handleConfirmGenerate`). Mientras `generateUiLocked`, el foot muestra
    `GenerationProgress` (mover el del `req-foot` acá).
- **Conectar a la lógica existente sin tocarla:** `handleReviewClick` (valida →
  `setPreviewVisible(true)` = abre drawer), `handleCloseReview`, `handleConfirmGenerate`,
  `validateBeforeReview`, navegación diferida. El botón del footer pasa a ser el
  **recibo** (abre review); el "paso 2" vive en el foot del drawer.
- **Footer (`req-foot`)**: se reduce — la acción primaria ya no es el footer sino el
  recibo. Evaluar si el footer queda solo para errores/hints o se elimina su rol de
  acciones (el `generateError` Alert ya está arriba). Mantener accesibilidad del flujo.
- Skeletons de carga y pantalla de error: restilar mínimamente (ya en Tailwind).

### Paso 6 — i18n
- Agregar keys (es + en): `req.receipt.*` (label, verPedido, completitud, parámetros),
  `req.drawer.*` (title, live, backEdit, confirmGenerate), `req.legend.*` (complete,
  current, pending). Reusar las `req.preview.*`/`req.footer.*` existentes donde apliquen.

### Paso 7 — Retirar BEM de `index.css`
- Borrar **solo** los bloques exclusivos de Requerimiento: `preview-head*`,
  `preview-pair*`, `preview-block*`, `preview-quote`, `preview-chars*`, `preview-aois*`,
  `preview-summary*`, `stat-strip*`, `req-preview*`, `req-preview-rail` (rangos aprox.
  ~1407–1598; confirmar en impl).
- **Antes de borrar cada clase:** `grep` en todo `src/`; si aparece fuera de
  `PreviewPanel`, NO borrar.
- **NO tocar:** `rsection*`, `rfield*`, `aoi-*`, `pc-*`, `req-head*`, `req-layout`,
  `req-main`, `req-foot*`, `req-aside*`, `req-steps*`, `order-stamp*`, `aside-progress*`
  (consumidos por Evaluadores/EvaluatorApp/componentes compartidos). → carry-over.

### Paso 8 — Stories + verificación
- Stories nuevas/actualizadas: el **recibo** + **drawer** del pedido (claro/oscuro,
  abierto/cerrado), `CharacterBlock` (protagonista/secundario, con/sin traits, hover),
  `FormAside` (con leyenda). a11y `todo`.
- `pnpm build` limpio (tsc -b + vite); suite verde.
- **Smoke**: `/requerimiento` en los 5 modos (manual + guiado) claro/oscuro +
  generar→Evaluación; **smoke de `/evaluadores`** (no regresiona por CharacterBlock/
  FormAside compartidos). `docker compose up --build -d` al final.

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Spillover a Evaluadores (componentes compartidos) | Smoke explícito de `/evaluadores`; API de componentes intacta; aceptado en spec |
| Borrar un BEM que use Evaluadores | Paso 7 sólo toca `preview-*`/`stat-strip`; grep previo a cada borrado |
| Drawer rompe el flujo de generación/progreso | Conectar a los handlers existentes sin tocar lógica; probar generar→Evaluación end-to-end con el delay |
| Autosize textarea rompe RHF/contador | `field-sizing: content` (CSS, sin dep) sobre el `Textarea` que ya usa `register`; verificar contador |
| Recibo sticky tapando contenido en mobile | Responsive: full-width abajo < 1180px, con padding del form para no solaparse |
| `Sheet` ancho default `sm:max-w-sm` (~384px) | Override className a ~460px; verificar en claro/oscuro |

## Paralelizable vs secuencial

- **Secuencial:** Paso 4 (drawer body) antes del 5 (index lo monta); Paso 7 (retirar
  BEM) después de que PreviewPanel deje de usarse; Paso 8 al final.
- **Paralelo:** Pasos 1, 2, 3 son archivos independientes; i18n (6) junto al 5.

## Checkpoints de verificación

1. Tras Paso 2: `CharacterBlock`/`FormAside` OK en claro/oscuro sin romper API.
2. Tras Paso 5: recibo + drawer funcionando; generar→Evaluación end-to-end.
3. Tras Paso 7: `grep` confirma 0 referencias a los BEM borrados; los compartidos
   intactos; `pnpm build` limpio.
4. Final: paridad razonable vs `03-Requerimiento.html` (columna "Después") en ambos
   temas; smoke de Requerimiento (5 modos) + Evaluadores verde.

## Fuera de alcance

- Pantalla **Evaluadores** y `EvaluatorApp` (sus PRs) — solo se verifican en smoke.
- Retiro de los BEM compartidos (`rsection`/`aoi`/`pc-*`/`req-*`) → carry-over (PR gemelo).
- **"Extensión (chips)"** en Forma (no existe el campo; sería backend).
- Drag-and-drop real de personajes (handle queda decorativo).
- Cambios de payload, schema, endpoints o lógica de generación/queries.
- Modificar primitives de la fundación (si algo queda corto, se pregunta antes).

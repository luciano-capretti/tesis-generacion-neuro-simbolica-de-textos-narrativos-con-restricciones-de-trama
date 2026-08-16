# Notas de IMPLEMENT — Fase 2 (Requerimiento)

## Decisiones tomadas

- **Cambio central (recibo + drawer):** el preview inline (3ª columna `req-layout--preview`)
  pasó a un **recibo compacto** sticky abajo-derecha (`fixed`, full-width en mobile) que abre
  un **drawer lateral** (`Sheet side="right"`, ~460px, override del `sm:max-w-sm` default).
  Toda la lógica de generación (validación condicional por modo, navegación diferida a
  Evaluación, 401/errores) se conectó **sin tocarla**; solo cambió el wrapper del review.
- **El header `req-head` ya matcheaba el handoff** → no se tocó (eyebrow mono + título Fraunces
  con `<em>` accent + sub serif + stamp). El **footer oscuro `req-foot` se eliminó** de
  Requerimiento (la acción primaria es ahora el recibo); Evaluadores lo sigue usando.
- **Componentes compartidos migrados** (`FormAside`, `CharacterBlock`): se pulieron a Tailwind
  con la API intacta → **también restilan Evaluadores** (spillover aceptado en spec; verificado
  en smoke que no rompe). `FormAside` sumó la **leyenda** (Completa/Actual/Pendiente).
- **Helper `FormSection`** (`parts/FormSection.tsx`): wrapper de sección (`§NN` Fraunces + nombre
  + hint mono, sticky) usado por los 5 steps, migrando `rsection`/`rfield` a Tailwind.
- **Trama autosize** vía `field-sizing: content` (CSS nativo, sin dependencia nueva) + `rows`
  como mínimo + `max-h-[60vh]`.
- **"Extensión (chips)" de Forma: fuera de scope** (no existe el campo en el modelo/payload/back).

## Bug pre-existente corregido (desbloqueaba el feature)

- **Overlays portaleados quedaban en `position: relative`.** `index.css` tenía la regla **sin
  capa** `body > * { position: relative; z-index: 1 }` (lift del contenido sobre el grano
  `body::before`). Como los overlays de Radix (Sheet/Dialog/AlertDialog/toasts) se portalean
  como hijos directos de `body`, heredaban `position: relative`, y al ser **unlayered le gana a
  la utility `fixed`/`z-50` de Tailwind** (las reglas sin `@layer` vencen a las de capa). El
  drawer caía al flujo normal (medido: `position: relative`, y≈1151) en vez de quedar fijo a la
  derecha → "no abría". **Fix:** acotar el lift a `body > #root`. Destraba **todos** los overlays
  de la app, no solo el drawer. (Se metió en este PR porque bloqueaba su feature central.)

## BEM retirado (E1)

Solo lo que quedó **sin consumidor** tras la migración (grep = 0 referencias antes de borrar):

- `preview-*` (head/pair/block/quote/chars/aois/summary) + `stat-strip` — único consumidor era el
  `PreviewPanel`, reescrito como `OrderDrawerBody`.
- `order-stamp*`, `req-steps*`, `aside-progress*`, `@keyframes blink` — internos de `FormAside`,
  migrados a Tailwind en A1 (FormAside era su único consumidor).
- Selectores muertos `req-preview*` / `req-layout--preview` (la 3ª columna ya no existe).

**NO se retiró** el BEM compartido con Evaluadores/EvaluatorApp (`rsection*`, `rfield*`, `aoi-*`,
`pc-*`, `req-head*`, `req-layout`, `req-main`, `req-foot*`, `req-aside-rail`, `req-aside`) →
**CO-38**.

## Verificación

- `tsc -b --force` limpio (la cache incremental se come errores de `.stories.tsx` nuevos; usar
  `--force`, que es lo que hace el build de Docker). `pnpm build` OK. **94 story tests** verdes
  (+ FormAside, CharacterBlock, OrderDrawerBody).
- **Smoke en vivo (Playwright):** Requerimiento → recibo abre el drawer fijo a la derecha con el
  resumen completo (medido `position: fixed; right: 0; z-index: 50`). **Evaluadores** sin
  regresión (0 errores; aside + character cards con el nuevo estilo, resto BEM intacto).

## Diferido (carry-over)

- **CO-38** — retiro del BEM compartido del form al migrar la pantalla gemela Evaluadores.
- **CO-38.1** — aside como **stepper horizontal** en mobile (< 1180px): hoy se oculta
  (comportamiento pre-existente); el recibo full-width + form 1-col sí se implementaron.

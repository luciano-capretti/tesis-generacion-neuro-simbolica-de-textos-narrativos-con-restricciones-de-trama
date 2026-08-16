# Tasks: Rediseño v2 · Fase 2 — Requerimiento (form + preview colapsable)

> Derivadas de `./plan.md`. Ordenadas por dependencia. Ninguna toca > ~5 archivos.
> Verificación visual = Storybook (claro **y** oscuro) vs `audit/design_handoff_tesis/
> prototipos/03-Requerimiento.html` (columna "Después"). Build = `cd frontend && pnpm build`.
> **Regla de oro:** la retirada de BEM (bloque E) va al final, con `grep` previo por
> clase, y SOLO toca `preview-*`/`req-preview*`/`stat-strip` (lo compartido con
> Evaluadores queda).

---

## Bloque A — Componentes compartidos (restilan también Evaluadores)

- [ ] **A1 · `FormAside`: aside → Tailwind + leyenda**
  - Acción: migrar `req-aside*`/`req-steps*`/`order-stamp*`/`aside-progress*` a
    Tailwind/tokens. Steps con dot unificado (anillo `accent` = actual, relleno `ink`
    + ✓ = completa, borde `line-strong` = pendiente). **Agregar la leyenda**
    (Completa / Actual / Pendiente) bajo la barra. Reusar `Progress` (Radix). **API de
    props intacta.**
  - Acceptance: aside con steps + completitud + leyenda en claro/oscuro; Evaluadores
    sigue compilando (misma API).
  - Verificar: Story `FormAside` claro+oscuro (con leyenda); `pnpm build`.
  - Files: `frontend/src/components/FormAside.tsx`, `FormAside.stories.tsx` (crear)

- [ ] **A2 · `CharacterBlock`: tarjeta pulida → Tailwind**
  - Acción: migrar `pc-*` a Tailwind. Header: handle ⋮⋮ (`cursor-grab`, decorativo),
    nombre editable con **subrayado punteado** (sólido/accent en `group-hover`) +
    **lápiz ✎** (`opacity-0 group-hover:opacity-100`), rol mono uppercase,
    `GenderToggle` (reuso) como pill, estrella ★ con su `Tooltip`. Atributos: 5 col,
    label mono + valor Fraunces italic, `AttrBar` 5 segmentos (lleno `bg-ink`, pico
    `bg-accent`). **Preservar todos los handlers/props/aria.**
  - Acceptance: tarjeta protagonista (borde accent) vs secundaria; hover muestra
    lápiz + subrayado; barras pico-accent; Evaluadores no rompe.
  - Verificar: Story `CharacterBlock` (proto/secundario, con/sin traits, hover)
    claro+oscuro; `pnpm build`.
  - Files: `frontend/src/components/CharacterBlock.tsx`, `CharacterBlock.stories.tsx` (crear)

---

## Bloque B — Secciones del form (JSX → Tailwind; BEM compartido NO se borra)

- [ ] **B1 · Helper de sección + `ConfigStep`**
  - Acción: crear el wrapper de sección en Tailwind (grid `120px 1fr`, 1 col < 1180px;
    `§NN` Fraunces italic accent con `§` accent, nombre `ink` medium, hint mono
    `text-xxs`) — como clases repetidas o un `FormSection` local. Aplicarlo en
    `ConfigStep`: conservar mode (nombre limpio) + `modeHelpText` afuera ancho
    completo + **todos** los campos actuales (modelo, juez, genMethod, temperatura,
    estrategia), solo restilados. `rfield--inline` → grid Tailwind.
  - Acceptance: sección Config reproducida; todos los campos presentes y funcionando.
  - Verificar: smoke Requerimiento modos 0/2/3/4 (campos condicionales correctos).
  - Files: `frontend/src/pages/Requerimiento/parts/ConfigStep.tsx` (+ helper si se crea)

- [ ] **B2 · `PlotStep`: trama autosize + contador**
  - Acción: migrar `rsection`/`rfield__hint` a Tailwind. Textarea **autosize** vía
    `field-sizing: content` (CSS nativo, sin dep) con `rows` mínimos de fallback, sin
    romper `register("plotText")`. Contador mono con estado `--live`. Mantener
    `PresetSwitcher`.
  - Acceptance: la trama crece con el contenido (no caja fija); contador actualiza.
  - Verificar: smoke — tipear texto largo agranda el textarea; contador sube.
  - Files: `frontend/src/pages/Requerimiento/parts/PlotStep.tsx` (+ `ui/textarea.tsx` o `primitives` si hace falta el `field-sizing`)

- [ ] **B3 · `CharactersStep` + `FormaStep`**
  - Acción: migrar `rsection` a Tailwind en ambos. `CharactersStep`: botón "Agregar
    personaje" outline dashed → solid + `accent-fog` hover; arbitrary `text-[13px]`/
    `text-[22px]` → escala (`text-sm`/`text-xl`); `text-ink-2` no-op → `text-ink-soft`.
    `FormaStep`: género input + arco select restilados (sin "extensión", spec).
  - Acceptance: lista de personajes + botón add reproducen el prototipo; Forma OK.
  - Verificar: smoke modos 3/4 (personajes con/sin traits); modo 1 (Forma sin chars).
  - Files: `frontend/src/pages/Requerimiento/parts/CharactersStep.tsx`, `FormaStep.tsx`

- [ ] **B4 · `AoisStep`: grid de cards**
  - Acción: migrar `aoi-grid`/`aoi-card*` a Tailwind (grid 3 col → 2 < 1180px). Cards
    `aria-pressed` con barra lateral `accent` en activo (`border-l-4`), nombre + código
    mono. Contador `--live`.
  - Acceptance: grid de AOIs reproduce el prototipo; toggle marca/desmarca con la barra.
  - Verificar: smoke — seleccionar/deseleccionar AOIs; `aria-pressed` correcto.
  - Files: `frontend/src/pages/Requerimiento/parts/AoisStep.tsx`

---

## Bloque C — El cambio central: recibo + drawer

- [ ] **C1 · `PreviewPanel` → cuerpo del drawer (`OrderDrawerBody`)**
  - Acción: reescribir el contenido (pares clave/valor, input de título, trama citada,
    elenco con stat-strip, AOIs) con clases Tailwind, **sin** `preview-*`/`stat-strip`
    BEM. Quitar el wrapper `req-preview-rail`/`req-preview` (ya no es columna). El
    stat-strip del elenco → divs tokenizados o `<Meter size="sm">` si encaja.
  - Acceptance: el cuerpo muestra el resumen completo, estilado, sin clases BEM
    preview; el input de título sigue conectado (`register("storyTitle")`).
  - Verificar: render aislado del body (Story del drawer); `pnpm build`.
  - Files: `frontend/src/pages/Requerimiento/parts/PreviewPanel.tsx`

- [ ] **C2 · `index.tsx`: recibo compacto sticky**
  - Acción: agregar el **recibo** (trigger del drawer) sticky abajo-derecha: ícono
    documento (SVG) + `REQ-NNN` + completitud % + "Ver pedido". Reemplaza el botón de
    acción primaria del footer. Responsive: full-width abajo < 1180px. Abre el review
    vía `handleReviewClick` (valida antes de abrir).
  - Acceptance: recibo visible siempre; click válido abre el drawer; inválido muestra
    el error (como hoy).
  - Verificar: smoke — completitud refleja `formProgress`; click abre/valida.
  - Files: `frontend/src/pages/Requerimiento/index.tsx`

- [ ] **C3 · `index.tsx`: drawer `Sheet side="right"`**
  - Acción: montar `Sheet` controlado (`open=previewVisible`, `onOpenChange`):
    `SheetContent side="right"` ancho ~460px (override `w-[460px] sm:max-w-[460px]`),
    overlay oscurecido (del primitive). Header "Vista del pedido" + chip "en vivo" + ✕.
    Body `<OrderDrawerBody>`. Foot: "Volver a editar" (`handleCloseReview`) /
    "Confirmar y generar" (`handleConfirmGenerate`). Mientras `generateUiLocked`, el
    foot muestra `GenerationProgress` (mover el del `req-foot`). Conectar a la lógica
    existente **sin tocarla** (validación, navegación diferida, 401/errores).
  - Acceptance: drawer abre/cierra (overlay-click, ✕, "Volver a editar"); generar
    end-to-end → progreso en el drawer → navega a Evaluación con el delay actual.
  - Verificar: smoke — generar→Evaluación completo; cerrar cancela navegación pendiente.
  - Files: `frontend/src/pages/Requerimiento/index.tsx`

- [ ] **C4 · `index.tsx`: header + layout + footer reducido**
  - Acción: migrar `req-head*` (eyebrow mono, título Fraunces `<em>` accent, sub Serif,
    stamp `REQ-NNN`/fecha mono) a Tailwind. Layout = grid `[240px | 1fr]` (sin 3ª
    columna del preview). Footer (`req-foot`): se reduce — sin la acción primaria
    (ahora es el recibo); mantener el `Alert` de error arriba. Responsive < 1180px:
    aside → stepper horizontal sticky, form 1 col.
  - Acceptance: header + layout reproducen el prototipo; footer ya no es la acción
    principal; responsive correcto.
  - Verificar: smoke claro/oscuro + < 1180px (aside horizontal, recibo full-width).
  - Files: `frontend/src/pages/Requerimiento/index.tsx`

---

## Bloque D — i18n

- [ ] **D1 · Keys nuevas (es + en)**
  - Acción: agregar `req.receipt.*` (verPedido, completitud, parámetros, aria),
    `req.drawer.*` (title, live, backEdit, confirmGenerate), `req.legend.*` (complete,
    current, pending). Reusar `req.preview.*`/`req.footer.*` donde apliquen.
  - Acceptance: todo texto nuevo con `t()`; es + en presentes.
  - Verificar: `grep` de las keys nuevas en ambos JSON; cambiar idioma en la UI.
  - Files: `frontend/src/locales/es.json`, `frontend/src/locales/en.json`

---

## Bloque E — Limpieza (al final, con grep previo)

- [ ] **E1 · Retirar BEM exclusivo de `index.css`**
  - Acción: borrar SOLO `preview-head*`, `preview-pair*`, `preview-block*`,
    `preview-quote`, `preview-chars*`, `preview-aois*`, `preview-summary*`,
    `stat-strip*`, `req-preview*`, `req-preview-rail`. **Antes de cada borrado, `grep`
    de la clase en todo `src/`**; si aparece fuera de `PreviewPanel`, NO borrar.
    **NO tocar** `rsection*`/`rfield*`/`aoi-*`/`pc-*`/`req-head*`/`req-layout`/
    `req-main`/`req-foot*`/`req-aside*`/`req-steps*` (Evaluadores/EvaluatorApp).
  - Acceptance: bloques `preview-*`/`stat-strip` sin referencias; los compartidos
    intactos; `index.css` más chico.
  - Verificar: `grep` por clase = 0; `pnpm build`; smoke Requerimiento (nada perdió
    estilo).
  - Files: `frontend/src/index.css`

- [ ] **E2 · Carry-over: BEM compartido pendiente**
  - Acción: registrar en `docs/process/carry-over.md` que el retiro de
    `rsection`/`aoi`/`pc-*`/`req-head/layout/foot/main`/`req-aside`/`req-steps` queda
    para el PR del **gemelo Evaluadores** (lo siguen consumiendo).
  - Acceptance: ítem de carry-over creado con los nombres de clase exactos.
  - Verificar: el ítem referencia este PR y la pantalla gemela.
  - Files: `docs/process/carry-over.md`

---

## Bloque F — Verificación + cierre

- [ ] **F1 · Stories del recibo + drawer**
  - Acción: Story del recibo (con completitud) y del drawer abierto (body + foot),
    claro/oscuro. a11y `todo`.
  - Acceptance: stories renderizan y pasan a11y.
  - Verificar: story tests verdes.
  - Files: stories de Requerimiento (crear, ubicación a definir en impl)

- [ ] **F2 · Smoke integral + `notas.md`**
  - Acción: paridad vs `03-Requerimiento.html` ("Después") claro/oscuro;
    **smoke Requerimiento 5 modos (manual + guiado) + generar→Evaluación**;
    **smoke `/evaluadores`** (no regresiona por CharacterBlock/FormAside). Anotar
    micro-shifts y BEM no retirado en `notas.md`. `docker compose up --build -d`.
  - Acceptance: Requerimiento con paridad razonable; Evaluadores sin romper; shifts
    documentados.
  - Verificar: `pnpm build` limpio + story tests verdes + smoke en ambas pantallas.
  - Files: `docs/specs/2026-06-09-02-requerimiento/notas.md`

---

## Definición de "hecho" (Fase 2)

- [ ] `/requerimiento` con estética del handoff en claro **y** oscuro; sin BEM
      `preview-*`/`stat-strip` en el DOM.
- [ ] Resumen del pedido = **recibo compacto sticky → drawer lateral** (`Sheet
      side="right"` ~460px); foot "Volver a editar" / "Confirmar y generar".
- [ ] Generación end-to-end desde el drawer (valida, progreso, navega a Evaluación
      con el delay), errores/401 igual que hoy.
- [ ] 5 modos renderizan sus secciones correctas; `§NN` coherente.
- [ ] Trama autosize + contador; personajes pulidos (subrayado punteado, lápiz hover,
      barras pico-accent); AOIs `aria-pressed`; aside con steps unificados + leyenda.
- [ ] Responsive < 1180px (aside horizontal, form 1 col, recibo full-width).
- [ ] `index.css` pierde solo el BEM exclusivo; lo compartido queda + carry-over creado.
- [ ] Evaluadores no regresiona (smoke).
- [ ] Todo texto nuevo en es + en.
- [ ] `cd frontend && pnpm build` limpio; story tests verdes.

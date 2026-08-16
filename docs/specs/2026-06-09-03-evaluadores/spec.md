# SPEC — Evaluadores (rediseño v2, fase 3)

> Rama: `feat/rediseno-v2/03-evaluadores` · base: umbrella `design/audit-home-requerimiento`
> Cierra: **CO-38** (`docs/process/carry-over.md`)
> Fecha SPECIFY: 2026-06-09

## 1. Objetivo

Migrar la pantalla interna **`/evaluadores`** (`frontend/src/pages/Evaluadores/index.tsx`)
al sistema de diseño v2, **clonando el patrón que su gemela Requerimiento adoptó en la
fase 2**: secciones con `FormSection`, grids/listas en Tailwind con tokens semánticos, y el
patrón **recibo + drawer** para revisar antes de generar. Como cierre, **retirar de
`index.css` el BEM de formulario que quede sin consumidor** tras la migración (CO-38).

> **Aclaración de alcance (pedido explícito del usuario):** este PR migra **solo
> `/evaluadores`**. El **evaluador público** (`EvaluatorApp.tsx`, `/evaluar`) queda para
> otro momento, aunque también consuma parte del BEM compartido.

## 2. Contexto

- `/evaluadores` es la herramienta **logueada** que configura y genera **un** cuento que
  cae en el flujo de Evaluación (`source: "evaluadores"`). Es el **gemelo** de
  `/requerimiento`, pero **más simple**: solo modos **3/4** (`SegmentedToggle`), sin selects
  de modelo/juez/método ni grilla de estrategias; secciones: **modo · trama (+preset) ·
  personajes · género+arco · AOIs**.
- **Hoy escribe BEM crudo** en el JSX: `req-head*`, `req-layout`, `req-main`, `rsection*`,
  `rfield--inline`/`rfield__hint`, `aoi-grid`/`aoi-card*`, `pc-list`, `req-foot*`. Ya usa
  componentes que **sí** son Tailwind: `FormAside`, `CharacterBlock`, `SegmentedToggle`,
  `PresetSwitcher`, `SelectDropdown`, `Field`/`Input`/`Textarea`.
- **Requerimiento (fase 2)** ya migró: secciones → `FormSection`; footer/preview → **recibo
  compacto (sticky) + `Sheet` drawer** con `OrderDrawerBody`. Pero **conservó** el shell
  estructural `req-head`/`req-layout`/`req-main`/`req-aside*` (BEM compartido) → eso es
  justamente lo que CO-38 pidió cerrar al migrar el gemelo.
- La **lógica de Evaluadores no se toca**: RHF + `evaluadorConfigSchema`, `shared.ts`
  (`buildEvaluatorPayload`, `computeFormProgress`, presets, restore-from-eval),
  `useDelayedEvalNavigation`, mutation `useCreateStory`, contadores. Solo presentación.

## 3. Alcance

1. **Secciones → `FormSection`.** Reescribir las 5 `rsection` de Evaluadores con el
   componente `FormSection` (mismo que Requerimiento). Mantener numeración y copy (`ev.*`).
2. **AOIs → grid Tailwind.** Reemplazar `aoi-grid`/`aoi-card` por el patrón Tailwind de
   `AoisStep` (grid `auto-fit minmax(140px,1fr)` / `sm:grid-cols-3`, card con `cn()` activo).
3. **Personajes → lista Tailwind.** Reemplazar `<ul className="pc-list">` por
   `<ul className="grid list-none gap-2 p-0">` + `CharacterBlock` (ya Tailwind), idéntico a
   `CharactersStep`. Botón "agregar" con el mismo skin Tailwind (sin `text-[13px]`/`text-[22px]`
   arbitrarios → `text-sm`/`text-xl`).
4. **`rfield--inline`/`rfield__hint` → Tailwind.** Género+arco en grid de 2 columnas
   responsive; hints en mono con tokens (`text-ink-mute`/`text-accent-ink`), sin BEM.
5. **Footer → recibo + drawer** (ver decisión D1). Adoptar el patrón de Requerimiento:
   recibo compacto sticky abajo-derecha (sello `EV-###`) que abre un `Sheet` con el resumen
   del pedido (`OrderDrawerBody` propio de Evaluadores) y el botón de generar. Reemplaza el
   `req-foot` oscuro.
6. **Cabecera** (ver decisión D2): según la opción elegida, extraer un `FormHead` compartido
   o conservar `req-head` BEM.
7. **Cierre CO-38 (grep-gated).** Tras migrar, `grep` por cada clase BEM en **todo `src/`** y
   **retirar de `index.css`** solo las que queden con **0 referencias**:
   - Candidatas a retirar (exclusivas de Evaluadores una vez migrado): `rsection*`,
     `rfield*`, `aoi-grid`/`aoi-card*`, `req-foot*`, y `pc-list` si nadie más la usa.
   - Verificar `pc-card*`/`pc-attr*`: si ya están muertas (el componente `CharacterBlock` es
     Tailwind), retirarlas también.
   - **No retirar** lo que siga con consumidor (Requerimiento usa `req-head*`, `req-layout`,
     `req-main`, `req-aside-rail`, `req-aside`) salvo que D2 = extraer shell compartido.
8. **i18n.** Reusar las keys `ev.*` existentes; agregar solo las nuevas que pida el recibo/
   drawer (`ev.receipt.*`, `ev.drawer.*`) en es+en, espejando las `req.receipt.*`/`req.drawer.*`.

## 4. Decisiones resueltas (review del SPEC, 2026-06-09)

- **D1 — Footer → RECIBO + DRAWER.** Adoptar el patrón de Requerimiento: recibo compacto
  sticky abajo-derecha (sello `EV-###`) que abre un `Sheet` con el resumen del pedido
  (`OrderDrawerBody` propio de Evaluadores: modo, género, arco, trama, personajes, AOIs) y el
  botón generar. Reemplaza el `req-foot` oscuro. Los gemelos quedan consistentes (Evaluadores
  pasa a tener el paso "revisar antes de generar").
- **D2 — Cierre de CO-38 → CIERRE TOTAL.** Extraer componentes Tailwind compartidos
  (`FormShell` para el layout aside+main, `FormHead` para la cabecera, y el patrón recibo+
  drawer si se puede compartir) y usarlos en **ambas** pantallas (`/requerimiento` y
  `/evaluadores`), retirando **todo** el BEM de form (`req-head*`/`req-layout`/`req-main`/
  `req-aside*` además del exclusivo de Evaluadores). Cierra CO-38 entero. **Implica tocar
  Requerimiento** → re-smoke + verificación de no-regresión de esa pantalla ya mergeada.

## 5. Requerimientos transversales

- **R1 · Tokens v2 + scale classes.** Cero `text-[13px]`/`text-[22px]`/`text-[10px]` y cero
  `var(--paper)`/`var(--card)` nuevos; usar escala TW (`text-sm`/`text-xs`/`text-xxs`) y
  tokens (`text-ink`, `border-line`, `bg-surface`, `text-accent-ink`…). La escala gana sobre
  el pixel-match.
- **R2 · Primitives.** Botones siempre vía `Button`; AOIs siguen siendo `<button>` con
  `aria-pressed` pero con skin Tailwind (igual que `AoisStep`, que usa `<button>` crudo con
  clases — es el patrón aceptado de la gemela).
- **R3 · a11y.** `:focus-visible`, contraste AA, hit targets ≥44px, `prefers-reduced-motion`,
  ambos themes (claro + oscuro).
- **R4 · Paridad funcional.** El flujo de Evaluadores queda idéntico: bootstrap (defaults +
  primer preset), restore-from-eval, validación condicional por modo, generar → navegar a
  Evaluación, contadores. Sin cambios de payload ni de schema.
- **R5 · DRY con la gemela.** Reusar los componentes/patrones de Requerimiento
  (`FormSection`, grids, recibo/drawer) en vez de duplicar; si hace falta compartir, extraer
  (según D2). No re-inventar variantes.

## 6. Criterios de aceptación

- [ ] `/evaluadores` sin BEM crudo de form en su JSX (`rsection`, `rfield`, `aoi-grid`,
      `pc-list`, `req-foot`); todo en `FormSection` + Tailwind. (Lo que quede de `req-head`/
      `req-layout` depende de D2.)
- [ ] `index.css` sin las clases BEM retiradas, y `grep` confirma **0 referencias** en `src/`
      de cada clase borrada.
- [ ] Visual y comportamiento de `/evaluadores` consistentes con `/requerimiento` (gemelos),
      en claro **y** oscuro.
- [ ] Flujo completo verificado: cargar presets, editar, validar (modo 4 sin chars, AOIs
      vacías), generar y navegar a Evaluación; restore-from-eval.
- [ ] Si D2 = cierre total: `/requerimiento` re-verificado sin regresión.
- [ ] `tsc -b --force` limpio + `pnpm build` limpio + story tests verdes.
- [ ] Sin keys i18n huérfanas; nuevas keys en es+en.
- [ ] CO-38 actualizado en `carry-over.md` (cerrado o reducido al remanente, según D2).

## 7. Fuera de alcance

- **Evaluador público** (`EvaluatorApp.tsx`, `/evaluar`) — explícitamente diferido.
- Lógica/payload/schema de Evaluadores, endpoints, navegación diferida.
- Rediseño de la pantalla **Evaluación** (04) y demás del handoff.
- CO-38.1 (stepper horizontal del aside en mobile) — sigue diferido.

## 8. Riesgos

- **Tocar `index.css` compartido.** Retirar BEM sin querer rompe otra pantalla. Mitigación:
  borrado grep-gated (0 referencias en todo `src/`) + smoke de Requerimiento y del evaluador
  público (que también lee `rsection`).
- **Spillover a Requerimiento** (solo si D2 = cierre total). Mitigación: extraer componentes
  con paridad visual exacta + re-smoke de ambas.
- **Cambio de UX del footer** (si D1 = recibo+drawer): introduce un paso de revisión.
  Mitigación: es el mismo patrón ya validado en Requerimiento; documentar en notas.

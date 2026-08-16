# PLAN — Evaluadores (rediseño v2, fase 3)

> Spec: `./spec.md` · Rama: `feat/rediseno-v2/03-evaluadores`
> Decisiones cerradas: D1 = recibo+drawer · D2 = cierre total (shell compartido)

## Estrategia

Extraer el **shell de formulario** a componentes Tailwind compartidos, hacer que
**Requerimiento** los use (sin cambio visual), migrar **Evaluadores** al mismo patrón
(incluido recibo+drawer), y recién entonces retirar el BEM de `index.css` que quede sin
consumidor. Cuatro bloques con gate por bloque. El BEM `rsection*` **no se retira** (lo usa
el evaluador público, fuera de alcance) → CO-38 queda reducido a ese remanente.

### Mapa de retiro de `index.css` (grep-gated, verificado 2026-06-09)

| Clase | Consumidor hoy | Acción |
|-------|----------------|--------|
| `pc-card*`, `pc-attr*`, `strat-grid`/`strat-card*`, `ext-chip*` | **0 refs (muertas)** | Retirar ya (bonus) |
| `req-head*`, `req-layout`, `req-main`, `req-aside-rail`, `req-aside` | Evaluadores + Requerimiento (+ FormAside) | Retirar tras migrar ambos |
| `rfield*`, `aoi-grid`/`aoi-card*`, `pc-list`, `req-foot*` | Solo Evaluadores | Retirar tras migrar Evaluadores |
| `rsection*` | Evaluadores **+ `EvaluatorApp.tsx` (público, fuera de alcance)** | **No retirar** — remanente CO-38 |

> `useActiveSection.ts` y `GenerationProgress.tsx` mencionan "sección"/`.req-foot` **solo en
> comentarios**, no usan las clases — no bloquean el retiro.

---

## Bloque A — Shell compartido (componentes Tailwind)

Crear/migrar en `frontend/src/components/` (junto a `FormAside`), exportar por
`components/index.ts`.

- **A1 · `FormAside` wrapper → Tailwind.** Reemplazar las clases BEM `req-aside-rail` /
  `req-aside` del wrapper por sus equivalentes Tailwind (el interior ya es Tailwind):
  - rail: `flex min-h-0 flex-col border-r border-ink bg-bg-sunk`
  - aside: `sticky top-5 min-h-0 w-full flex-auto self-stretch overflow-x-hidden overflow-y-auto p-[clamp(16px,4vw,32px)] [max-height:calc(100dvh-2.5rem)]`
  - Verificar `FormAside.stories.tsx` sigue verde.
- **A2 · `FormShell`.** Nuevo. Layout que reemplaza `req-layout` + `req-main`:
  ```tsx
  <div className="grid grid-cols-1 items-stretch border-y border-ink lg:grid-cols-[240px_minmax(0,1fr)]">
    {aside}
    <div className="min-w-0 p-[clamp(16px,4vw,32px)]">{children}</div>
  </div>
  ```
  Props: `aside: ReactNode`, `children: ReactNode`. El aside (FormAside) ya trae
  `max-lg:hidden`? — agregar `max-lg:hidden` al rail dentro de FormAside (hoy lo hace la
  media query `.req-layout > .req-aside-rail`).
- **A3 · `FormSection` → mover** de `pages/Requerimiento/parts/FormSection.tsx` a
  `components/FormSection.tsx` (sin cambios de markup). Actualizar imports en los 5 parts de
  Requerimiento (`./FormSection` → `@/components`) y exportar en `components/index.ts`.
- **A4 · `FormHead`.** Nuevo. Reemplaza `req-head*`. Props:
  `{ eyebrow: string; title: ReactNode; sub: string; stamp: { label: string; orderNum: string; totalNum: string; date: string } }`.
  Markup Tailwind equivalente al BEM (grid `1fr auto`, borde inferior `border-b-2 border-ink`,
  barra accent inferior vía `after:`, eyebrow mono con `before:` hairline accent, título
  `font-display [clamp]` con `[&_em]:text-accent-ink [&_em]:italic`, stamp mono con `strong`
  Fraunces). El caller pasa `title={<Trans i18nKey=... components={{1:<em/>}} />}`.
- **A5 · `FormReceipt`.** Nuevo. Extrae el botón-recibo sticky (hoy inline en Requerimiento).
  Props: `{ orderNum: string; summaryLabel: string; viewLabel: string; expanded: boolean; onClick: () => void }`.
  Mismo markup (SVG documento + sello + pill "ver").
- **A6 · `FormDrawer`.** Nuevo. Extrae el `Sheet` del review (hoy inline en Requerimiento).
  Props: `{ open; onOpenChange; title; liveLabel; descLabel; locked: boolean; children: ReactNode; footer: ReactNode }`.
  Maneja `SheetContent` (side right, `onEscapeKeyDown`/`onInteractOutside` bloqueados si
  `locked`), header (title + chip live + desc sr-only), body scroll, y slot `footer`.
- **A7 · Stories** para los componentes visualmente testeables (`FormHead`, `FormReceipt`;
  `FormShell`/`FormDrawer` opcional). Toolbar de tema claro/oscuro.

**Gate A:** `pnpm exec tsc -b --force` limpio · `pnpm build` limpio · story tests verdes.

---

## Bloque B — Requerimiento usa el shell (sin cambio visual)

- **B1 · `pages/Requerimiento/index.tsx`:** reemplazar el `<header className="req-head">`
  inline por `<FormHead .../>`; el `<div className="req-layout">` + `req-main` por
  `<FormShell aside={<FormAside .../>}>…parts…</FormShell>`; el recibo inline por
  `<FormReceipt .../>`; el `<Sheet>` inline por `<FormDrawer>…<OrderDrawerBody/>…</FormDrawer>`
  con su footer (progress | back/confirm).
- **B2 · Verificación de paridad:** el visual de Requerimiento debe quedar **idéntico**
  (regla `feedback_refactor_preserve_visual`). Smoke claro+oscuro: head, aside sticky,
  secciones, recibo, drawer abre/cierra, generar.

**Gate B:** tsc + build + smoke Requerimiento sin regresión (claro y oscuro).

---

## Bloque C — Evaluadores migrado

- **C1 · Parts nuevos** en `pages/Evaluadores/parts/` (cada uno con `FormSection`):
  - `ModoStep.tsx` — `SegmentedToggle` 3/4 + descripción de modo (`req.modeDesc.${mode}`).
  - `PlotStep.tsx` — `PresetSwitcher` + `Field` textarea trama + contador (`rfield__hint` →
    Tailwind: `font-mono text-xxs` con `text-accent-ink` cuando `>100`).
  - `CharactersStep.tsx` — `<ul className="grid list-none gap-2 p-0">` + `CharacterBlock` +
    botón agregar (skin Tailwind, `text-sm`/`text-xl`, sin arbitrarios).
  - `GeneroStep.tsx` — grid 2-col responsive (reemplaza `rfield--inline`): `Field` género +
    `SelectDropdown` arco.
  - `AoisStep.tsx` — grid Tailwind (patrón de Requerimiento `AoisStep`: `auto-fit
    minmax(140px,1fr)` / `sm:grid-cols-3`, card `<button>` con `cn()` activo).
  - `OrderDrawerBody.tsx` — resumen del pedido de Evaluadores (modo, género, arco, trama,
    personajes, AOIs), estilo `Pair`/`Block` como el de Requerimiento.
- **C2 · `pages/Evaluadores/index.tsx`:**
  - Reemplazar `req-head`→`FormHead`, `req-layout`/`req-main`→`FormShell`, los 5 `rsection`
    inline → los parts nuevos, `req-foot`→`FormReceipt`+`FormDrawer`.
  - Quitar el `<form onSubmit>`/`form.handleSubmit`: el generar pasa al patrón de
    Requerimiento → `handleReviewClick` (valida con `validateBeforeGenerate`, abre drawer) +
    `handleConfirmGenerate` (toma `getValues()`, llama `createStory`, navega). Mantener
    `useDelayedEvalNavigation`, `saveLastStoryRequest`, manejo de 401, errores.
  - Preservar bootstrap (defaults + primer preset), restore-from-eval, contadores, validación
    condicional por modo. **Sin cambios de payload/schema.**
- **C3 · i18n** (`es.json` + `en.json`):
  - Agregar `ev.receipt.{view,summary}`, `ev.drawer.{title,live,desc}` (espejo de `req.*`).
  - Agregar `ev.preview.*` para los labels del `OrderDrawerBody` (o reusar `req.preview.*` si
    son genéricos — decidir al implementar evitando duplicar).
  - Auditar y quitar `ev.footer.*` huérfanas tras sacar `req-foot` (conservar las que el
    drawer/progress sigan usando, p. ej. `ev.footer.generating`).

**Gate C:** tsc + build + smoke Evaluadores completo (cargar presets, editar, validar modo 4
sin chars / AOIs vacías, recibo→drawer→generar→navega a Evaluación, restore-from-eval) en
claro y oscuro.

---

## Bloque D — Retiro de BEM + cierre CO-38

- **D1 · Retirar de `index.css`** (en orden, re-grep antes de cada borrado para confirmar 0
  refs en `src/`): bonus muertas (`pc-card*`, `pc-attr*`, `strat-*`, `ext-chip*`) + las que
  quedaron sin consumidor (`req-head*`, `req-layout`, `req-main`, `req-aside-rail`,
  `req-aside`, `rfield*`, `aoi-grid`/`aoi-card*`, `pc-list`, `req-foot*`). **Dejar
  `rsection*`** (público).
- **D2 · Limpiar comentarios** stale que nombran clases retiradas (`GenerationProgress.tsx`
  ref a `.req-foot`; `@media print` lista `.req-foot`).
- **D3 · `carry-over.md`:** marcar CO-38 como **cerrado salvo `rsection*`** (remanente:
  retirar al migrar el evaluador público); CO-38.1 sigue pendiente.
- **D4 · `notas.md`** de la fase (decisiones, remanente, gotchas de paridad).

**Gate D (final):** `pnpm exec tsc -b --force` · `pnpm build` · story tests · smoke de
**ambas** pantallas en claro+oscuro · `docker compose up --build -d` para que el usuario lo
vea en vivo.

---

## Archivos tocados (estimado)

**Nuevos:** `components/FormShell.tsx`, `components/FormHead.tsx`, `components/FormReceipt.tsx`,
`components/FormDrawer.tsx`, `components/FormSection.tsx` (movido), stories asociadas;
`pages/Evaluadores/parts/{ModoStep,PlotStep,CharactersStep,GeneroStep,AoisStep,OrderDrawerBody}.tsx`.

**Editados:** `components/FormAside.tsx`, `components/index.ts`,
`pages/Requerimiento/index.tsx`, los 5 parts de Requerimiento (import de FormSection),
`pages/Evaluadores/index.tsx`, `locales/{es,en}.json`, `index.css`,
`components/GenerationProgress.tsx` (comentario), `docs/process/carry-over.md`.

**Borrado:** `pages/Requerimiento/parts/FormSection.tsx` (movido a components).

## Riesgos y mitigaciones

- **Romper Requerimiento al extraer el shell** → B2 exige paridad visual exacta + smoke.
- **Borrar una clase aún usada** → cada borrado precedido de `grep -rn <clase> frontend/src`.
- **`tone="footer"` de `GenerationProgress` dentro del drawer claro** → ya se usa así en
  Requerimiento (validar contraste al smoke; no es nuevo).
- **Drift de stories** → correr el suite de storybook en cada gate.

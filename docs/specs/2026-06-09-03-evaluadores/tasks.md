# TASKS — Evaluadores (rediseño v2, fase 3)

> Plan: `./plan.md` · Rama: `feat/rediseno-v2/03-evaluadores`
> Convención: cada bloque cierra con su gate. El paquete SDD (spec+plan+tasks) va en **un**
> commit; los bloques A–D en commits propios.

---

## Bloque A — Shell compartido (componentes Tailwind)

- [x] **A1** — Migrar el wrapper de `components/FormAside.tsx` de BEM (`req-aside-rail`/
      `req-aside`) a Tailwind (rail `flex min-h-0 flex-col border-r border-ink bg-bg-sunk
      max-lg:hidden`; aside `sticky top-5 min-h-0 w-full flex-auto self-stretch overflow-x-hidden
      overflow-y-auto p-[clamp(16px,4vw,32px)] [max-height:calc(100dvh-2.5rem)]`).
- [x] **A2** — Crear `components/FormShell.tsx` (`{ aside, children }`) con el grid
      `lg:grid-cols-[240px_minmax(0,1fr)]` + `border-y border-ink` + main `min-w-0 p-[clamp(...)]`.
- [x] **A3** — Mover `FormSection` a `components/FormSection.tsx`; actualizar imports en los 5
      parts de Requerimiento (`ConfigStep`/`PlotStep`/`CharactersStep`/`FormaStep`/`AoisStep`);
      borrar `pages/Requerimiento/parts/FormSection.tsx`.
- [x] **A4** — Crear `components/FormHead.tsx` (`{ eyebrow, title, sub, stamp }`) con el markup
      Tailwind equivalente a `req-head*` (barra accent `after:`, eyebrow `before:` hairline,
      título `[&_em]:text-accent-ink`, stamp mono+Fraunces).
- [x] **A5** — Crear `components/FormReceipt.tsx` (`{ orderNum, summaryLabel, viewLabel,
      expanded, onClick }`) extrayendo el botón-recibo sticky de Requerimiento.
- [x] **A6** — Crear `components/FormDrawer.tsx` (`{ open, onOpenChange, title, liveLabel,
      descLabel, locked, children, footer }`) extrayendo el `Sheet` del review.
- [x] **A7** — Exportar los nuevos en `components/index.ts`.
- [x] **A8** — Stories: `FormHead.stories.tsx`, `FormReceipt.stories.tsx` (claro/oscuro);
      `FormShell`/`FormDrawer` opcional.
- [x] **Gate A** — `pnpm exec tsc -b --force` · `pnpm build` · story tests verdes.

## Bloque B — Requerimiento usa el shell (paridad visual)

- [x] **B1** — Reescribir `pages/Requerimiento/index.tsx`: `req-head`→`FormHead`,
      `req-layout`/`req-main`→`FormShell`, recibo inline→`FormReceipt`, `Sheet` inline→
      `FormDrawer` (con su footer progress|back/confirm y `OrderDrawerBody`).
- [x] **B2** — Smoke de paridad Requerimiento (claro+oscuro): head, aside sticky, secciones,
      recibo, drawer abre/cierra/escape bloqueado al generar, generar→navega. Visual idéntico.
- [x] **Gate B** — tsc + build + smoke sin regresión.

## Bloque C — Evaluadores migrado

- [x] **C1** — `pages/Evaluadores/parts/ModoStep.tsx` (`FormSection` + `SegmentedToggle` 3/4 +
      desc de modo).
- [x] **C2** — `pages/Evaluadores/parts/PlotStep.tsx` (`PresetSwitcher` + `Field` textarea +
      contador Tailwind).
- [x] **C3** — `pages/Evaluadores/parts/CharactersStep.tsx` (`<ul grid list-none gap-2 p-0>` +
      `CharacterBlock` + botón agregar Tailwind).
- [x] **C4** — `pages/Evaluadores/parts/GeneroStep.tsx` (grid 2-col responsive: género +
      `SelectDropdown` arco).
- [x] **C5** — `pages/Evaluadores/parts/AoisStep.tsx` (grid Tailwind patrón Requerimiento).
- [x] **C6** — `pages/Evaluadores/parts/OrderDrawerBody.tsx` (resumen: modo, género, arco,
      trama, personajes, AOIs).
- [x] **C7** — Reescribir `pages/Evaluadores/index.tsx`: `FormHead` + `FormShell` + parts +
      `FormReceipt` + `FormDrawer`; quitar `<form>`/`handleSubmit`; `handleReviewClick` +
      `handleConfirmGenerate` (patrón Requerimiento). Preservar bootstrap, restore-from-eval,
      contadores, validación por modo, 401, errores. Sin tocar payload/schema.
- [x] **C8** — i18n: agregar `ev.receipt.*`, `ev.drawer.*`, `ev.preview.*` (es+en); quitar
      `ev.footer.*` huérfanas (conservar las que el drawer/progress usen).
- [x] **Gate C** — tsc + build + smoke completo Evaluadores (presets, editar, validar modo 4
      sin chars / AOIs vacías, recibo→drawer→generar→navega, restore-from-eval) claro+oscuro.

## Bloque D — Retiro de BEM + cierre CO-38

- [x] **D1** — Retirar de `index.css` (re-grep 0 refs antes de cada borrado): muertas
      (`pc-card*`, `pc-attr*`, `strat-*`, `ext-chip*`) + sin consumidor (`req-head*`,
      `req-layout`, `req-main`, `req-aside-rail`, `req-aside`, `rfield*`, `aoi-grid`/`aoi-card*`,
      `pc-list`, `req-foot*`). **Conservar `rsection*`.**
- [x] **D2** — Limpiar comentarios stale (`GenerationProgress.tsx` ref `.req-foot`;
      `@media print` lista `.req-foot`).
- [x] **D3** — `carry-over.md`: CO-38 → cerrado salvo `rsection*` (remanente: evaluador
      público). CO-38.1 sigue.
- [x] **D4** — `notas.md` de la fase (decisiones, remanente, gotchas de paridad).
- [x] **Gate D (final)** — `pnpm exec tsc -b --force` · `pnpm build` · story tests · smoke de
      ambas pantallas claro+oscuro · `docker compose up --build -d`.

---

## Definición de hecho (DoD)

- Evaluadores en tokens v2, visualmente consistente con Requerimiento (gemelos), claro+oscuro.
- Cero BEM crudo de form en el JSX de Evaluadores (salvo lo compartido vía componentes).
- `index.css` sin las clases retiradas; `grep` confirma 0 refs de cada una.
- Requerimiento sin regresión visual ni funcional.
- Flujo de Evaluadores intacto (payload/schema sin cambios).
- Gates verdes; CO-38 actualizado; i18n sin huérfanas.

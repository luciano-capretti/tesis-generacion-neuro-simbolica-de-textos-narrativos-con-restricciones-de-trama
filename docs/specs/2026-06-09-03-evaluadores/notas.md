# NOTAS — Evaluadores (rediseño v2, fase 3)

Notas de implementación, hallazgos y decisiones tomadas durante el IMPLEMENT.

## Resultado

`/evaluadores` migrado al sistema v2, gemelo consistente de `/requerimiento`. Se extrajo el
**shell de formulario compartido** y se cerró **CO-38 por completo**.

## Componentes compartidos extraídos (bloque A)

- `components/FormShell.tsx` — grid `[aside | main]` (ex `req-layout`/`req-main`).
- `components/FormHead.tsx` — cabecera editorial (ex `req-head*`).
- `components/FormReceipt.tsx` — recibo sticky (ex inline de Requerimiento).
- `components/FormDrawer.tsx` — `Sheet` de revisión (ex inline de Requerimiento).
- `components/FormSection.tsx` — movido desde `pages/Requerimiento/parts/` (ex `rsection*`).
- `components/FormAside.tsx` — wrapper migrado de `req-aside-rail`/`req-aside` a Tailwind.

Requerimiento (bloque B) pasó a consumirlos sin cambio visual (verificado claro+oscuro).
Evaluadores (bloque C) los consume + 6 parts nuevos en `pages/Evaluadores/parts/`.

## Cambio de UX en Evaluadores

Antes: barra inferior oscura (`req-foot`) con un botón "Generar" de un click.
Ahora: **recibo sticky + drawer de revisión** (igual que Requerimiento). El generar dejó de
usar `<form onSubmit>`/`form.handleSubmit`: la validación corre en el click del recibo
(`handleReviewClick`) y la generación en el botón del drawer (`handleConfirmGenerate`).
Payload/schema/navegación diferida intactos.

## Hallazgo importante — CO-38 cierra entero (no quedó remanente `rsection`)

El SPEC/PLAN asumían que `rsection*` no se podía retirar porque `EvaluatorApp.tsx` (evaluador
público, fuera de alcance) la usaba. Al re-grepear con precisión, los 3 matches de `rsection`
en el público + `useActiveSection.ts` eran el **substring `IntersectionObserver`**, no la
clase. Ningún archivo usa la clase `rsection`. Por eso se retiró también `rsection*` y **CO-38
quedó cerrado por completo**, sin esperar a migrar el evaluador público.

## Retiro de `index.css` (bloque D, grep-gated)

Retirados (0 referencias reales confirmadas): `req-head*`, `req-layout`, `req-main`,
`req-aside-rail`, `req-aside`, `rsection*`, `rfield*`, `aoi-grid`/`aoi-card*`,
`pc-list`/`pc-card*`/`pc-attr*`, `req-foot*`, y de yapa los ya muertos `strat-grid`/
`strat-card*` y `ext-chip*`. Comentarios stale limpiados (`:root` ref a `.pc-attr__bar`/
`.pc-card`; `@media print` ref a `.req-foot`; `GenerationProgress.tsx` ref a `.req-foot`).

## Carry-over generado

- **CO-39** — `GenerationProgress tone="footer"` usa texto `--paper` (claro) sobre el pie
  **claro** del drawer → bajo contraste en el estado "generando". Latente desde la fase 2
  (Requerimiento ya lo usa así). No se arregló acá para no re-tocar Requerimiento ya mergeado.
- **CO-38.1** — sigue pendiente (stepper horizontal del aside en mobile).

## i18n

Nuevas keys (es+en): `ev.receipt.{view,summary}`, `ev.drawer.{title,live,desc}`,
`ev.preview.{mode,genre,arc,plot,chars,aois,noName,protagonist,secondary,emDash}`,
`ev.footer.backEdit`. Quitadas (huérfanas tras sacar `req-foot`): `ev.footer.hintBold`,
`ev.footer.hintRest`.

## Verificación

`tsc -b --force` + `pnpm build` limpios por bloque; 98 story tests verdes; smoke de
Requerimiento (paridad) y Evaluadores (render, recibo, drawer con resumen, validación) en
claro y oscuro contra el docker buildeado. No se disparó generación real (LLM); el confirmar-
generar está cableado igual que Requerimiento.

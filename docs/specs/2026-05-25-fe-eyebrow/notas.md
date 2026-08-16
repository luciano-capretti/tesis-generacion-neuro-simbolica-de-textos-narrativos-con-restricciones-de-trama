# Notas de implementación

## El survey sub-contó: se migraron 12 `<p>`, no 9

El relevo del SPECIFY dio 9 kickers `<p>`. Durante IMPLEMENT, un grep de las hairlines (`<span aria-hidden …h-px w-[678]…>`) destapó **3 eyebrows `<p>` más** que el survey había omitido:

- `pages/Evaluacion.tsx:384` (`eval.gridEyebrow`) y `:428` (`eval.emptyEyebrow`).
- `pages/MisGeneraciones/Detail.tsx:1216` (`revisions.timeline.eyebrow`).

**Por qué se escaparon:** los de Evaluacion usan `style={{ fontFamily: "var(--font-mono)" }}` en vez de la clase `font-mono`, así que el grep del survey (basado en la clase) no los vio; y `MisGeneraciones/Detail.tsx` no se escaneó a fondo. Total migrado: **12 kickers `<p>`**.

**Bonus DS:** al migrar los 2 de Evaluacion se eliminó el `style={{ fontFamily }}` inline (el DS desaconseja `style={{}}`); ahora el `font-mono` viene de la clase del componente. Visual idéntico.

## Diferidos (no son kickers `<p>` migrables sin polimorfismo)

- `components/form/RubricaForm.tsx:58,65` — 2 `<span>` inline (número "0{index}" + label) dentro de un flex header. No son kickers de sección (Q2 del spec).
- `pages/MisGeneraciones/Detail.tsx:1040` — `bookTitleLabel` es un `<label htmlFor="gen-book-title">` estilizado como eyebrow. `Eyebrow` renderiza `<p>` y no puede portar la semántica `htmlFor` de un label. Mismo principio que Q2: lo que exige polimorfismo (`asChild`) se difiere. Si en el futuro `Eyebrow` gana `asChild`, se migra.

## Barrido completo del patrón (review "completar acá")

Tras el review del usuario se barrieron **todas** las ocurrencias de `tracking-[0.18em|0.22em]` (57 en 24 archivos), clasificando cada una. **Total migrado: 20 kickers `<p>`** (los 12 de IMPLEMENT + 8 más):

- `pages/admin/UserDetail.tsx:68` (`userDetailEyebrow`).
- `pages/Documentacion/parts/Callout.tsx:14` (label del callout).
- `components/ContributionHeatmap.tsx:82,95` (overline del widget, `heatmap.title`).
- `components/misGeneraciones/RevisionDiff.tsx:60,91,128` (`initialEyebrow`/`metaChanges`/`bodyEyebrow`).
- `components/evaluacion/EvaluatedCoversGrid.tsx:87` (`hoverEvaluation`; el bullet-dot queda como child, no como `rule`).

### NO migrados — y por qué (no son kickers)

- **Headings estilados mono** (son el título en sí, no un overline encima; `<h2>`/`<h3>`/`<CardTitle>`): `admin/StoryDetail.tsx:69,258,306,339,359,398`; `admin/UserDetail.tsx:159,187`; `EvaluatorApp.tsx:1185`.
- **Ornamentos / dividers** de la maqueta editorial del evaluador (`§`, rules `bg-line`, folio rail): `EvaluatorApp.tsx:171,191,371,416,524,559,634,839` (+ las hairlines `h-px w-8 bg-line` 321/499/625/944/946/1055/1057).
- **Dev bars**: `EvaluatorApp.tsx:1092,1122`.
- **Botones** (className de `Button`): `EvaluatorApp.tsx:694,1431,1440`; `ui/button.tsx:33` (variante `editorial-ghost`).
- **Nav / footers / TOC**: `Documentacion/index.tsx:76` (link), `:124` (footer), `:33` (índice TOC, `text-[12px]` fuera de la escala sm/md); `admin/Dashboard/index.tsx:220` (footer), `:191` (label de tabs).
- **Filas de header de tabla**: `admin/Dashboard/parts/EndpointsTab.tsx:36`, `StoriesTab.tsx:127`.
- **Captions/labels chicos o posicionados** (no son taglines de sección): `Colophon.tsx:46` (firma del pie), `AsideBookStack.tsx:65` (`8.5px` posicionado), `RouteErrorBoundary.tsx:60` (`11px`, one-off), `EvaluatedCoversGrid.tsx:227` (`7.5px` micro-caption), `misGeneraciones/HistoryTimeline.tsx:54` (label de ítem de lista vía `cn`), book covers `story-book/BookCover.tsx:38,89` + `BookBackCover.tsx:99,105` (decorativo).
- **Selectores CSS** (estilan un hijo, no un elemento propio): `CommandPalette.tsx:150,202,231` (`[&_[cmdk-group-heading]]`).
- `Acceso.tsx:71`: badge posicionado (border+bg).

### Diferidos por requerir polimorfismo (`asChild`)

- `components/form/RubricaForm.tsx:58,65` — 2 `<span>` inline (número + label) dentro de un flex header.
- `pages/MisGeneraciones/Detail.tsx:1043` — `bookTitleLabel`, un `<label htmlFor>`; `Eyebrow` renderiza `<p>` y no puede portar la semántica `htmlFor`.

Si en el futuro `Eyebrow` gana `asChild` (Slot), estos 3 se migran. **Carry-over candidato.**

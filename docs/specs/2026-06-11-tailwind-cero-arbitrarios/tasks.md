# Tasks — Limpieza de Tailwind (cero arbitrary values)

Entrega incremental por tandas (PRs chicos). Cada PR: migrar → `pnpm lint:tw:update`
(achica baseline) → `pnpm build` → verificación visual → commit.

## Workflow de ramas (umbrella)

`refactor/tailwind-cero-arbitrarios` es la **rama umbrella** (sale de `main`,
contiene PR1/fundación en su base). Cada tanda siguiente:

1. Branchea **desde la umbrella**: `git checkout refactor/tailwind-cero-arbitrarios && git checkout -b refactor/tailwind-cero-arbitrarios-<tanda>`.
2. Abre PR **apuntando a la umbrella** (base = `refactor/tailwind-cero-arbitrarios`, no `main`).
3. Se mergea a la umbrella tras review.

Cuando todas las tandas estén mergeadas y el baseline llegue a 0, se abre el PR
final **umbrella → `main`**.

## PR1 — Fundación (esta rama: `refactor/tailwind-cero-arbitrarios-fundacion`)

- [x] Mover `--shadow-sm/md/lg` a `@theme`; agregar `--tracking-caps/eyebrow`.
- [x] Guardrail `scripts/lint-tailwind-arbitrary.mjs` + baseline (1194 tolerados).
- [x] Wire a `package.json` (`lint`, `lint:tw`, `lint:tw:update`).
- [x] Actualizar `DESIGN.md` (mapeo + política + guardrail).
- [x] Spec SDD.
- [ ] Verificar `pnpm build` + `pnpm lint` + smoke visual.

**Acceptance**: build verde, guardrail pasa en paridad y falla ante arbitrario
nuevo, utilities `shadow-*`/`tracking-caps`/`rounded-*` generan correctamente.

## PR2 — Barrido de color (cross-repo, bajo riesgo)

- [x] `[var(--token-color)]` → utility (`text-ink-mute`, `bg-card`, `bg-danger`,
      `text-bg`, `bg-surface-raised`...). 87 ocurrencias, baseline 1011→951.
- [x] Overlays oklch **negro/blanco puro** → `black/white` + opacity modifier
      (`bg-black/18`, `text-white/82`). Idéntico (color-mix de black/white ≡ alpha).
- [x] Verificación: utilities presentes en el CSS buildeado; build + lint verdes.

### Diferido de PR2 (a sub-tandas)

- [x] **PR14 — `color-mix` → opacity modifier**: `bg-[color-mix(in_oklch,var(--color-X)_N%,transparent)]`
      → `bg-X/N` (12 ocurrencias en MyGenerationsToolbar, RevisionDiff, y los tabs del
      Dashboard: ActivityTab, EndpointsTab, StatCard, FailureRate, EvaluatorTimes).
      `danger/12·16·22`, `success/12·22`, `mark/35`, `accent-cool/14`. El modifier de v4
      emite `color-mix(in oklab, var(--color-X) N%, transparent)` ≡ el arbitrario (oklab↔oklch
      sobre transparent es imperceptible; el `var(--color-X)` resuelve al valor dark igual →
      tema intacto). Baseline 439→427. **Diferido**: los 2 de EvaluatorApp mezclan sobre
      `var(--bg)` (no transparent) con `var(--accent)` → no es opacity simple + toca CO-45.
- [ ] `[color:oklch(1_0_0_/_a)]` (arbitrary property, ~18) → `text-white/black` o token.
- [ ] Overlays oklch **con color** (ej. `oklch(0.58_0.12_40_/.2)`) → decidir token
      (`accent/20`?) — no es negro/blanco, requiere criterio.
- [ ] Literales oklch tipo "paper" (`oklch(0.98_0.015_85)`, `oklch(0.22_0.03_55)`)
      → necesitan token semántico nuevo en `@theme`.
- [~] Vars page-specific → @theme tokens. **Hecho**: `--book-*`/`--note-*`/`--leaf-*`
      (PR17), `--score-final-*` + `--focus` (PR19). **Pendiente**: `--diff-*` (casi todo
      en `style={{}}` inline → va con el barrido de `style` del PR-final; solo 1 className
      `decoration-[var(--diff-del-strike)]`), `--doc-mode-num`, `--cover-*`/`--spine-*`
      (dinámicos por card, se quedan inline), `--mark-bg`, `--focus-cool` (sin consumidor JSX).
- [ ] 6 overlays oklch negro/blanco puro del cluster **book-cover**
      (`EvaluatedCoversGrid`, `BookCover`, `BookBackCover`, `HardcoverFrame`) →
      van con la sub-tanda cohesiva de book-cover (conviven con `[color:oklch]` y
      `shadow-[…]` fuera de scope). Nota: mi codemod los saltó por un bug de punto
      flotante (`0.55*100 != 55` exacto); migrar a mano o con redondeo.

### Bug encontrado (carry-over, NO de esta tanda)

- [~] `var(--bg)` **no está definido** como token. **Parcialmente cerrado en PR17**:
      `ring-offset-[var(--bg)]` de BookSpine + EvaluatedCoversGrid → `ring-offset-bg`
      (= `var(--color-bg)`, el token real). Era la misma línea que tocaba el refactor
      (arbitrary→utility), así que se resolvió de paso. **Pendiente**: `bg-[var(--bg)]`
      en HistoryTimeline (decidir `bg-bg`) — fuera del cluster book-cover.

## PR3 — Radius + sombras (cross-repo, bajo riesgo)

- [x] **Radius match-exacto + var()** → token: `rounded-[10px]`→`rounded-md`,
      `[6px]`→`rounded-sm`, `[14px]`→`rounded-lg`, `[3px]`→`rounded-xs` (+ variantes
      `rounded-t-`/`rounded-r-`), y `rounded-[var(--radius-md/sm)]`→`rounded-md/sm`.
- [x] **Shadow `var(--shadow-sm/md/lg/inset)`** → `shadow-sm/md/lg/inset`. Se movió
      `--shadow-inset` de `:root` a `@theme` para que genere la utility (dark
      override intacto).
- [x] 51 ocurrencias, baseline 950→906. Verificado: utilities en CSS buildeado
      (`.shadow-inset`, `.rounded-*`), build + lint verdes, cero cambio visual.
- [x] **Radius off-scale → snap a escala** (decisión del humano: "la escala gana",
      micro cambio visual): `2px`/`4px`→`rounded-xs`, `8px`→`rounded-sm`,
      `12px`→`rounded-md`, `16px`→`rounded-lg` (+ variantes `-t`/`-r`). 27
      ocurrencias, baseline 906→885. **Excepción** (se dejan): `1px`/`1.5px`
      (hairlines, snap a 3px se nota) y el multi-corner `[4px_8px_8px_4px]`.

### Diferido de PR3 (a sub-tandas)
- [x] **PR16 — Sombras bespoke REPETIDAS → token `@theme`**: las que se repiten
      (DRY claro, zero-visual). `shadow-[0_12px_32px_oklch(0.2_0.02_75_/_0.14)]` (×5:
      ExportMenu, MyGenerationsToolbar, MonthPicker, SelectDropdown, Detail) →
      **`--shadow-popover`** (sin override dark, matchea el uso previo sin variante).
      `shadow-[var(--shadow-focus-warm),var(--shadow-inset)]` (×2: Field/controls,
      Field/Field) → **`--shadow-input-focus`** (compone tokens existentes, sigue sus
      overrides dark). Baseline 427→420. Verificado en el bundle: ambas utilities generan
      con el valor exacto.
- [~] **Sombras bespoke → escala de elevación**. **Hecho (PR20)**: las *drop shadows*
      reusables como **superficie de elevación** → tokens semánticos `@theme` (sin override
      dark, valor exacto = zero-visual): `--shadow-card` (EvaluatedCoversGrid),
      `--shadow-tooltip` (BookSpine), `--shadow-modal` (UnsavedChangesModal), `--shadow-overlay`
      (CommandPalette), `--shadow-shelf` (LibraryEmpty + ShelfSkeleton, DRY ×2). Baseline 218→212.
      **Pendiente (NO son elevación → allowlist del PR-final, no se tokenizan)**: las `inset`
      (bevel/material 3D de tapas/lomos/stamp en BookSpine, ShelfSkeleton, EvaluatedCoversGrid,
      HardcoverFrame, BookCover, BookBackCover, Shelf, HomeLibrary), las `var()`-glow/line
      (Header `0_1px_0_var(--color-line)`, TopProgressBar `0_0_8px_var(--accent)`, FormAside
      `inset…3px_var(--color-accent)`), y las decorativas chicas 1-off (PreviewCard tape/marginalia,
      LibraryEmpty tape/post-it, Acceso specimen, HomeLibrary plank, StoryMarksPreview +
      CharacterBlock annotation popovers — candidatas a unificar en `--shadow-annotation` si se
      acepta micro-cambio).
- [ ] Sombras con color-var bespoke (`shadow-[inset_0_0_0_3px_var(--color-accent)]`,
      `shadow-[0_1px_0_var(--color-line)]`, `shadow-[0_0_8px_var(--accent)]`).

## PR4 — Top densidad (parte 1)

- [x] `pages/EvaluatorApp.tsx` + `pages/MisGeneraciones/Detail.tsx`: tipografía →
      escala estándar (decisión del humano "snap a escala", **cambio visual** en el
      evaluador público: sub-12px→`text-xs`, tracking 0.16–0.34em→`caps`/`eyebrow`,
      leading del hero→`none`, etc.). Spacing/size/pos en grilla 4px exacta →
      utilities numéricas v4 (`max-w-[920px]`→`max-w-230`, `w-[200px]`→`w-50`,
      `left-[14px]`→`left-3.5`, cero cambio visual). ~120 ocurrencias, baseline
      885→815. Build + lint verdes; utilities numéricas verificadas en el CSS.

### Diferido de PR4 (otras categorías/tandas)

- [ ] Off-grid: `w-[3px]`, `inset-[5px]`, `inset-[2.5px]`, `z-[1]` (1 uso,
      stacking — no snapeo para no arriesgar orden), `ring-[3px]`, `decoration-[3px]`.
- [ ] Color en estos archivos: `text-[oklch(0.98_0.015_85...)]` (paper-ish),
      `border-[oklch]`, `bg-[color-mix(...)]`, `ring-[oklch]`, `decoration-[var(--diff-*)]`
      → sub-tandas de color.
- [ ] `shadow-[0_..._oklch]` (bespoke) y `transition-[width/filter/fill]` → PR de
      sombras bespoke / motion.

## PR5 — Top densidad (parte 2)

- [x] `pages/admin/Dashboard/**`: tracking 0.08–0.22em → `widest`/`caps`/`eyebrow`,
      leading `0.98`→`none` / `1.5`→`normal`, y size/spacing en grilla 4px exacta →
      utilities numéricas (`h-[240px]`→`h-60`, `w-[200px]`→`w-50`, etc.). El
      Dashboard **ya no tenía `text-[Npx]`** (rediseño v2 ya usó la escala). 37
      ocurrencias, baseline 815→787. Build + lint verdes; utilities en CSS.
- [x] Half-steps grandes cerrados (review): verificado que v4 **sí** genera
      `w-22.5`/`w-32.5`/`w-37.5`/`py-1.75` (`calc(--spacing*N)`) → `w-[90/130/150px]`
      y `py-[7px]` migrados. Dashboard sin spacing/size arbitrario. Baseline 787→781.

## PR6+ — Resto (sub-dividido por cluster cohesivo)

- [x] **PR6 — Flujo del evaluador**: `pages/Evaluacion.tsx` + `components/evaluator/*`
      (completan la pantalla del evaluador de PR4). Tipografía→escala
      (eyebrows mono→`text-xxs`), spacing even-px→grilla 4px (incl. half-steps
      `w-4.5`/`max-w-82.5`, v4 los genera). 76 ocurrencias, baseline 781→721.
      Remanente: odd-px (`pt-[3px]`, `mt-[7px]`...), `ring-[3px]`, `border-[1.5px]`.
- [x] **PR17 — Book-cover cluster** (dedicado, review visual): `BookCover`,
      `BookBackCover`, `HardcoverFrame`, `BookLeaf`, `BookFinPage`, `BookToolbar`,
      `BookSpine`, `Shelf`, `ShelfSkeleton`, `LibraryEmpty`, `HomeLibrary`,
      `EvaluatedCoversGrid`, `PreviewCard`. **Tokens nuevos en `@theme`**: paleta de
      tapa `--color-book-{paper,foil,ink}`, paleta de papel de página
      `--color-leaf-{hi,lo,ink,mute,accent}` (movida del scope `.storybook-stage`,
      claras en ambos themes), post-it `--color-note-{fg,tape,quote}` (promovidas de
      `:root` con su override dark, las consume PreviewCard), micro-tipografía decorativa
      `--text-micro/mini` (8/10px, **exentas del piso a11y**, solo miniaturas aria-hidden:
      lomos del estante, mini-tapas del grid) y `--tracking-book` (0.3em letterpress).
      Mapeo: oklch crema/oro/oscuro→`text/bg/border-book-*`; blanco/negro→`text-white/N`·
      `bg-black/N`; tracking em→familia letterpress (`caps`/`eyebrow`/`book`) + escala
      (`wider`/`widest`), ≤0.04em; tipografía/spacing→escala (half-steps exactos
      `size-6.5`/`w-13.5`/`min-h-85`, v4 los genera). **Cierra CO-45**: `ring-offset-[var(--bg)]`
      (var inexistente) → `ring-offset-bg` (token real) en BookSpine + EvaluatedCoversGrid.
      Baseline 400→253 (−147). Build + lint verdes; utilities + overrides dark verificados
      en el bundle. **Dejados legítimos** (a allowlist en PR-final): insets/text-shadow
      bespoke (escala de elevación), `clamp()`/`calc()`/`ch`/`%`/`columns-[260px]`,
      `[writing-mode]`/`[transform:…]` (sistema propio sobre `transform` + reset
      motion-reduce), em-based (`py-[0.12em]`, drop-cap), micro-ticks `h-[7px]_w-[3px]`,
      `border-[1.5px]`, `rounded-[1px]`, `z-[N]` stacking, motion (`duration-[…ms]`/
      `ease-[cubic-bezier]`), gradientes/`style={{}}` dinámicos por `--cover-bg`/`--spine-*`,
      y los magic numbers `text-[15.5px]`/`leading-[1.78]` de BookLeaf (calibrados contra
      el budget `PAGE_CHARS` de splitIntoPages). **Diferido**: `AccesoSpecimen` (otra
      pantalla, viene de PR8) — va con su tanda (→ PR18).
- [x] **PR18 — AccesoSpecimen** (`pages/Acceso.tsx`): la miniatura tipo book-cover que
      quedó diferida de PR8 (hero `welcome.*` + figure `acceso-specimen` aria-hidden).
      Los colores **ya eran tokens** `--color-acceso-*` (de PR8) → esta tanda fue solo
      tipografía/spacing. Hero (texto real) → escala estándar (`text-[15.5/14.5px]`→
      `base`/`sm`, `leading-[0.98/1.55]`→`none`/`normal`, `tracking-[-0.028em]`→`tight`).
      Specimen (aria-hidden decorativo) → micro-tipografía sub-12px `text-[9/9.5/10.5/11px]`
      →`text-mini` (10px, token decorativo del cluster book-cover), `text-[12.5px]`→`text-xs`,
      `text-[18/22px]`→`text-lg`/`text-2xl`, tracking eyebrows→`caps`/`eyebrow`, spacing exacto
      (`max-w-[360px]`→`max-w-90`, `min-w-[28px]`→`min-w-7`, `-top-[10px]`→`-top-2.5`,
      `px-[10px]`→`px-2.5`, `py-[6px]`→`py-1.5`, `py-[1px]`→`py-px`, `gap-[2px]`→`gap-0.5`,
      `w-[4px]`→`w-1`, barra `h-[11px]`→`h-2.5`). 29→3 arbitrarios, baseline 253→227 (−26).
      **Dejados legítimos**: `shadow-[0_18px_40px_oklch…]` (sombra bespoke del card,
      escala de elevación PR-final), `rounded-[1px]` (hairline sin token), `z-[1]` (stacking),
      `clamp()`/`ch` (hero responsive). Build + lint verdes.
- [x] **PR19 — Tokens de color themeados**: promoción de vars page-specific con override
      dark a `@theme` (mismo patrón que `--note-*`/`--leaf-*` de PR17), todo zero-visual.
      (1) `--score-final-{bg,fg,border}` (card del score final de `/evaluacion`: ink→
      surface-raised+borde en dark) → `--color-score-final-*`, migra Evaluacion
      (`bg/text/border-[var(--score-final-*)]`→utilities). (2) `--focus` (anillo warm,
      con override dark .35→.45) → `--color-focus`, migra `ring-[var(--focus)]`→`ring-focus`
      en ExportMenu + Evaluacion. (3) EvaluatorApp `.acceso-left`: el cream
      `oklch(0.98 0.015 85)` ×6 = `--color-acceso-paper` exacto → `text-acceso-paper`
      (+`/78·82·92`, opacity modifier ≡ alpha original). Sin consumidores CSS de las vars
      renombradas (verificado). Baseline 227→218 (−9). Build + lint verdes; utilities +
      overrides dark verificados en el bundle. **Dejados**: EvaluatorApp `text-[oklch(0.92_0.03_60)]`
      (muted single-use), `border-[oklch(0.97_0.012_75/0.18)]` (warm off-white single-use),
      `bg-[color-mix(…var(--accent)…var(--bg))]` ×2 (mezcla sobre `--bg` inexistente → CO-45,
      no es opacity simple); `--diff-*` (inline `style`, va al barrido de `style` del PR-final).
- [x] **PR7 — Documentación**: `Documentacion/index` + `parts/*`. Tipografía→escala
      (eyebrows mono→`text-xxs`), spacing even-px→grilla 4px (incl. `translate-y-0.5`,
      `max-w-90`, half-steps). 72 ocurrencias, baseline 721→655. Remanente: odd-px
      (`w-[5px]`, `h-[3px]`, `py-[11px]`, `h-[13px]`...), `rounded-[1px]`.
- [x] **PR8 — Auth/forms**: `Acceso.tsx` (forms + chrome), `CambiarContrasena.tsx`,
      `FormAside.tsx`. Tipografía→escala (`text-[13/14/14.5/15/18px]`/`text-[1.9rem]`
      →`text-sm/base/lg/3xl`, `leading-[1.05/1.5]`→`none/normal`, tracking eyebrows
      mono→`caps/eyebrow/widest/wider`, `tracking-[-0.02em]`→`tight`), spacing→escala
      **entera** (`max-w-[1120px]`→`max-w-280`, `max-w-[460px]`→`max-w-115`,
      `min-h-[280px]`→`min-h-70`; dots `h/w-[13px]`+`[11px]`→`size-3`, snap a paso
      entero + `size-*` cuando h==w, decisión del humano "entero no 2.75"). Baseline
      654→629. **Diferido a cluster delicado**: `AccesoSpecimen` (✓ cerrado en PR18) y
      en FormAside `shadow-[inset…]` bespoke, `after:text-[9px]` (✓ dentro de dot),
      `border-[1.5px]` (sin utility de 1.5px).
- [x] **PR9 — Home**: `Home.tsx` + `components/home/HomeBitacora.tsx` (partes
      limpias). Tipografía→escala (`leading-[0.95/1.15/1.55]`→`none/tight/normal`,
      `tracking-[-0.025/-0.015/-0.01em]`→`tight`/`normal`, eyebrows mono
      `[0.2/0.18/0.14/0.12/0.06/0.04em]`→`eyebrow/caps/wider`), spacing→escala entera
      (`w-[72px]`→`w-18`, `h-[30px]`→`h-8`, `h-[5px]`/`gap-[5px]`→`h-1.5`/`gap-1.5`,
      `gap-[3px]`/`top-[3px]`→`gap-1`/`top-1`), `[font-style:italic]`→`italic` (folio
      §02). Baseline 629→609. **Diferido**: `HomeLibrary` + `library/*` (book-cover
      cluster); en Home las decoraciones em-based (`translate-y-[-0.18em]`, subrayado
      `after:*-[0.04/0.14em]`) y el `[font-style:italic]` enredado con `not-italic`
      del folio §01; en HomeBitacora `text-[8px]` (label de mini-barra) y
      `rounded-[1.5px]` (hairline, excepción de PR3).
- [x] **PR10 — Misc (barrido tipografía + spacing)**: `CommandPalette`,
      `GenerationProgress`, `RouteErrorBoundary`, `MisGeneraciones/index`,
      `misGeneraciones/{HistoryTimeline,RevisionDiff,StoryMarksPreview,MyGenerationsToolbar,MyGenerationListItem}`,
      `story/MarkBubble`. Tipografía→escala (sub-12px mono uppercase→`text-xxs`, resto
      sub-12→`text-xs`; `text-[13/14/15/16px]`/`text-[1.15/1.35rem]`→`sm/base/lg/xl`;
      leading/tracking→tokens), spacing→escala entera/half exacto (`max-w-[640px]`→
      `max-w-160`, `max-w-[560px]`→`max-w-140`, `w-[14rem]`→`w-56`, `max-h-[600px]`→
      `max-h-150`, `min-h-[180px]`→`min-h-45`, `min-w-[3.25/3.75rem]`→`min-w-13/15`,
      `max-h-[4/4.5rem]`→`max-h-16/18`; off-grid exacto `left-[14px]`→`left-3.5`,
      `left-[6px]`→`left-1.5`, `my-[1px]`→`my-px`; `h/w-[18px]`→`size-4.5`,
      `[16px]`→`size-4`, `[10px]`→`size-2.5`), `[text-decoration-line:line-through]`
      →`line-through`. Baseline 609→535 (−74). **Diferido** (transversales): color
      (`color-mix`/`oklch`/var `--mark/diff`/`color:inherit`), sombras bespoke, motion
      (`transition-[…]`/`animate-[…]`/`slide`/`zoom`), `z-[N]` stacking, `ring-[3px]`+
      `ring-[oklch]`, `underline-offset-[3px]`, bug CO-45 (`bg-[var(--bg)]` en
      HistoryTimeline). **Diferido a cluster delicado**: `PreviewCard` entero (post-it:
      var `--note-*` + transforms + `animate-[stamp-in…]` + sombras bespoke).
- [x] **PR11 — Flujo de formularios (tipografía + spacing)**: `FormHead`, `FormDrawer`,
      `FormSection`, `FormReview`, `FormReceipt`, `CharacterBlock`, `ModeCards`, `NoteBox`,
      `TemperatureDial`, `Requerimiento/parts/{PreviewPanel,ConfigStep,PlotStep,AoisStep}`,
      `Evaluadores/parts/{OrderDrawerBody,PlotStep,AoisStep,ModoStep}`. Mapeo determinista
      de tracking eyebrows (`[0.04/0.06em]`→`wider`, `[0.08/0.1em]`→`widest`,
      `[0.12/0.14em]`→`caps`, `[0.2em]`→`eyebrow`, `[-0.01em]`→`normal`, `[-0.022em]`→
      `tight`), leading (`[0.98]`→`none`, `[1.8]`→`relaxed`), `text-[13px]`→`text-sm`,
      spacing (`max-w-[52rem]`→`max-w-208`, `w-[460px]`→`w-115`, `w-[60px]`→`w-15`,
      `max-w-[220px]`→`max-w-55`). Baseline 535→495. **Diferido**: shadow bespoke
      (CharacterBlock), `tracking-[-2px]` (hack de glyph del drag-handle ⋮⋮, sin token),
      `content-['']` (pseudo legítimo ×5), `max-w-[92%]` (%), `border-l-[3px]` (border
      hairline), `[field-sizing:content]` (arbitrary property legítima), FP de ModoStep.
- [x] **PR12 — Componentes compartidos + layout (tipografía + spacing)**: `Eyebrow`
      (primitive), `layout/{Footer,Brand,UserMenu}`, `SideStats`, `SelectDropdown`,
      `ExportMenu`, `MonthPicker`, `UnsavedChangesModal`, `data/{MetricCard,DataTable}`,
      `story/StoryReader`, `FlowCard`, `SegmentedToggle`, `primitives/Field/controls`.
      Tipografía→escala (sub-12px mono uppercase→`text-xxs`, resto→`text-xs`; `text-[13/14px]`
      →`sm`, `[16px]`/`[1.25rem]`→`base`/`xl`, `[17/18px]`→`lg`, `[1.65rem]`→`2xl`),
      tracking eyebrows→tokens, leading (`[1.55]`→`normal`, `[1.7]`→`relaxed`), spacing
      (`max-w-[160px]`→`max-w-40`, `min-w-[240px]`→`min-w-60`, `w-[260px]`→`w-65`,
      `max-w-[12rem]`→`max-w-48`, `min-h-[96px]`→`min-h-24`). **`Eyebrow` primitive**:
      ambos `size` (10/10.5px) caían bajo el piso a11y → `text-xxs`. Como el variant
      quedaba no-op (review), se **eliminó el prop `size`** (`text-xxs` bakeado en la base
      de la cva) + sus 5 usos `size="sm"` (EvaluatedCoversGrid, Callout, GlossarySection,
      story, test) — API más limpia, zero-visual. `tracking` tight/wide→`caps`/`eyebrow`
      (preserva la distinción del variant). Test + story actualizados. Baseline 494→451 (−43).
      **Diferido**: shadows bespoke, motion (`transition-[…]`/`ease-[var]`/`duration-[var]`),
      `ring-[3px]`/`ring-[var/oklch]`, `z-[1]`, `clamp()`/`vh`/`ch`/`min()`.
- [x] **PR13 — Páginas de admin (tipografía + spacing)**: `admin/PairDetail`,
      `admin/StoryDetail`, `admin/_components/{Panel,TableToolbar}`, `admin/UserDetail`,
      `admin/EvaluatorBalance/parts/DimensionCard`, `ContributionHeatmap`. Tracking
      eyebrows mono→tokens (`[0.12/0.14em]`→`caps`, `[0.18/0.2em]`→`eyebrow`), leading
      (`[1.7/1.75]`→`relaxed`), `text-[10/12px]`→`text-xs`, spacing exacto
      (`max-w-[1100px]`→`max-w-275`, `min-w-[220px]`→`min-w-55`, `h-[200px]`→`h-50`,
      `size-[18px]`→`size-4.5`). Baseline 451→439. **Diferido**: `first-letter:leading-[0.8]`
      (drop-cap, no hay token de leading < 1), motion, color-mix de los Dashboard tabs.
- [x] **FP del guardrail** (cerrado en PR23/PR-final): los `[{ … }]` (array/objeto JS)
      se saltan vía `body.includes("{")`; las arbitrary properties legítimas
      (`[field-sizing:content]`, `content-['']`, `[transform:…]`…) entran al allowlist por
      categoría. No hizo falta parsear solo `className` — el chequeo de `{`/`}` + el
      allowlist alcanzan.
- [ ] `style={{}}` reducibles → clase.
- [x] **PR15 — Motion (transition-property → group utilities)**: `transition-[<props>]`
      → utility idiomática de Tailwind: `transition-[transform]`→`transition-transform`;
      sets de color (`[background,border-color,color]`, `[fill]`, `[background]`)→
      `transition-colors`; combos dentro del set default (`[filter]`, `[transform,color]`,
      `[…box-shadow…]`, `[transform,box-shadow…]`)→`transition`. 18 archivos (no book-cover).
      Baseline 427→407. **Zero-behavior (verificado en el bundle por review)**: en v4 el
      arbitrary `transition-[X]` ya emite el triple completo (property + `transition-duration:
      var(--tw-duration, var(--default-transition-duration))` = 150ms + ease default), igual
      que las named utilities. Donde había `duration-*` explícito → idéntico; los 2 elementos
      sin `duration` (heart de Detail, botón con `hover:brightness`) **tampoco cambian** —
      ya estaban en 150ms vía el default. **Diferido**: `transition-[width/height/
      font-size/stroke-dashoffset/padding…]` (sin group utility → allowlist en PR-final),
      `ease-[var(--ease-*)]`/`duration-[var(--dur-*)]` (`--ease-out` choca con el default
      de Tailwind y hay 22 usos de `ease-out` plano → no se puede subir a `@theme` con ese
      nombre; v4 no tiene namespace de duration), book-cover (BookSpine, LibraryEmpty,
      EvaluatedCoversGrid).

## PR21 — Motion / easing (tokenización)

- [x] **Easing → tokens `@theme`**: `--ease-smooth` (= `cubic-bezier(0.22,1,0.36,1)`, la
      misma curva que `--ease-out` de `:root` que consume el CSS crudo — nombre nuevo para
      no chocar con el default de Tailwind ni los usos planos de `ease-out`) y `--ease-spring`
      (movido de `:root`, sin consumidor CSS). Migra `ease-[var(--ease-out)]` (×7) +
      `ease-[cubic-bezier(0.22,1,0.36,1)]` (×3) → `ease-smooth`; `ease-[var(--ease-spring)]` →
      `ease-spring`. (EvaluatorTopbar, Field/controls+Field, sheet, tabs, StatCard,
      EvaluatedCoversGrid, BookSpine, SegmentedToggle.)
- [x] **Duration literales → bare**: `duration-[260ms]`→`duration-260`, `duration-[520ms]`→
      `duration-520` (v4 genera el bare = `.26s`/`.52s`, zero-visual, sin arbitrary).
- [x] Verificado en el bundle: `ease-smooth`/`ease-spring` resuelven a las curvas exactas;
      `duration-260/520` = `.26s/.52s`. Baseline 212→203 (−9). Build + lint verdes.
- [ ] **Diferido a allowlist del PR-final** (legítimos, no migrables sin inventar utility):
      `transition-[<prop>]` sin group utility (`width` ×7, `height`, `font-size`,
      `stroke-dashoffset`, y los multi-prop `[transform,width]`/`[transform,box-shadow,filter]`/
      `[transform,background-color]`/`[padding,border-color,background,box-shadow]`),
      `duration-[var(--dur-base/fast/slow)]` (referencian token del DS = justificado),
      `animate-[stamp-in_…]` (keyframe), `zoom-out-[0.96]`/`zoom-in-[0.98]`/`slide-*-[2%]`
      (arbitrarios de tailwindcss-animate).

## PR22 — Barrido final (últimos snaps exactos, zero-visual)

- [x] Migra solo lo **exacto/estándar** (sin quarter-steps, respetando el criterio
      zero-visual): `text-[14px]`→`text-sm` (RequireAdmin, RequireAuth); múltiplos exactos
      de 4 `max-w-[760/400/260/1920px]`→`max-w-190/100/65/480` y `min-h-[500px]`→`min-h-125`
      (PageShell + stories de CharacterBlock/FormAside/MarkBubble); `h-[2px]`→`h-0.5`
      (TopProgressBar); `[font-style:italic]`→`italic` (HomeLibrary §03). Baseline 203→194.
      Build + lint verdes; utilities `max-w-*` verificadas en el bundle (`calc(--spacing*N)`).
- [ ] **Diferido (decisión, NO zero-visual)**: `bg-[var(--bg)]` ×2 en HistoryTimeline →
      `bg-bg` cerraría **CO-45** pero es un **fix visible** (hoy `--bg` es inexistente →
      fondo transparente; el label/nodo del timeline no maskean la línea). Va con la decisión
      de CO-45, no en un barrido zero-visual.
- [ ] **Diferido (riesgo de orden CSS)**: `[font-style:italic]` en `Home.tsx:15` convive con
      `not-italic` (el arbitrary fuerza italic por orden); migrar a `italic` podría dejar que
      `not-italic` gane. Resolver junto al folio §01 (limpiar el `not-italic`).

## PR-final — Cerrar el guardrail (PR23) ✓

- [x] **Endgame decidido (con el humano): baseline ≈106, NO 0.** Forzar 0 requeriría
      allowlistear `shadow-[`/`oklch` en general (debilita el guardrail) o tokenizar ~50
      sombras/colores 1-off + usar quarter-steps en odd-px (over-engineering / contra "entero,
      no 2.75"). El guardrail cumple igual: falla ante todo arbitrario **nuevo** migrable.
- [x] **Fix del FP**: cuerpos `[{…}]` (objetos/arrays JS, tipos TS) ya no cuentan
      (`body.includes("{")` → skip). Cierra los ~9 false-positives de Detail/ModoStep/
      StoryReader.test/handlers/PreviewCard story.
- [x] **Exclusión de `*.stories.tsx`** (demos de Storybook, como `components/ui`).
- [x] **Allowlist por categoría** (no migrables → −79): arbitrary properties sin utility
      (`[transform/writing-mode/field-sizing/text-shadow/filter/mask/-webkit/…:]`,
      **`color`/`background`/`font-style` NO** — tienen utility), motion (`transition-[…]`,
      `animate-[…]`, `duration-[var(--dur-*)]`, `zoom-/slide-`),
      `grid-cols/rows-[…]`/`columns-[…]`/`content-[…]`, `z-[N]`, `deg/%/em` puros, `oklch(from …)`.
- [x] **Baseline regenerado 194→107** (irreducible: sombras bespoke, colores oklch 1-off,
      hairlines 1–1.5px, odd-px/magic, + el `[font-style:italic]` de Home §01). Pineado por
      `(archivo, token)`.
- [x] **Review (Finding 1)**: `font-style` salió de `NO_UTILITY_PROP` — sí tiene utility
      (`italic`), así que no se allowlistea; el caso de Home queda pineado en baseline (106→107)
      y se cierra el punto ciego para futuros `[font-style:…]`. **Finding 2** (`%` amplio,
      ej. `left-[50%]` migrable a fracción) aceptado como tradeoff (los `%` suelen ser
      genuinamente arbitrarios) — en el radar, no se cambió.
- [ ] **Guardrail a CI**: el humano decidió **no agregarlo hoy** → queda como carry-over.
      Corre en `pnpm lint` local (Node puro, sin `pnpm install`). Cuando se quiera, un job
      mínimo de GitHub Actions (`node scripts/lint-tailwind-arbitrary.mjs`) alcanza.
- [x] **Test negativo verificado**: inyectar `text-[13px]` nuevo → el guardrail lo flaggea y falla.
- [x] `DESIGN.md` actualizado (allowlist por categoría + "objetivo NO es 0").

## Carry-over candidatos (decidir al cierre)

- ~~Tokenizar easing~~ (hecho en PR21: `ease-smooth`/`ease-spring`). **Duration**: probado
  empíricamente agregar `--duration-{fast,base,slow}` a `@theme` (con `var(--dur-*)` y con
  literales `120/220/420ms`) → **NO genera utilities `duration-*`** en esta versión de
  Tailwind v4 (la clase queda muerta, sin CSS). Por eso los `duration-[var(--dur-*)]` se
  quedan **allowlisteados** (referencian token del DS). [corrige la nota previa "v4 no tiene
  namespace de duration" — el punto real es que `--duration-*` no produjo utility acá].
- **`ease-out` ≡ `ease-smooth` hoy** (Obs1 de la review de PR21): el `:root` unlayered
  pisa `--ease-out` a la curva smooth, así que la utility `ease-out` de Tailwind **ya
  renderiza smooth** app-wide (no la deceleración estándar) — **preexistente**, no lo
  introdujo PR21. Estado limpio futuro (con sign-off visual, cambia el render de quien use
  `ease-out`): migrar los ~20 `var(--ease-out)` del CSS crudo a `var(--ease-smooth)`,
  **borrar el override `:root --ease-out`**, y `ease-out` vuelve al default de TW.
- Integrar el guardrail a CI (job de GitHub Actions con `node scripts/lint-tailwind-arbitrary.mjs`).
  **Pospuesto por decisión del humano** (no prioritario hoy); por ahora corre en `pnpm lint` local.
- **Unificación del token de eyebrow** (señalado en reviews de PR5 y PR13): las
  pantallas editoriales usan `text-xxs` para los eyebrows mono-uppercase mientras
  que admin (`StoryDetail`, `Panel`, Dashboard) usa `text-xs`. Ambos son 12px
  (visualmente idéntico) → es pura coherencia de token: decidir un criterio único
  (probablemente `text-xxs` en todo) y aplicarlo de una.

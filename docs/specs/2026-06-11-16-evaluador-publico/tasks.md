# Tasks: Rediseño v2 · Evaluador público

Ver [`./spec.md`](./spec.md) y [`./plan.md`](./plan.md). Cada tarea es completable en una sesión
enfocada, toca ≤5 archivos y trae su verificación. Orden = dependencia. Cada fase cierra con
commit + push (+ build cuando aplica).

Comandos de verificación recurrentes:
- `cd frontend && pnpm exec tsc -b --force` (exit 0)
- `cd frontend && pnpm exec vitest run --project=storybook`
- paridad i18n es↔en (flatten-diff) = 0 mismatches
- `docker compose up --build -d` → poll `http://localhost:8000/api/health` = 200

---

## Fase 0 · Paquete SDD (pre-implement)

- [ ] **T0.1 · Commit + PR del SDD**
  - Acceptance: `spec.md` + `plan.md` + `tasks.md` + `16-EvaluadorPublico.html` versionados en **un solo
    commit**; PR creada con base `design/audit-home-requerimiento` y descripción = el SDD hasta antes de
    implement. No se commitea `assets/screenshots/`.
  - Verify: `git show --stat` muestra los 4 archivos en un commit; `gh pr view` muestra la PR.
  - Files: `docs/specs/2026-06-11-16-evaluador-publico/{spec,plan,tasks}.md`,
    `audit/design_handoff_tesis/prototipos/16-EvaluadorPublico.html`.

---

## Fase 1 · Topbar + thread (chrome) [A, H]

- [ ] **T1.1 · STEP_META + `EvaluatorTopbar`**
  - Acceptance: existe un mapa `Phase → {whereKey, index}` (total 5 pasos). `EvaluatorTopbar` renderiza
    marca (`AppMark` + "Taller *de cuentos*"), `where` (mono uppercase, i18n), botón "Saltar" (primitive
    `Button`, sólo cuando `phase==="survey"`, llama `onSkip`) y el `thread` (3px, `width=(index+1)/5`,
    transición `--ease-out`, `motion-reduce` sin transición).
  - Verify: `tsc -b` limpio; story del topbar en los 6 estados de `where`.
  - Files: `components/evaluator/EvaluatorTopbar.tsx` (o reskin de `BrandHeader.tsx`),
    `EvaluatorTopbar.stories.tsx`, `components/evaluator/index.ts`.

- [ ] **T1.2 · Cablear en el shell + claves i18n del thread**
  - Acceptance: `EvaluatorApp` usa `EvaluatorTopbar` (pasa `phase` + `onSkip=actions.skipSurvey`) en
    lugar de `BrandHeader`; `DevPairTypeBar` queda debajo. Claves `evaluator.steps.*` y
    `evaluator.topbar.skip` en es+en.
  - Verify: `tsc -b`; paridad i18n 0/0; el header se ve en todas las fases y el thread avanza.
  - Files: `pages/EvaluatorApp.tsx`, `locales/es.json`, `locales/en.json`.
  - **Checkpoint**: commit + push.

---

## Fase 2 · Consigna (paso 0) [B, H]

- [ ] **T2.1 · Hero v2 de la Consigna**
  - Acceptance: el `aside` izquierdo del `Landing` matchea el proto: gradiente cálido, eyebrow, título
    italic con regla, lead(s), pasos I/II/III, sello "anónima". Reusa `AsideBookStack`. Si el gradiente/
    decoraciones no se expresan con utilidades, agregar mínimo CSS en `index.css`.
  - Verify: `tsc -b`; mirada en vivo desktop + mobile (1 col en angosto).
  - Files: `pages/EvaluatorApp.tsx` (componente `Landing`), `index.css` (si hace falta).

- [ ] **T2.2 · Body v2 (trama editable + fichas + CTA)**
  - Acceptance: trama en papel reglado con margen rojo **editable** (textarea reskineado, conserva
    `plotOverride`/`onPlotChange`); fichas de personaje con monograma circular + nombre + descripción
    editable + `GenderToggle` (conserva `charactersOverride`/`onCharactersChange`); CTA "Generar los dos
    cuentos →" + nota de duración. `PresetPager` y header/label del preset siguen **dev-only**.
  - Verify: `tsc -b`; editar trama/descr/género persiste en el form; "Generar" pasa a `generating`.
  - Files: `pages/EvaluatorApp.tsx` (`Landing`, `CharacterEditor`), `locales/{es,en}.json`.

- [ ] **T2.3 · i18n Consigna + checkpoint**
  - Acceptance: textos nuevos de la Consigna (eyebrows, pasos, sello, nota, CTA) en es+en con paridad.
  - Verify: paridad 0/0; `tsc -b`.
  - Files: `locales/es.json`, `locales/en.json`.
  - **Checkpoint**: commit + push + `docker compose up --build -d` + reporte (desktop/mobile).

---

## Fase 3 · Generando (paso 1) [C, H]

- [ ] **T3.1 · `EvaluatorGenerating`**
  - Acceptance: pantalla completa con dos lomos (`gbook`) cuya altura se deriva del % de
    `useSimulatedProgress(active,"full")` (`bookA=min(100,p*2)`, `bookB=max(0,(p-50)*2)`), checklist de
    4 fases (`done`/`run`/pendiente derivadas del %), barra + % + texto. Respeta `prefers-reduced-motion`.
  - Verify: `tsc -b`; story con un % fijo (estado intermedio) y al 100%.
  - Files: `components/evaluator/EvaluatorGenerating.tsx`, `EvaluatorGenerating.stories.tsx`,
    `components/evaluator/index.ts`.

- [ ] **T3.2 · Cablear Generando + i18n + checkpoint**
  - Acceptance: cuando `phase==="generating"` el shell renderiza `EvaluatorGenerating` (pantalla
    completa) y el `Landing` deja de mostrar el progreso inline. "Generar" sigue disparando
    `requestPair`; error vuelve a `idle` (toast) sin quedar atascado. Claves `evaluator.generating.*`
    (título/sub/4 fases/labels de lomo/%) en es+en.
  - Verify: `tsc -b`; paridad 0/0; smoke: generar muestra la pantalla; al completar → `evaluating`.
  - Files: `pages/EvaluatorApp.tsx`, `locales/{es,en}.json`.
  - **Checkpoint**: commit + push + build.

---

## Fase 4 · Rúbrica gauge + SendBar (parte de paso 2) [D, E, H]

- [ ] **T4.1 · `ScoreGauge`**
  - Acceptance: 10 botones (primitive `Button` o `<button>` envuelto en patrón aceptado —
    `role="radiogroup"` + items con `aria-label "v de 10"`), `value:number|null`, `onChange(v)`. Estados
    visuales `f`(<v)/`pk`(=v)/vacío; sin puntuar → primer segmento dashed accent. Foco visible; teclado.
  - Verify: `tsc -b`; story (sin puntuar, parcial, 10).
  - Files: `components/evaluator/ScoreGauge.tsx`, `ScoreGauge.stories.tsx`,
    `components/evaluator/index.ts`.

- [ ] **T4.2 · `EvaluatorRubric`**
  - Acceptance: por cada `RUBRIC_KEYS`, tarjeta con num (`0N`) + nombre + guía y dos lados A/B; cada lado
    = chip(A/B) + label + valor grande (`—`/`n` `/10`) + `ScoreGauge` + hint "Sin puntuar"/"Puntuado".
    Props: `scoresA, scoresB, onScoreA, onScoreB`. **No** importa ni modifica `RubricaForm`/`DotsRating`.
  - Verify: `tsc -b`; story con scores parciales; en mobile A/B apilados.
  - Files: `components/evaluator/EvaluatorRubric.tsx`, `EvaluatorRubric.stories.tsx`,
    `components/evaluator/index.ts`.

- [ ] **T4.3 · `SendBar`**
  - Acceptance: barra sticky bottom con anillo SVG (`stroke-dashoffset` según `done/total`), número
    central, título "Faltan N…/Listo para enviar" + subtítulo, botón "Enviar evaluación" (primitive,
    `onSubmit`, disabled si `!canSubmit`). Abre el confirm dialog **existente** del shell.
  - Verify: `tsc -b`; story (incompleta vs lista).
  - Files: `components/evaluator/SendBar.tsx`, `SendBar.stories.tsx`, `components/evaluator/index.ts`.

- [ ] **T4.4 · Cablear rúbrica+sendbar + i18n + checkpoint**
  - Acceptance: el shell público usa `EvaluatorRubric` + `SendBar` en vez de `RubricaForm` + `SubmitBar`.
    `missing`/`canSubmit`/confirm/submit siguen igual → con las 10 habilita y al confirmar pasa a
    `survey`. Claves nuevas (`evaluator.gauge.*`, `evaluator.sendbar.*`) en es+en; reusar
    `rubric.missing/ready/labels/hints`.
  - Verify: `tsc -b`; stories verdes; paridad 0/0; smoke: puntuar 10 → enviar → encuesta.
  - Files: `pages/EvaluatorApp.tsx`, `locales/{es,en}.json`.
  - **Checkpoint**: commit + push + build.

---

## Fase 5 · Leer + evaluar shell (resto de paso 2) [F, H]

- [ ] **T5.1 · Refcon + tabs A/B + "Lo leí" + StoryCards**
  - Acceptance: cabecera "Leé los dos cuentos"; `<details>` "Recordá la consigna" con trama+personajes
    de `evalPresetSnapshot`; tabs A/B (segmented) sólo en mobile con estado local `activeTab`; en desktop
    las dos `StoryCard` lado a lado (drop cap); toggle "Lo leí"/"Leído" por cuento (estado local). Se
    conserva `PresetContextBar`/`DevDebugPanel` (dev) y el indicador de progreso por folio.
  - Verify: `tsc -b`; smoke mobile (alterna A/B) + desktop (lado a lado); refcon abre/cierra.
  - Files: `pages/EvaluatorApp.tsx`, `locales/{es,en}.json`.
  - **Checkpoint**: commit + push + build.

---

## Fase 6 · Encuesta / Gracias / Despedida (pasos 3–5) [G, H]

- [ ] **T6.1 · Reskin Encuesta + Gracias + Despedida**
  - Acceptance: `SurveyForm` (roms I·II·III + 3 textareas + CTA "Enviar y terminar →" + ghost "Saltar la
    encuesta"); `ThankYou` (sello ✓ + track de meta `SESSION_GOAL` I·II·III + CTAs "Evaluar otro par" /
    "Terminar por ahora"); `Farewell` ("Volver al taller"). Sin cambios de lógica. Reusar claves
    `survey.*`/`thanks.*`; agregar las que falten en es+en.
  - Verify: `tsc -b`; paridad 0/0; smoke: encuesta→gracias; contador correcto; again/terminar.
  - Files: `pages/EvaluatorApp.tsx`, `locales/{es,en}.json`.
  - **Checkpoint**: commit + push + build.

---

## Fase 7 · Pulido + verificación final

- [ ] **T7.1 · Pasada de pulido (motion/foco/dark/responsive)**
  - Acceptance: `prefers-reduced-motion` anula lomos/thread/anillo; foco visible en gauge/tabs/botones;
    dark theme correcto; breakpoints del proto (mobile/tablet/desktop) sin overflow.
  - Verify: smoke en los 3 anchos + dark; revisar con la skill `polish`/`web-design-guidelines`.
  - Files: `pages/EvaluatorApp.tsx`, `components/evaluator/*`, `index.css` (mínimo).

- [ ] **T7.2 · Verificación end-to-end**
  - Acceptance: `tsc -b` limpio; stories verdes; paridad i18n 0/0; `docker compose up --build` health
    200; smoke Playwright desktop+mobile de las 6 pantallas; onboarding (video) abre/cierra; `HelpFab`
    ok; modo dev (`VITE_EVALUATOR_DEV`) intacto.
  - Verify: todos los comandos en verde + reporte final con capturas (sin commitear `assets/screenshots/`).
  - Files: — (verificación).
  - **Checkpoint final**: commit + push; PR lista para review.

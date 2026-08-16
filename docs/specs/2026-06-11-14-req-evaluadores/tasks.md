# Tasks: Rediseño v2 · Requerimiento y Evaluadores

Lista granular para el [plan](./plan.md). Orden por dependencia. Cada tarea ≤ ~5 archivos.

## Fase A · Componente `ModeCards` (compartido)

- [ ] **A1 · i18n eyebrow de ficha**
  - Acceptance: existe `req.modeCard.eyebrow` en es ("Modo {{n}}") y en ("Mode {{n}}"); paridad
    es↔en sin mismatches.
  - Verify: script de flatten-diff i18n → 0 mismatches.
  - Files: `frontend/src/locales/es.json`, `frontend/src/locales/en.json`.

- [ ] **A2 · `ModeCards.tsx`**
  - Acceptance: componente con el contrato del plan (`value/onChange/options/ariaLabel/
    className`); `div role="radiogroup"` + fichas `div role="radio" aria-checked` con
    eyebrow/nombre/tagline; selección por click y por teclado (Enter/Space); roving tabindex (el
    checked es tabbable); estado checked con `border-ink` + `before:bg-accent`; `motion-reduce`
    en transiciones; sin `<button>` nativo estilado; buenas clases de Tailwind/tokens.
  - Verify: `pnpm exec tsc -b --force` limpio.
  - Files: `frontend/src/components/ModeCards.tsx`, `frontend/src/components/index.ts`.

- [ ] **A3 · `ModeCards.stories.tsx`**
  - Acceptance: stories de 5 fichas (Req), 2 fichas (Ev), estado seleccionado, y caso de tagline
    sin "·" (fallback name=string completo, tagline vacío).
  - Verify: `pnpm exec vitest run --project=storybook` verde.
  - Files: `frontend/src/components/ModeCards.stories.tsx`.

## Fase B · Componente `TemperatureDial`

- [ ] **B1 · i18n polos (si hace falta)**
  - Acceptance: rótulos cortos de polos disponibles — reusar `req.fields.temperatureHint` o
    agregar `req.fields.temperatureMin`/`temperatureMax` (es: "determinista"/"creativo"); paridad
    es↔en.
  - Verify: i18n flatten-diff → 0 mismatches.
  - Files: `frontend/src/locales/es.json`, `frontend/src/locales/en.json`.

- [ ] **B2 · `TemperatureDial.tsx`**
  - Acceptance: `<input type="range">` `[min,max,step]` (default 0/2/0.1) con polos a los lados,
    valor en vivo en el label, `aria-labelledby`/`aria-valuetext`; emite number con guard
    `Number.isFinite(next) ? next : fallback`; track+thumb con tokens del DS; `motion-reduce`.
  - Verify: `pnpm exec tsc -b --force` limpio.
  - Files: `frontend/src/components/TemperatureDial.tsx`, `frontend/src/components/index.ts`.

- [ ] **B3 · `TemperatureDial.stories.tsx`**
  - Acceptance: story con valor controlado, extremos (0 y 2), y reduced motion.
  - Verify: `pnpm exec vitest run --project=storybook` verde.
  - Files: `frontend/src/components/TemperatureDial.stories.tsx`.

## Fase C · Integración Requerimiento (`ConfigStep`)

- [ ] **C1 · Modo → `ModeCards` en ConfigStep**
  - Acceptance: el campo de modo usa `ModeCards` con 5 opciones derivadas de
    `modeOptions`/`options.modes` + split de `req.modeNames.${id}` → `{ eyebrow, name, tagline }`;
    `onChange` setea el mismo `field.value`; la descripción larga del modo (`mode0Caption`/
    `mode1Caption`/`modeHelpText`) sigue debajo; `model`/`judge`/`genMethod`/`strategy` intactos.
  - Verify: `tsc -b --force`; smoke manual: elegir los 5 modos cambia el form y `activeStepKeys`.
  - Files: `frontend/src/pages/Requerimiento/parts/ConfigStep.tsx`.

- [ ] **C2 · Temperatura → `TemperatureDial` en ConfigStep**
  - Acceptance: el campo de temperatura usa `TemperatureDial` ligado a `temperature`; mover el
    dial actualiza el valor en vivo y el form; el payload sigue llevando `temperature`.
  - Verify: `tsc -b --force`; smoke manual: mover el dial y confirmar valor en drawer/payload.
  - Files: `frontend/src/pages/Requerimiento/parts/ConfigStep.tsx`.

## Fase D · Integración Evaluadores (`ModoStep`)

- [ ] **D1 · Modo → `ModeCards` (2 fichas) en ModoStep**
  - Acceptance: el toggle Riedl/Propp se reemplaza por `ModeCards` con 2 opciones (grid de 2
    columnas); `onChange` setea `mode`; `req.modeDesc.${mode}` sigue debajo; sin regresión de
    validación mode 4 (chars con nombre).
  - Verify: `tsc -b --force`; smoke manual: alternar Riedl/Propp refleja en aside/drawer.
  - Files: `frontend/src/pages/Evaluadores/parts/ModoStep.tsx`.

## Fase E · Verificación integral

- [ ] **E1 · Typecheck + stories + i18n**
  - Acceptance: `pnpm exec tsc -b --force` limpio; `pnpm exec vitest run --project=storybook`
    verde; i18n es↔en con 0 mismatches.
  - Verify: correr los 3 comandos.
  - Files: —

- [ ] **E2 · Build + serve + smoke Playwright**
  - Acceptance: `docker compose up --build -d` con health 200; en `/requerimiento` las 5 fichas
    seleccionan y el dial mueve/persiste; en `/evaluadores` las 2 fichas seleccionan; aside vivo /
    recibo / drawer reflejan el modo; dark mode OK; generar arma payload correcto en ambas.
  - Verify: Playwright MCP (login local) + captura visual de ambas pantallas.
  - Files: —

## Cierre (no es tarea de código)

- Commit único: `docs/specs/2026-06-11-14-req-evaluadores/{spec,plan,tasks}.md` +
  `14-RequerimientoV2.html` + `15-EvaluadoresV2.html`. Sin `assets/screenshots/`.
- Push → `gh pr create` (base `design/audit-home-requerimiento`) con descripción de lo que se va
  a implementar → IMPLEMENT por fases (A→E) con checkpoints (commit + push + build+serve).

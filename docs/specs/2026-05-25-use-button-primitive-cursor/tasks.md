# Tasks: Botones del evaluador público al primitive `Button`

Derivado del [plan](./plan.md). Orden por dependencia. Cada tarea es chica (≤ ~3 archivos) y verificable. El visual debe quedar **idéntico** al actual en todas.

---

- [ ] **T1 — Agregar variantes cva al primitive `Button`**
  - Agregar a `buttonVariants.variants.variant` (en `components/ui/button.tsx`) las variantes: `letterpress`, `accent`, `editorial-ghost`, `pager`, `fab`, con los class-strings definidos en el plan. No tocar las variantes existentes (`default`, `destructive`, `outline`, `secondary`, `ghost`, `link`) ni la base cva.
  - Acceptance: las 5 variantes existen y el tipo `VariantProps<typeof buttonVariants>` las incluye (autocompletan en `variant=`). La base sigue trayendo `cursor-pointer`.
  - Verify: `cd frontend && npx tsc --noEmit` limpio.
  - Files: `frontend/src/components/ui/button.tsx`.

- [ ] **T2 — Migrar botones del `Landing` + `PresetPager` (EvaluatorApp)**
  - Reemplazar por `<Button>`: las 2 flechas del `PresetPager` (`variant="pager"`) y el CTA "Generar" del `Landing` (`variant="letterpress"` + `className="group w-full gap-3 …"` con el padding/tracking exactos + `disabled:opacity-50`). Mantener el `<span>` flecha con `group-hover:translate-x-0.5`, handlers, `disabled`, `aria-label`.
  - Acceptance: pager y CTA renderizan visual idéntico (incl. anillos inset del CTA y animación de la flecha en hover); muestran `cursor: pointer`.
  - Verify: `npx tsc --noEmit` limpio; revisar en dev que el CTA y las flechas se ven igual y la flecha anima en hover.
  - Files: `frontend/src/pages/EvaluatorApp.tsx`.

- [ ] **T3 — Migrar `StoryCard` + `SubmitBar` (EvaluatorApp)**
  - `StoryCard` "Leer/Ocultar": `variant="link"` + `className` mono uppercase `text-ink-mute` underline. `SubmitBar` enviar: `variant="letterpress"` + `className` con `px-7 py-3 tracking-[0.2em] text-[12px] disabled:opacity-40` y el drop-shadow `0_6px_16px` completo (override total del shadow vía className).
  - Acceptance: ambos visualmente idénticos; el enviar conserva los anillos inset con su sombra propia; estados disabled correctos.
  - Verify: `npx tsc --noEmit` limpio; revisar visual en dev (sticky submit bar + collapse mobile).
  - Files: `frontend/src/pages/EvaluatorApp.tsx`.

- [ ] **T4 — Migrar `ThankYou` + `Farewell` + diálogo de confirmación (EvaluatorApp)**
  - `ThankYou` "otra vez": `variant="accent"` + `className="group w-full gap-3 …"` (plano, sin anillos) manteniendo la flecha. `ThankYou` "terminar" y `Farewell` "otra vez": `variant="editorial-ghost"` + className de padding/tracking. Diálogo: "cancelar" → `variant="editorial-ghost"` (+ `text-ink` className); "enviar" → `variant="accent"` + `className="w-full sm:w-auto rounded-sm tracking-[0.18em] text-bg disabled:opacity-40"`.
  - Acceptance: los 5 botones visual idéntico; "otra vez" sigue **plano** (sin rings); ghosts con su borde y hover sunk; diálogo enviar con `rounded-sm` y `text-bg`.
  - Verify: `npx tsc --noEmit` limpio; revisar pantallas ThankYou, Farewell y el modal de confirmación en dev.
  - Files: `frontend/src/pages/EvaluatorApp.tsx`.

- [ ] **T5 — Migrar `HelpFab`**
  - Reemplazar el `<button>` por `<Button variant="fab" size="icon" className="fixed right-4 bottom-4 z-40 h-11 w-11 text-lg sm:right-6 sm:bottom-6">` (el layout/posición/tamaño queda en className; el look accent+redondo en la variante). Mantener `aria-label`, `onClick`, el contenido "?".
  - Acceptance: FAB visual idéntico (posición, tamaño, sombra, hover opacity); `cursor: pointer`.
  - Verify: `npx tsc --noEmit` limpio; revisar el FAB en la esquina del evaluador en dev.
  - Files: `frontend/src/components/HelpFab.tsx`.

- [ ] **T6 — `cursor: pointer` en el onboarding (HTML)**
  - Agregar `cursor: pointer;` a la regla `.letterpress { … }` en `frontend/public/onboarding/bienvenida.html` y `bienvenida-mobile.html`.
  - Acceptance: los botones "Generar"/"Empezar" del onboarding muestran `cursor: pointer`; el resto ya lo tenía.
  - Verify: grep confirma `cursor: pointer` dentro del bloque `.letterpress` en ambos archivos.
  - Files: `frontend/public/onboarding/bienvenida.html`, `frontend/public/onboarding/bienvenida-mobile.html`.

- [ ] **T7 — Verificación integral + lint/format + carry-over**
  - Confirmar que no quedan `<button` nativos en `EvaluatorApp.tsx` ni `HelpFab.tsx` (grep). Correr lint + format. Smoke visual con Playwright MCP del recorrido completo del evaluador público (idle/landing+CTA, pager en dev, generating, evaluating con par+rúbrica, submitted/ThankYou, Farewell, diálogo, FAB, onboarding desktop+mobile): visual idéntico, `cursor: pointer` en hover de todos los botones, estados intactos, 0 errores de consola. Anotar en `docs/process/carry-over.md` que el resto de la UI (botones no-público) se migra en un PR posterior.
  - Acceptance: grep sin `<button` en los 2 archivos React; `pnpm lint` limpio; prettier aplicado; smoke verde; carry-over anotado.
  - Verify: `grep -c "<button" EvaluatorApp.tsx HelpFab.tsx` → 0; `cd frontend && pnpm lint`; smoke Playwright; `docs/process/carry-over.md` actualizado.
  - Files: (verificación) + `docs/process/carry-over.md`.

---

## Commit final

Un solo commit con código (`button.tsx`, `EvaluatorApp.tsx`, `HelpFab.tsx`, los 2 HTML del onboarding) + spec/plan/tasks + carry-over. Conventional Commits, sin `Co-Authored-By`, author `lucho.capretti@gmail.com`. Referenciar el spec en el PR.

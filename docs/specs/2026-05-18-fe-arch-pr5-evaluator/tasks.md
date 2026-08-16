# Tasks — PR FE-5: Refactor EvaluatorApp + RubricaForm

> Ejecución del [plan](./plan.md). Cada bloque = 1 commit.

## Commit 1 — `docs(specs): SPECIFY+PLAN+TASKS del PR FE-5`

- [ ] `docs/specs/2026-05-18-fe-arch-pr5-evaluator/spec.md`
- [ ] `docs/specs/2026-05-18-fe-arch-pr5-evaluator/plan.md`
- [ ] `docs/specs/2026-05-18-fe-arch-pr5-evaluator/tasks.md` (este archivo)
- [ ] Push branch + abrir PR draft

## Commit 2 — `feat(fe): mock HTML del PR FE-5 (evaluator flow)`

- [ ] `assets/mocks/05-evaluator-flow.html` — replica visual del flow actual: BrandHeader + AsideBookStack + Landing con preset picker, pair view side-by-side, RubricaForm con 5 dimensiones, ThankYou. Tokens OKLCH inline + Google Fonts. **No es rediseño — es replica del visual actual** para servir de baseline antes del refactor.
- [ ] Actualizar `assets/mocks/README.md` con entrada 05.

## Commit 3 — `feat(fe): types/evaluator + api/queries/evaluator + api/mutations/evaluator`

- [ ] Crear `frontend/src/types/evaluator.ts`:
  - Mover desde `lib/api.ts`: `RUBRIC_KEYS`, `RubricKey`, `RubricScores`, `PublicPreset`, `PublicPairResponse`, `PublicPairType`, `PublicPairDebug`, `PublicPairSideDebug`, `PublicCharacterOverride`.
  - Agregar: `Phase = "idle" | "loading-pair" | "evaluating" | "submitting" | "thanks" | "farewell"`, `PairTypeChoice = "auto" | PublicPairType`, `ScoreState = Partial<RubricScores>`.
- [ ] Crear `frontend/src/api/queries/evaluator.ts` con `useEvaluatorPresets()` + `evaluatorKeys`.
- [ ] Crear `frontend/src/api/mutations/evaluator.ts` con `useRequestPair()` + `useSubmitEvaluation()`.
- [ ] Editar `frontend/src/api/keys.ts` para exportar `evaluatorKeys`.
- [ ] Re-exports de tipos en `frontend/src/types/api.ts` si hace falta para retrocompat.
- [ ] **No** borrar funciones de `lib/api.ts` todavía — se borra en commit 10 cuando los consumers ya migraron.
- [ ] Verificar `pnpm typecheck`.

## Commit 4 — `feat(fe): components/form/RubricaForm + story + test`

- [ ] Crear `frontend/src/components/form/RubricaForm.tsx`:
  - Props: `{ scores, onChange, side?, disabled?, showLabels?, ref? }`.
  - Renderiza 5 cards de dimension (sensicality, novelty, pragmaticality, desarrollo_personajes, cierre_resolucion) cada una con `<DotsRating>` para scoring 1-10.
  - Usa `RUBRIC_KEYS` de `types/evaluator`.
- [ ] Crear `frontend/src/components/form/RubricaForm.stories.tsx` con stories: `Default`, `Partial`, `Complete`, `Disabled`.
- [ ] Crear `frontend/src/components/form/RubricaForm.test.tsx` cubriendo:
  - Renderiza las 5 dimensiones.
  - `onChange` se llama con `(dim, val)` al clickear DotsRating.
  - `disabled=true` no permite interacción.
- [ ] Crear `frontend/src/components/form/index.ts` barrel.
- [ ] Exportar desde `components/index.ts` si aplica.

## Commit 5 — `feat(fe): hooks/useEvaluatorFlow consolidando 18 useState`

- [ ] Crear `frontend/src/hooks/useEvaluatorFlow.ts`:
  - State (interface `EvaluatorFlowState` del plan).
  - Actions (interface `EvaluatorFlowActions` del plan).
  - Internamente usa `useReducer` o `useState` agrupados; **NO** 18 useState sueltos.
  - Persist `evaluatedCount` en localStorage con key `tesis-evaluator-session-count` (mismo key que hoy para no romper sesiones en curso).
  - Side effects: invalidate cache de presets al `again()`, reset al `reset()`.
- [ ] Crear `frontend/src/hooks/useEvaluatorFlow.test.tsx`:
  - Estado inicial: `phase=idle`, `evaluatedCount` desde localStorage.
  - `requestPair()` cambia phase a `loading-pair` y luego a `evaluating`.
  - `submit()` cambia a `submitting` → `thanks`, incrementa `evaluatedCount` en localStorage.
  - Tras 3 evaluaciones, `again()` lleva a `farewell` en vez de nuevo `loading-pair`.
- [ ] **No** integrar todavía con EvaluatorApp.tsx — eso es commit 10.
- [ ] Verificar `pnpm typecheck` + el test del hook pasa.

## Commit 6 — `refactor(fe): extraer evaluator/{BrandHeader,AsideBookStack,helpers,constants}`

- [ ] Crear `frontend/src/components/evaluator/BrandHeader.tsx` (copy de la función inline en EvaluatorApp.tsx:88-134).
- [ ] Crear `frontend/src/components/evaluator/AsideBookStack.tsx` (copy de :136-208).
- [ ] Crear `frontend/src/components/evaluator/helpers.ts` con:
  - `emptyScores()`, `isComplete()`, `presetToOverrides()`, `toRoman()`, `isTruthyEnv()`, `readStoredCount()`, `writeStoredCount()`.
- [ ] Crear `frontend/src/components/evaluator/constants.ts` con:
  - `SESSION_GOAL = 3`, `EVAL_COUNT_STORAGE_KEY`, `PAIR_TYPE_CHOICES`, `IS_DEV`.
- [ ] Crear `frontend/src/components/evaluator/index.ts` (barrel parcial — agrega items en commits siguientes).
- [ ] **No** tocar `pages/EvaluatorApp.tsx` todavía — los nuevos archivos coexisten con las funciones inline; commit 10 lo cablea.
- [ ] Verificar `pnpm typecheck` + `pnpm build` (los nuevos archivos no tienen consumers todavía, pero tienen que typechek).

## Commit 7 — `refactor(fe): extraer evaluator/Landing/* (PresetPager, CharacterEditor)`

- [ ] Crear `frontend/src/components/evaluator/Landing/PresetPager.tsx` (copy de :326-401).
- [ ] Crear `frontend/src/components/evaluator/Landing/CharacterEditor.tsx` (copy de :210-324).
- [ ] Crear `frontend/src/components/evaluator/Landing/Landing.tsx` (copy de :403-648).
- [ ] Crear `frontend/src/components/evaluator/Landing/index.ts` barrel.
- [ ] Internal imports (`./PresetPager`, `./CharacterEditor`, etc.) ya quedan correctos.
- [ ] External imports actualizados (`../helpers`, `../constants`, `@/types/evaluator`).
- [ ] `pnpm typecheck` clean.

## Commit 8 — `refactor(fe): extraer evaluator/{pair,rubric,outcome}/*`

- [ ] Crear `frontend/src/components/evaluator/pair/PresetContextBar.tsx` (copy de :650-833).
- [ ] Crear `frontend/src/components/evaluator/pair/StoryCard.tsx` (copy de :835-902).
- [ ] Crear `frontend/src/components/evaluator/pair/FolioRail.tsx` (copy de :1090-1155).
- [ ] Crear `frontend/src/components/evaluator/pair/index.ts`.
- [ ] Crear `frontend/src/components/evaluator/rubric/RubricCard.tsx` (refactor: usa `RubricaForm` internamente, mantiene visual del wrapper actual).
- [ ] Crear `frontend/src/components/evaluator/rubric/ScoreCell.tsx` (copy de :965-1023).
- [ ] Crear `frontend/src/components/evaluator/rubric/SubmitBar.tsx` (copy de :1025-1088).
- [ ] Crear `frontend/src/components/evaluator/rubric/index.ts`.
- [ ] Crear `frontend/src/components/evaluator/outcome/ThankYou.tsx` (copy de :1181-1370).
- [ ] Crear `frontend/src/components/evaluator/outcome/Farewell.tsx` (copy de :1372-1402).
- [ ] Crear `frontend/src/components/evaluator/outcome/index.ts`.
- [ ] Actualizar `evaluator/index.ts` con exports.
- [ ] `pnpm typecheck` clean.

## Commit 9 — `refactor(fe): extraer evaluator/dev/* con lazy import`

- [ ] Crear `frontend/src/components/evaluator/dev/DevPairTypeBar.tsx` (copy de :1404-1437).
- [ ] Crear `frontend/src/components/evaluator/dev/DevSidePanel.tsx` (copy de :1439-1498).
- [ ] Crear `frontend/src/components/evaluator/dev/DevDebugPanel.tsx` (copy de :1500-1521).
- [ ] Crear `frontend/src/components/evaluator/dev/index.ts` con `export default { DevPairTypeBar, DevSidePanel, DevDebugPanel }` (para que el lazy import devuelva un módulo con default).
- [ ] **No** wire-up con EvaluatorApp todavía — commit 10.
- [ ] `pnpm typecheck` clean.

## Commit 10 — `refactor(fe): EvaluatorApp.tsx a <350 LOC + borrar lib/api funcs`

- [ ] Reescribir `frontend/src/pages/EvaluatorApp.tsx`:
  - Imports desde `components/evaluator/*` + `hooks/useEvaluatorFlow` + `api/queries/evaluator` + `types/evaluator`.
  - Body: `const { state, actions, presetsQuery } = useEvaluatorFlow()` + render por phase.
  - Lazy import del dev panel: `const DevPanel = IS_DEV ? lazy(() => import("@/components/evaluator/dev")) : null` con `<Suspense fallback={null}>`.
  - Sin `useState` propio (todo en hook).
  - Sin funciones internas (todo importado).
- [ ] Verificar LOC: `wc -l src/pages/EvaluatorApp.tsx` ≤ 350.
- [ ] Editar `frontend/src/lib/api.ts`:
  - Borrar exports: `getPublicPresets`, `postPublicPair`, `postPublicPairEvaluation`.
  - Borrar tipos ya movidos a `types/evaluator.ts` (verificar que ningún otro archivo los importe de `lib/api`).
- [ ] Smoke manual: `docker compose up --build`, abrir `/`, verificar flow end-to-end:
  - Onboarding aparece y se cierra
  - Landing con preset picker visible
  - Seleccionar preset + "Generar par"
  - Pair view con cuento I y II
  - Score las 5 dimensiones de cada cuento
  - Submit → confirm → Thank you
  - Tras 3 evaluaciones → Farewell
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm build` clean.

## Commit 11 — `chore(fe): drop HeroSection (CO-15: 2 PRs sin consumer)`

- [ ] `rm -rf frontend/src/components/primitives/HeroSection/`
- [ ] Editar `frontend/src/components/primitives/index.ts`: remover `export * from "./HeroSection"`.
- [ ] Buscar usos: `grep -r "HeroSection" frontend/src/` debe devolver vacío (excepto el `docs/process/carry-over.md` que se actualiza).
- [ ] Actualizar `docs/process/carry-over.md`: cerrar CO-15 marcando "resuelto en PR FE-5: HeroSection borrado tras 2 PRs sin consumer; BreadcrumbsAuto se evalúa en PR FE-8".
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test --run` clean.

## Verificación final pre-PR

- [ ] `pnpm typecheck` 0 errores
- [ ] `pnpm lint` 0 errores
- [ ] `pnpm test --run` ~80+ tests passing
- [ ] `pnpm build` limpio; bundle prod (`IS_DEV=false`) sin chunks de `evaluator/dev/*` (verificar con `ls dist/assets/` o `--analyze` si disponible)
- [ ] `pnpm storybook` — stories de RubricaForm pasan axe-core
- [ ] Smoke manual completo del flow `/` (idle → preset → pair → score → submit → thanks → again → farewell)
- [ ] `assets/mocks/05-evaluator-flow.html` abre en browser y matchea el output real
- [ ] PR description con before/after screenshots del flow (opcional pero recomendado)
- [ ] Carry-overs nuevos (si aparecen) anotados en `docs/process/carry-over.md`
- [ ] CO-15 cerrado
- [ ] OK explícito del user antes de mergear

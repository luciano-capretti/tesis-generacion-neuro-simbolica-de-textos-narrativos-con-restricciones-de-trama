# Tasks: PR FE-7 — Refactor Requerimiento + fix CO-19

> Fase: **TASKS**
> Spec: [`./spec.md`](./spec.md) · Plan: [`./plan.md`](./plan.md)

---

## T0 · Commit SDD + push + crear PR draft (workflow nuevo, ver memoria `feedback_sdd_commit_strategy`)

- [ ] `git add docs/specs/2026-05-19-fe-arch-pr7-requerimiento/`
- [ ] Commit: `docs(specs): SPECIFY+PLAN+TASKS del PR FE-7 (refactor Requerimiento)`
- [ ] `git push -u origin refactor/fe-arch-pr7-requerimiento`
- [ ] `gh pr create --draft --base refactor/fe-architecture --title "refactor(fe): PR FE-7 — Requerimiento a wizard compound + RHF/Zod + TQ + CO-19" --body <con resumen + checkbox list de tasks>`
- **Acceptance**: PR draft creado y visible; spec navegable desde GitHub.

---

## T1 · CO-19 fix: cursor pointer en `<Button>` shadcn

- [ ] Editar `src/components/ui/button.tsx`: agregar `cursor-pointer disabled:cursor-not-allowed` al base classes del CVA.
- [ ] Smoke manual: hover sobre cualquier `<Button>` en `/`, `/login`, `/requerimiento` → cursor pointer aparece.
- [ ] Actualizar `docs/process/carry-over.md`: marcar CO-19 como ✅ cerrado en este PR.
- **Acceptance**: cursor pointer visible en todos los `<Button>` no-disabled.
- **Verify**: `pnpm exec eslint src/components/ui/button.tsx` clean + smoke browser.
- **Files**: `src/components/ui/button.tsx`, `docs/process/carry-over.md`

---

## T2 · `schemas/story-request.ts` con Zod per-step + global merge

- [ ] Crear `src/schemas/story-request.ts`:
  - `characterSchema` (name, age, trait, role)
  - `configStepSchema` (mode, model, judgeModel, generationMethod, strategyBase)
  - `plotStepSchema` (storyTitle optional, plotText min 20)
  - `charactersStepSchema` (chars: array ≥1)
  - `formaStepSchema` (genre, arc)
  - `aoisStepSchema` (activeAoiNames, selectedInterleavingPresetId)
  - `storyRequestSchema = merge de todos`
  - `export type StoryRequestForm = z.infer<typeof storyRequestSchema>`
- [ ] i18n keys para errores (no strings hardcoded).
- [ ] Tests en `src/schemas/story-request.test.ts`: parse valid, parse invalid per-step, trim + transform.
- **Acceptance**: schema parsea un payload válido sample; tests verde.
- **Verify**: `pnpm exec vitest run src/schemas/story-request.test.ts`
- **Files**: `src/schemas/story-request.ts`, `src/schemas/story-request.test.ts`

---

## T3 · `<GenerationFormWizard>` compound primitive

- [ ] Crear `src/components/form/GenerationFormWizard.tsx`:
  - `Wizard.Root` (provee context con form + steps + nav handlers)
  - `Wizard.StepNav` (visual del stepper)
  - `Wizard.StepContent` (renderiza children del step actual)
- [ ] Validación per-step via `form.trigger(stepFields)`.
- [ ] React 19 ref-as-prop si aplica.
- [ ] Tests: render, goNext valida, goPrev no valida, goTo lejano valida intermedios.
- [ ] Story: showcase con 3 steps mock.
- [ ] Actualizar `src/components/form/index.ts` (barrel).
- **Acceptance**: Wizard renderiza, navegación funciona, validación per-step funciona.
- **Verify**: `pnpm exec vitest run src/components/form/GenerationFormWizard.test.tsx`
- **Files**: `src/components/form/{GenerationFormWizard.tsx, .stories.tsx, .test.tsx, index.ts}`

---

## T4 · Split mecánico de `Requerimiento.tsx` en carpeta

- [ ] Crear `src/pages/Requerimiento/index.tsx` con TODO el código actual.
- [ ] Crear `src/pages/Requerimiento/shared.ts` con tipos + INITIAL_CHARS + helpers puros.
- [ ] Crear `src/pages/Requerimiento/parts/{ConfigStep,PlotStep,CharactersStep,FormaStep,AoisStep}.tsx` con el JSX correspondiente extraído. **Aún reciben props del page** (state + setters), no usan Wizard context todavía.
- [ ] Borrar `src/pages/Requerimiento.tsx` (file viejo).
- [ ] Verificar que `App.tsx` import sigue funcionando.
- [ ] **NO migrar nada a RHF/TQ todavía** — solo mover código.
- **Acceptance**: visual idéntico, navegación entre steps funciona, submit funciona.
- **Verify**: typecheck + lint + smoke `/requerimiento` end-to-end.
- **Files**: `src/pages/Requerimiento/*`, `src/pages/Requerimiento.tsx` (borrado), `src/App.tsx`

---

## T5 · Migración a `react-hook-form` + `zodResolver`

- [ ] `index.tsx`: `const form = useForm<StoryRequestForm>({ resolver: zodResolver(storyRequestSchema), defaultValues: ... })`.
- [ ] Wrap el contenido con `<Wizard.Root form={form} steps={...} onComplete={...}>`.
- [ ] Cada step parte ahora usa `useFormContext` (o recibe `form` como prop) en lugar de useState/setter props.
- [ ] `CharactersStep` usa `useFieldArray({ control: form.control, name: "chars" })`.
- [ ] Persistencia localStorage: hidratar `defaultValues` desde `lastStoryRequest` validado con Zod.
- [ ] Eliminar ~25 useState del page.
- **Acceptance**: form submission con happy path crea cuento. Validación per-step bloquea goNext. Persistencia localStorage funciona.
- **Verify**: smoke manual + tests del schema verde.
- **Files**: `src/pages/Requerimiento/*`

---

## T6 · Migración a TanStack Query

- [ ] Reemplazar `getOptions()` directo por `useOptions()`.
- [ ] Reemplazar `getAois()` directo por `useAois()`.
- [ ] Reemplazar `getExperiments()` directo por `useExperiments()`.
- [ ] Reemplazar `getEvaluatorPresets()` directo por `useEvaluatorPresets()`.
- [ ] Reemplazar `getMyCounters()` directo por `useMyCounters()`.
- [ ] Reemplazar `postStory()` directo por `useCreateStory()` (mutation con invalidate de `qk.stories.all()`).
- [ ] Eliminar los useEffect que orquestaban estos fetches manualmente.
- **Acceptance**: cero `fetchJson` directo en `pages/Requerimiento/`. Network tab muestra TQ devtools si está abierto.
- **Verify**: typecheck + smoke `/requerimiento` end-to-end + DB check (cuento generado tiene todas las relaciones).
- **Files**: `src/pages/Requerimiento/*`

---

## T7 · Cleanup

- [ ] Grep: cero imports legacy de `getOptions`/`getAois`/`postStory` en `src/pages/Requerimiento/`.
- [ ] Eliminar helpers que ya no se usan en `shared.ts`.
- [ ] Verificar `docs/process/carry-over.md` tiene CO-19 cerrado y CO-18 sin cambios.
- [ ] Actualizar PR body en GitHub: marcar checkboxes de tasks completadas.
- **Acceptance**: typecheck + lint + tests verdes; cero referencias zombies.
- **Verify**: `pnpm exec tsc -b --noEmit` + `pnpm exec eslint src/`

---

## Gate antes de sacar PR de draft

- [ ] `pnpm exec tsc -b --noEmit` → 0 errors
- [ ] `pnpm exec eslint src/` → 0 errors
- [ ] `pnpm test` → green (full suite)
- [ ] `pnpm build` → OK
- [ ] Smoke manual `/requerimiento`: completar 5 steps → submit → llega a `/evaluacion` con state cargado
- [ ] Comparación visual lado a lado contra `refactor/fe-architecture`
- [ ] DB verify: el cuento generado tiene story_documents + story_features + judge_evaluations + judge_dimension_scores
- [ ] `gh pr ready` (sacar del draft)
- [ ] **STOP** y esperar OK explícito del usuario antes de mergear

---

## Total estimado

- 8 tasks (~8 commits)
- ~1100 LOC nuevas + ~1300 eliminadas (LOC neto cae aunque se sumen tests + schemas)
- Sin co-author, Conventional Commits, sin amend

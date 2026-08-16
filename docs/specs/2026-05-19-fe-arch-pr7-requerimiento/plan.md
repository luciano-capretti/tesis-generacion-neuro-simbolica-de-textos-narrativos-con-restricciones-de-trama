# Plan: PR FE-7 — Refactor Requerimiento + fix CO-19

> Fase: **PLAN**
> Spec: [`./spec.md`](./spec.md)

---

## Orden de implementación

Bottom-up estricto: schemas → primitives (Wizard) → migración del page. Cada commit verifica typecheck + lint + tests antes de pasar al siguiente.

```
1. CO-19 fix      →  cursor-pointer en @/components/ui/button (CVA base)
                     ────────────────────────────────────────────────
2. Schemas Zod    →  schemas/story-request.ts (per-step + global merge) + tests
                     ────────────────────────────────────────────────
3. Wizard prim.   →  components/form/GenerationFormWizard.tsx (compound)
                     + stories + tests
                     ────────────────────────────────────────────────
4. Split page     →  pages/Requerimiento/{index,parts/*,shared}.tsx + lazy en App.tsx
                     (paso mecanico; sin migrar logica todavia)
                     ────────────────────────────────────────────────
5. RHF + Zod      →  index.tsx orquesta useForm({resolver: zodResolver(...)});
                     cada step usa Controller / register para sus fields.
                     Reemplaza ~25 useState por form.watch + form.getValues.
                     ────────────────────────────────────────────────
6. TQ migracion   →  useOptions, useAois, useExperiments, useEvaluatorPresets,
                     useMyCounters; useCreateStory mutation para submit.
                     ────────────────────────────────────────────────
7. Cleanup        →  borrar getOptions/getAois/postStory directos; carry-over
                     CO-19 marcada cerrada; CO-18 item #6 (StoryCard) evaluar
                     si aplica acá o sigue diferido.
                     ────────────────────────────────────────────────
8. Validacion     →  full suite + smoke manual /requerimiento end-to-end +
                     comparacion visual vs refactor/fe-architecture.
                     ────────────────────────────────────────────────
9. SDD commit     →  1 commit final con spec+plan+tasks (memoria feedback_sdd_commit_strategy).
```

## Dependencias

| Pieza | Depende de | Bloquea |
|---|---|---|
| CO-19 fix | — | nada (independiente) |
| Schemas Zod | — | Wizard, RHF migration |
| Wizard primitive | Schemas (necesita el type `StoryRequestForm`) | Split + RHF |
| Split page | Wizard | RHF + TQ |
| RHF migration | Split | TQ |
| TQ migration | RHF (necesita el form para `useCreateStory.mutate(form.getValues())`) | — |

## Diseño detallado

### Schemas (`schemas/story-request.ts`)

Slice schemas per-step + global merge:

```ts
export const characterSchema = z.object({...});
export const configStepSchema = z.object({...});      // mode, model, judgeModel, generationMethod, strategyBase
export const plotStepSchema = z.object({...});        // storyTitle, plotText
export const charactersStepSchema = z.object({...});  // chars: characterSchema[]
export const formaStepSchema = z.object({...});       // genre, arc
export const aoisStepSchema = z.object({...});        // activeAoiNames: string[], selectedInterleavingPresetId
export const storyRequestSchema = configStepSchema.merge(plotStepSchema)
  .merge(charactersStepSchema).merge(formaStepSchema).merge(aoisStepSchema);
export type StoryRequestForm = z.infer<typeof storyRequestSchema>;
```

Validación con i18n keys (no strings hardcoded). Patrón ya probado en `schemas/auth.ts` desde PR FE-4.

### Wizard compound (`components/form/GenerationFormWizard.tsx`)

API state-context-interface (vercel-composition-patterns):

```ts
interface WizardContextValue {
  steps: readonly StepKey[];
  currentStep: StepKey;
  goNext: () => Promise<boolean>;  // valida con form.trigger() antes
  goPrev: () => void;
  goTo: (step: StepKey) => Promise<boolean>;
  isStepValid: (step: StepKey) => boolean;
}

export const Wizard = {
  Root,         // provee context; recibe form, steps, onComplete
  StepNav,      // breadcrumb/progress bar visual
  StepContent,  // renderiza children matching currentStep
};
```

Validación per-step usando `form.trigger(stepFields)` donde `stepFields` = lista de fields del schema slice del step.

### Split de la page

```
pages/Requerimiento/
├── index.tsx       (orquestación: useForm + Wizard.Root + cada part)
├── shared.ts       (StepKey, INITIAL_CHARS, transformers, persistencia localStorage con Zod parse)
├── parts/
│   ├── ConfigStep.tsx
│   ├── PlotStep.tsx
│   ├── CharactersStep.tsx (con useFieldArray para chars)
│   ├── FormaStep.tsx
│   └── AoisStep.tsx
```

App.tsx: ruta `/requerimiento` apunta a `<Requerimiento />` (= `pages/Requerimiento/index.tsx`). Sin `React.lazy` porque ya está lazy en App.tsx.

## Plan de commits

> **Workflow actualizado (a partir de PR FE-7)**: el commit con `spec` + `plan` + `tasks` es el **primero** del PR, no el último. Tras ese commit se pushea + se crea PR **draft** en GitHub. Esto deja la spec navegable desde el PR mientras se trabajan los commits restantes (review en vivo de cada commit).

| # | Commit | LOC ~ | Verificación |
|---|---|---|---|
| 1 | `docs(specs): SPECIFY+PLAN+TASKS del PR FE-7` + **push + crear PR draft** | +1100 | — |
| 2 | `fix(fe): cursor-pointer en Button shadcn (CO-19)` | +1/-1 | smoke manual hover |
| 3 | `feat(fe): schemas/story-request con Zod per-step + tests` | +220 | tests verde |
| 4 | `feat(fe): components/form/GenerationFormWizard compound + stories + tests` | +350 | tests + storybook |
| 5 | `refactor(fe): split Requerimiento en carpeta (paso mecanico)` | +700/-700 | typecheck + visual idem |
| 6 | `refactor(fe): Requerimiento usa react-hook-form + Zod (reemplaza useStates por form)` | +250/-400 | smoke happy path |
| 7 | `refactor(fe): Requerimiento migra a TanStack Query (useOptions/useAois/useCreateStory)` | +80/-150 | smoke + DB verify |
| 8 | `chore(fe): cleanup imports legacy + CO-19 cerrado` | -20 | grep limpio |

**Net diff estimado**: +~1700/-~1300 = +400 LOC neto. La página total cae de 1290 → ~1100 distribuida (index ~400 + parts ~150-200 cada uno + schemas + wizard). Tests sumados: +15.

## Riesgos y mitigaciones

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| RHF + Zod rompe la persistencia en localStorage (lastStoryRequest shape) | Media | Mantener el shape de StoryRequestPayload; el form solo cambia cómo se gestiona el state local, NO cómo se serializa al storage |
| `useFieldArray` para `chars` rompe el drag-to-reorder (si existe) | Baja | Verificar en page actual si hay reorder; si sí, usar `move()` del fieldArray API |
| Wizard step validation difiere del manual actual (`isStepReadyByOrder`) | Media | Tests del wizard con casos: step inválido → goNext devuelve false; goPrev siempre OK |
| CO-19 fix afecta botones que NO deberían tener pointer (ej. disabled) | Baja | `cursor-pointer disabled:cursor-not-allowed` en CVA base (preserva semántica) |
| Comparación visual: el split del JSX puede mover whitespace y disparar diff de pixel | Baja | Mover sin reformatear; usar Prettier solo si ya estaba aplicado |
| `useCreateStory` ya invalida `qk.stories.all()` — puede causar refetch agresivo si Requerimiento navega a Evaluacion antes que TQ termine | Baja | TQ dedupea automáticamente; el navigate dispara unmount del page → la query queda en cache |

## Checkpoints

Entre cada commit:
- `pnpm exec tsc -b --noEmit` → 0 errors
- `pnpm exec eslint <archivos cambiados>` → 0 errors
- `pnpm exec vitest run <files relevantes>` → green

Antes del PR:
- Suite completa: `pnpm test`
- `pnpm build` OK
- Smoke manual `/requerimiento` end-to-end: 5 steps → submit → llega a `/evaluacion` con state cargado
- Comparación visual vs `refactor/fe-architecture` pixel-equivalent
- Carry-over CO-19 marcada cerrada

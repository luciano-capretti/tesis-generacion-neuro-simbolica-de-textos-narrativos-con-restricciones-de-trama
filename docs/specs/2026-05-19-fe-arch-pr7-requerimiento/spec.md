# Spec: PR FE-7 — Refactor Requerimiento + fix CO-19

> Fase: **SPECIFY**
> Rama: `refactor/fe-arch-pr7-requerimiento` (base: `refactor/fe-architecture`)
> Fecha: 2026-05-19

---

## Objetivo

Refactor de la página de generación de cuentos (`Requerimiento.tsx`, 1290 LOC) a un **wizard compound component** con react-hook-form + Zod y migración a TanStack Query. Visual idéntico (memoria `feedback_refactor_preserve_visual`). Incluye fix de **CO-19** (cursor pointer en botones).

**Estado actual:**

| Page | LOC | useState | useEffect | Issue |
|---|---|---|---|---|
| `pages/Requerimiento.tsx` | 1290 | ~25 | 5 | mega-form de 5 pasos con setStates por field, sin validación tipada |

**Capa de datos**: ya hay hooks de TanStack Query desde PR FE-2 (`useOptions`, `useAois`, `useExperiments`, `useEvaluatorPresets`, `useMyCounters`, `useCreateStory`). El page todavía usa `getOptions/getAois/postStory` directos.

**5 pasos del wizard** (constantes hoy en `STEP_KEYS`):
1. `config` — modo, modelos, método
2. `plot` — título + texto del plot
3. `characters` — array de personajes
4. `forma` — género + arco
5. `aois` — selección de áreas de interés + preset interleaving

## Supuestos

1. Los hooks de TanStack Query existentes (`useOptions`, `useAois`, etc.) cubren todos los fetches del page. Si falta alguno (ej. `useCounters` para el sidebar) ya existe en `api/queries/stories.ts`.
2. La mutation `useCreateStory` ya existe en `api/mutations/stories.ts` con invalidate de `qk.stories.all()`.
3. El usuario quiere preservar el comportamiento del wizard step-by-step + persistencia en localStorage (lastStoryRequest) + navegación back/forward.
4. El visual del page es complejo pero documentado (`FormAside` con stepper, `CharacterBlock`, `PreviewCard`); preservar todo eso es no-negociable.
5. **CO-19** (cursor pointer): el fix va en `@/components/ui/button` (base classes CVA). Cubre todos los consumers del `<Button>` shadcn de un solo cambio.

## Stack

Mismo del proyecto. **Sin nuevas deps** — `react-hook-form` y `zod` ya están instalados desde PR FE-4 (lo usaron auth schemas).

## Comandos

```bash
docker compose up --build
cd frontend && pnpm test
cd frontend && pnpm exec tsc -b --noEmit
cd frontend && pnpm exec eslint src/
cd frontend && pnpm build
```

## Estructura del proyecto (target tras este PR)

```
frontend/src/
├── schemas/                              [ya existe]
│   ├── story-request.ts                  [NUEVO] Zod schemas por step + global
│   └── story-request.test.ts             [NUEVO] tests del schema
│
├── components/
│   ├── form/
│   │   ├── GenerationFormWizard.tsx      [NUEVO] compound component (Root + Step + StepNav + StepContent)
│   │   ├── GenerationFormWizard.stories.tsx
│   │   ├── GenerationFormWizard.test.tsx
│   │   ├── RubricaForm.tsx               [ya existe — PR FE-5]
│   │   └── index.ts                      [actualizado]
│   ├── ui/
│   │   └── button.tsx                    [MOD — agregar cursor-pointer en base CVA (CO-19)]
│   ├── CharacterBlock.tsx                [REFACTOR — limpiar inline styles si quedan]
│   └── (resto sin cambios)
│
├── pages/
│   └── Requerimiento/                    [NUEVO — split por step]
│       ├── index.tsx                     orquestación + wizard root + RHF (<400 LOC)
│       ├── parts/
│       │   ├── ConfigStep.tsx            (~150 LOC)
│       │   ├── PlotStep.tsx              (~120 LOC)
│       │   ├── CharactersStep.tsx        (~180 LOC)
│       │   ├── FormaStep.tsx             (~100 LOC)
│       │   └── AoisStep.tsx              (~180 LOC)
│       └── shared.ts                     tipos + helpers + INITIAL values
```

**Decisión**: spliteo por step (igual decisión que MisGen). Cada step tiene su propio file + JSX + valida con su slice del Zod schema global.

## Estilo de código

```tsx
// schemas/story-request.ts
import { z } from "zod";

export const characterSchema = z.object({
  name: z.string().trim().min(1, "req.character.nameRequired"),
  age: z.string().trim().min(1, "req.character.ageRequired"),
  trait: z.string().trim().min(1, "req.character.traitRequired"),
  role: z.string().trim().min(1, "req.character.roleRequired"),
});

export const configStepSchema = z.object({
  mode: z.string().min(1, "req.config.modeRequired"),
  model: z.string().min(1, "req.config.modelRequired"),
  judgeModel: z.string().optional(),
  generationMethod: z.string().min(1, "req.config.methodRequired"),
});

export const plotStepSchema = z.object({
  storyTitle: z.string().trim().optional(),
  plotText: z.string().trim().min(20, "req.plot.tooShort"),
});

// ... 1 schema por step ...

export const storyRequestSchema = configStepSchema
  .merge(plotStepSchema)
  .merge(charactersStepSchema)
  .merge(formaStepSchema)
  .merge(aoisStepSchema);

export type StoryRequestForm = z.infer<typeof storyRequestSchema>;
```

```tsx
// components/form/GenerationFormWizard.tsx (compound, state-context-interface)
import { createContext, use, type ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { StoryRequestForm } from "@/schemas/story-request";

interface WizardContextValue {
  form: UseFormReturn<StoryRequestForm>;
  steps: readonly StepKey[];
  currentStep: StepKey;
  goNext: () => void;
  goPrev: () => void;
  goTo: (step: StepKey) => void;
  isStepValid: (step: StepKey) => boolean;
}

const WizardContext = createContext<WizardContextValue | null>(null);

function useWizard() {
  const ctx = use(WizardContext);
  if (!ctx) throw new Error("Wizard.* must be used inside <Wizard.Root>");
  return ctx;
}

export const Wizard = {
  Root: WizardRoot,
  StepNav: WizardStepNav,
  StepContent: WizardStepContent,  // children prop por step key
};
```

## Estrategia de testing

| Archivo | Tests requeridos |
|---|---|
| `schemas/story-request.ts` | Parse valid input → ok; per-step validation; trim + transform; min-length de plot |
| `components/form/GenerationFormWizard.tsx` | render con steps + nav; goNext valida step actual antes; goPrev skip validation; goTo step lejano valida intermedios |
| `pages/Requerimiento/index.tsx` | smoke: render wizard, completar happy path, submit dispara createStory |
| `components/ui/button.tsx` | (sin test — visual confirmation via Storybook + smoke manual) |

## Límites

**Siempre:**
- Visual idéntico al actual (memoria `feedback_refactor_preserve_visual`).
- Tests + typecheck + lint verdes antes de cada commit.
- 1 commit final con `spec` + `plan` + `tasks` (memoria `feedback_sdd_commit_strategy`).
- pnpm (memoria `feedback_shadcn_add`).
- Mutations componen `onSuccess` (no sobreescriben).

**Preguntar primero:**
- Si la migración a RHF rompe la persistencia en localStorage (lastStoryRequest tiene shape específico que el FE serializa al storage).
- Si el wizard compound rompe el comportamiento de navegación back/forward del browser.
- Si CO-19 fix necesita más alcance que solo `<Button>` shadcn (ej. `<button>` HTML crudos).

**Nunca:**
- Cambiar el visual del page o de cualquier step.
- Tocar el shape de `StoryRequestPayload` (es contrato con el backend).
- Co-Authored-By en commits.
- Mergear sin OK explícito.

## Criterios de éxito

1. `pages/Requerimiento/index.tsx` < 400 LOC + cada step < 200 LOC. Total combinado < 1100 LOC (de 1290).
2. Form completamente manejado por `react-hook-form` + `zodResolver`. Cero `useState` por field.
3. `schemas/story-request.ts` exporta Zod schemas per-step + global merge.
4. `components/form/GenerationFormWizard.tsx` es compound component reusable.
5. Cero `fetchJson` directo en `pages/Requerimiento/`: todas las llamadas pasan por hooks de `api/`.
6. CO-19 cerrado: hover sobre cualquier `<Button>` muestra cursor pointer.
7. Suite tests: +15 nuevos (schemas + wizard + smoke), todos green.
8. Comparación visual pixel-equivalent contra `refactor/fe-architecture` en `/requerimiento`.

## Preguntas abiertas

(Ninguna — scope "Full" confirmado por usuario.)

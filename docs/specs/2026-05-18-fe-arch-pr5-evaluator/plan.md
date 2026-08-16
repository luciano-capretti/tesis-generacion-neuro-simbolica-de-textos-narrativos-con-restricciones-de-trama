# Plan — PR FE-5: Refactor EvaluatorApp + RubricaForm

> Implementación del [spec](./spec.md). 11 commits, ~3000 LOC modificadas (incluye deletions netas grandes).

## Estructura final

```
frontend/src/
├── api/
│   ├── queries/
│   │   └── evaluator.ts             [NUEVO] useEvaluatorPresets()
│   ├── mutations/
│   │   └── evaluator.ts             [NUEVO] useRequestPair(), useSubmitEvaluation()
│   └── keys.ts                       [EDIT] +qk.evaluator namespace
├── components/
│   ├── evaluator/                    [NUEVO]
│   │   ├── BrandHeader.tsx
│   │   ├── AsideBookStack.tsx
│   │   ├── Landing/
│   │   │   ├── Landing.tsx
│   │   │   ├── PresetPager.tsx
│   │   │   ├── CharacterEditor.tsx
│   │   │   └── index.ts
│   │   ├── pair/
│   │   │   ├── PresetContextBar.tsx
│   │   │   ├── StoryCard.tsx
│   │   │   ├── FolioRail.tsx
│   │   │   └── index.ts
│   │   ├── rubric/
│   │   │   ├── RubricCard.tsx        ← wrappea RubricaForm + label "Cuento I/II"
│   │   │   ├── ScoreCell.tsx
│   │   │   ├── SubmitBar.tsx
│   │   │   └── index.ts
│   │   ├── outcome/
│   │   │   ├── ThankYou.tsx
│   │   │   ├── Farewell.tsx
│   │   │   └── index.ts
│   │   ├── dev/                       ← lazy import, solo si IS_DEV
│   │   │   ├── DevPairTypeBar.tsx
│   │   │   ├── DevSidePanel.tsx
│   │   │   ├── DevDebugPanel.tsx
│   │   │   └── index.ts
│   │   ├── helpers.ts                 [NUEVO] emptyScores, isComplete, presetToOverrides, toRoman
│   │   ├── constants.ts               [NUEVO] SESSION_GOAL, EVAL_COUNT_STORAGE_KEY, PAIR_TYPE_CHOICES, IS_DEV
│   │   └── index.ts                   [NUEVO] barrel
│   ├── form/                          [NUEVO]
│   │   ├── RubricaForm.tsx
│   │   ├── RubricaForm.stories.tsx
│   │   ├── RubricaForm.test.tsx
│   │   └── index.ts
│   └── primitives/
│       └── HeroSection/               [BORRAR] (CO-15: 2 PRs sin consumer)
├── hooks/
│   └── useEvaluatorFlow.ts            [NUEVO] consolida 18 useState + side effects
├── pages/
│   └── EvaluatorApp.tsx               [REFACTOR] 1917 → <350 LOC, solo orquestación
├── types/
│   └── evaluator.ts                   [NUEVO] Phase, PairTypeChoice, ScoreState (movidos de page)
├── lib/api.ts                         [EDIT] borrar getPublicPresets, postPublicPair, postPublicPairEvaluation
└── components/index.ts                [EDIT] remover HeroSection si estaba exportado

assets/mocks/05-evaluator-flow.html    [NUEVO]
```

## Decisiones técnicas

### 1. `useEvaluatorFlow` shape

State + actions + meta interface (mismo patrón que `ConfirmDialog` context):

```ts
interface EvaluatorFlowState {
  phase: Phase;                       // "idle" | "loading-pair" | "evaluating" | "submitting" | "thanks" | "farewell"
  pair: PublicPairResponse | null;
  scoresA: ScoreState;
  scoresB: ScoreState;
  evaluatedCount: number;             // persisted en localStorage
  selectedPresetId: string | null;
  charactersOverride: PublicCharacterOverride[];
  plotOverride: string;
  evalPresetSnapshot: PublicPreset | null;
  pairTypeChoice: PairTypeChoice;     // dev override
}

interface EvaluatorFlowActions {
  selectPreset: (presetId: string | null) => void;
  setCharactersOverride: (chars: PublicCharacterOverride[]) => void;
  setPlotOverride: (plot: string) => void;
  setPairTypeChoice: (choice: PairTypeChoice) => void;          // dev only
  requestPair: () => Promise<void>;                              // ataca useRequestPair
  setScoreA: (dim: RubricKey, val: number) => void;
  setScoreB: (dim: RubricKey, val: number) => void;
  submit: () => Promise<void>;                                   // ataca useSubmitEvaluation
  again: () => void;                                              // arrancar otro pair desde thanks
  reset: () => void;                                              // farewell → vuelve a idle
}

export function useEvaluatorFlow(): {
  state: EvaluatorFlowState;
  actions: EvaluatorFlowActions;
  presetsQuery: UseQueryResult<PublicPreset[]>;
};
```

El hook devuelve también `presetsQuery` para que el Landing pueda mostrar loading skeleton.

LocalStorage parse con `evaluatorFingerprintSchema` (ya creado en PR FE-2 — verificar).

### 2. `RubricaForm` API

```tsx
interface RubricaFormProps {
  scores: ScoreState;
  onChange: (dim: RubricKey, val: number) => void;
  side?: "A" | "B";                    // visual: "Cuento I" / "Cuento II"
  disabled?: boolean;
  showLabels?: boolean;                // default true; PR FE-6 (Evaluacion) podría pasarlo a false
  ref?: Ref<HTMLDivElement>;
}
```

Compound interno (RubricCard + ScoreCell por dimensión) pero la API pública es flat — los compound subcomponentes son detalle de implementación. Esto es porque el consumer no necesita componer; siempre quiere las 5 dimensiones juntas.

`RUBRIC_KEYS` se importa de `types/evaluator.ts` (movido desde `lib/api`).

### 3. API layer

`api/queries/evaluator.ts`:
```ts
export const evaluatorKeys = {
  all: ["evaluator"] as const,
  presets: () => [...evaluatorKeys.all, "presets"] as const,
};

export function useEvaluatorPresets() {
  return useQuery({
    queryKey: evaluatorKeys.presets(),
    queryFn: () => apiClient.get<PublicPreset[]>("/api/public/presets"),
    staleTime: 5 * 60_000,             // presets cambian raro
  });
}
```

`api/mutations/evaluator.ts`:
```ts
export function useRequestPair(opts?: ...) {
  return useMutation({
    mutationFn: (input: RequestPairInput) =>
      apiClient.post<PublicPairResponse>("/api/public/pair", input),
    ...opts,
  });
}

export function useSubmitEvaluation(opts?: ...) {
  return useMutation({
    mutationFn: (input: SubmitEvalInput) =>
      apiClient.post<void>("/api/public/pair/evaluate", input),
    ...opts,
  });
}
```

Borrar de `lib/api.ts`:
- `getPublicPresets`
- `postPublicPair`
- `postPublicPairEvaluation`

Mover a `types/evaluator.ts`:
- `PublicPreset`, `PublicPairResponse`, `PublicPairType`, `PublicPairDebug`, `PublicPairSideDebug`, `PublicCharacterOverride`, `RubricKey`, `RubricScores`, `RUBRIC_KEYS`

### 4. Dev panel lazy

`evaluator/dev/index.ts` se importa con `lazy()`:

```tsx
const DevPanel = IS_DEV ? lazy(() => import("@/components/evaluator/dev")) : null;

// En render:
{IS_DEV && DevPanel ? <Suspense fallback={null}><DevPanel ... /></Suspense> : null}
```

Esto asegura que el bundle de prod (con `IS_DEV=false`) tree-shake-ee `evaluator/dev/*`.

### 5. CO-15: drop `HeroSection`

Borrar en el último commit del PR (después de migrar todo lo necesario). Tareas:
- `rm -rf src/components/primitives/HeroSection/`
- Remover export de `src/components/primitives/index.ts`
- Verificar `pnpm typecheck` + `pnpm lint` clean

Si en algún commit aparece que EvaluatorApp encajaba con HeroSection, cancelar el drop y montarlo. Pero según el visual auditado, no encaja (BrandHeader + AsideBookStack tienen layout custom).

## Plan de commits

| # | Commit | Toca | Tamaño aprox |
|---|---|---|---|
| 1 | `docs(specs): SPECIFY+PLAN+TASKS del PR FE-5` | `docs/specs/2026-05-18-fe-arch-pr5-evaluator/*` | ~600 |
| 2 | `feat(fe): mock HTML del PR FE-5 (evaluator flow)` | `assets/mocks/05-*.html` + README | ~400 |
| 3 | `feat(fe): types/evaluator + api/queries/evaluator + api/mutations/evaluator` | `types/evaluator.ts`, `api/{queries,mutations}/evaluator.ts`, `api/keys.ts` | ~250 |
| 4 | `feat(fe): components/form/RubricaForm + story + test` | `components/form/*` | ~300 |
| 5 | `feat(fe): hooks/useEvaluatorFlow consolidando 18 useState` | `hooks/useEvaluatorFlow.ts` + test | ~350 |
| 6 | `refactor(fe): extraer evaluator/{BrandHeader,AsideBookStack,helpers,constants}` | `components/evaluator/*.tsx` (sin tocar page todavía) | ~400 |
| 7 | `refactor(fe): extraer evaluator/Landing/* (PresetPager, CharacterEditor)` | `components/evaluator/Landing/*` | ~500 |
| 8 | `refactor(fe): extraer evaluator/{pair,rubric,outcome}/*` | resto de componentes | ~700 |
| 9 | `refactor(fe): extraer evaluator/dev/* con lazy import` | `components/evaluator/dev/*` | ~250 |
| 10 | `refactor(fe): EvaluatorApp.tsx a <350 LOC + borrar lib/api funcs` | `pages/EvaluatorApp.tsx`, `lib/api.ts` | ~1500 deletions, ~300 insertions |
| 11 | `chore(fe): drop HeroSection (CO-15: 2 PRs sin consumer)` | `components/primitives/HeroSection/*` + index | ~100 deletions |

Total estimado: ~3000 LOC modificadas, neto ~1500 deletions (la page se achica mucho).

## Verificación pre-PR

- `pnpm typecheck` 0 errores
- `pnpm lint` 0 errores
- `pnpm test --run` ~80+ tests pasando (los actuales + ~10 nuevos)
- `pnpm build` clean; bundle de prod sin `evaluator/dev/*` (verificar con `pnpm build --analyze` si está disponible)
- Smoke manual `/`:
  - Onboarding aparece
  - Cierro onboarding → Landing visible
  - Selecciono preset → "Generar par" habilitado
  - Click "Generar par" → loading → pair view (Cuento I + II side-by-side)
  - DotsRating en las 5 dimensiones de cada cuento
  - "Enviar evaluación" → confirm dialog → submit → Thank you
  - Tras 3 evaluaciones → Farewell
  - Reload → mantiene `evaluatedCount` en localStorage
- (Si `IS_DEV=true`) Dev panel visible con pair_type override + sidepanel debug

## Preguntas / decisiones a confirmar

1. **`useEvaluatorFlow` retorna `presetsQuery` o solo el array?** Sugerencia: retornar el query entero para que el Landing pueda mostrar loading skeleton.
2. **`RubricaForm` props con `side?: "A" | "B"` o sin?** Sugerencia: con prop, el componente decide el label "Cuento I"/"Cuento II" via i18n basado en el lado.
3. **Lazy import del dev panel**: ¿usamos `lazy()` + Suspense o un dynamic `import()` condicional?** Sugerencia: `lazy()` + Suspense (es el patrón canónico de React).
4. **Borrar `HeroSection` en este PR o esperar 1 PR más?** Sugerencia: borrar (CO-15 dice exactamente 2 PRs sin consumer = drop).
5. **`evaluator/helpers.ts` vs `lib/evaluator-utils.ts`?** Sugerencia: `helpers.ts` co-located bajo `components/evaluator/` porque son helpers específicos del flow del evaluator.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| 11 commits incrementales pueden romper TypeScript entre commits | Cada commit corre typecheck antes; si algún commit deja temporalmente `lib/api` y `api/queries` ambos, mantener temporal cross-import |
| Refactor de la page concentra el cambio masivo en commit 10 (~1500 deletions) | Por eso commits 6-9 dejan los sub-componentes listos antes; el commit 10 sólo borra del archivo viejo y lo cablea |
| Bundle prod incluye `evaluator/dev/*` aunque `IS_DEV=false` | Verificar con `pnpm build` y revisar `dist/assets/`; si están, ajustar el lazy split |
| Tests integration con MSW fallan por cambio de API call shape | Re-leer api/client.ts y validar que `apiClient.post()` espera el shape correcto |
| `useEvaluatorFlow` se vuelve god-hook >200 LOC | Si pasa, splitear en `useEvaluatorPair` + `useEvaluatorScoring` |

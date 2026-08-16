# Spec — PR FE-5: Refactor EvaluatorApp + RubricaForm

> **Rama**: `refactor/fe-arch-pr5-evaluator` (sale de `refactor/fe-architecture` post-merge PR FE-4)
> **Fecha**: 2026-05-18
> **Origen**: paso 5 del plan padre — peor offender del audit FE-1 (1917 LOC en una sola page).

## Por qué

`pages/EvaluatorApp.tsx` mide **1917 LOC** y concentra el flow público del evaluador (`/`): onboarding → preset picker → pair view → rubrica scoring → submit → thank you / farewell. Tiene 27 funciones internas declaradas en el mismo archivo, 18 `useState` en el main component, 63 `style={{}}` inline y todavía importa de `lib/api` legacy (no migró a TanStack Query en PR FE-2 porque era page grande).

Visual está **bien y se queda calcado** — el refactor es de código:

1. Splitear las 27 funciones internas en módulos bajo `components/evaluator/`.
2. Encapsular el flow + side effects en un hook `useEvaluatorFlow()`.
3. Migrar `lib/api` (`getPublicPresets`, `postPublicPair`, `postPublicPairEvaluation`) a `api/queries/evaluator.ts` + `api/mutations/evaluator.ts`.
4. Crear `<RubricaForm>` primitive reutilizable (también lo va a usar Evaluacion en PR FE-6).
5. Sub-componentes pequeños (cada uno <300 LOC).

## Estado actual a atacar

| Métrica | Valor | Target |
|---|---|---|
| `EvaluatorApp.tsx` LOC | 1917 | <350 (orquestación) |
| `useState` en main | 18 | <5 (resto en `useEvaluatorFlow`) |
| `style={{}}` inline | 63 | 0 (excepto gradientes dinámicos justificados) |
| `lib/api` imports | 6 | 0 (todo via `api/queries` + `api/mutations`) |

Componentes ya separados como funciones internas (extracción mecánica a archivos):

- `BrandHeader`, `AsideBookStack`, `CharacterEditor`, `PresetPager`, `Landing`, `PresetContextBar`
- `StoryCard`, `RubricCard`, `ScoreCell`, `SubmitBar`, `FolioRail`
- `ThankYou`, `Farewell`
- `DevPairTypeBar`, `DevSidePanel`, `DevDebugPanel`

## Qué entrega este PR

### 1. Estructura `components/evaluator/`

```
components/evaluator/
├── BrandHeader.tsx
├── AsideBookStack.tsx
├── Landing/
│   ├── Landing.tsx                  ← onboarding + preset picker + character editor
│   ├── PresetPager.tsx
│   ├── CharacterEditor.tsx
│   └── index.ts
├── pair/
│   ├── PresetContextBar.tsx
│   ├── StoryCard.tsx
│   ├── FolioRail.tsx
│   └── index.ts
├── rubric/
│   ├── RubricCard.tsx               ← refactor: usa RubricaForm internamente
│   ├── ScoreCell.tsx
│   ├── SubmitBar.tsx
│   └── index.ts
├── outcome/
│   ├── ThankYou.tsx
│   ├── Farewell.tsx
│   └── index.ts
├── dev/                              ← solo se importa cuando IS_DEV=true
│   ├── DevPairTypeBar.tsx
│   ├── DevSidePanel.tsx
│   ├── DevDebugPanel.tsx
│   └── index.ts
└── index.ts                          ← barrel
```

### 2. `<RubricaForm>` primitive (compartido con PR FE-6)

`components/form/RubricaForm.tsx` — render de las 5 dimensiones de la rúbrica con `DotsRating` por dimensión, scoring 1-10.

**API**:
```tsx
<RubricaForm
  scores={scoresA}
  onChange={setScoresA}
  notes={notesA}
  onNotesChange={setNotesA}
  disabled={submitting}
  layout="card"          // "card" (default) | "inline"
/>
```

Vive en `components/form/` (no en `primitives/`) porque tiene lógica de dominio (las 5 dimensiones específicas). PR FE-6 lo reusa en `Evaluacion.tsx`.

### 3. Hook `useEvaluatorFlow()`

`hooks/useEvaluatorFlow.ts` — encapsula:

- `phase: "idle" | "loading-pair" | "scoring" | "submitting" | "thanks" | "farewell"`
- `pair: PublicPairResponse | null`
- `scoresA, scoresB, notesA, notesB`
- `evaluatedCount` con persistencia en localStorage (key `tesis-evaluator-session-count`)
- `selectedPresetId`, `charactersOverride`
- `actions: { selectPreset, requestPair, updateScore, submit, again, reset }`

El main `EvaluatorApp.tsx` consume el hook + renderiza el shell + delega a sub-componentes. El hook tiene los 18 `useState` actuales del main consolidados.

### 4. Migración a TanStack Query

`api/queries/evaluator.ts`:
- `useEvaluatorPresets()` — `qk.evaluator.presets()` → GET `/api/public/presets`
- `evaluatorKeys` en `api/keys.ts`

`api/mutations/evaluator.ts`:
- `useRequestPair()` — POST `/api/public/pair`
- `useSubmitEvaluation()` — POST `/api/public/pair/evaluate`

Borrar de `lib/api.ts` (que sigue como legacy holdover): `getPublicPresets`, `postPublicPair`, `postPublicPairEvaluation` + tipos asociados (mover a `types/api.ts` o `types/domain.ts` según corresponda).

### 5. `style={{}}` → tokens DS

Los 63 inline styles se mueven a clases Tailwind con tokens. Mismo principio que PR FE-4: cero hex, cero `oklch()` literal salvo donde haya justificación deliberada (con comentario WHY).

### 6. CO-15: consumer de `BreadcrumbsAuto`

EvaluatorApp es página única (`/`) sin nested routes → **no usa BreadcrumbsAuto**. La verificación queda pendiente para PR FE-8 (AdminShell). Documento en este PR que ya pasó 1 PR sin consumer, queda 1 más antes de drop.

### 7. CO-15: consumer de `HeroSection`

EvaluatorApp tiene un landing con visual editorial custom (`BrandHeader` + `AsideBookStack` + `Landing` con specimen) que **no encaja con `HeroSection` genérico**. Mismo motivo que Home: layout editorial fuerte, hero genérico forzaría rediseño. **Drop `HeroSection` al final de este PR** (CO-15 ya advirtió la regla).

### 8. Tests

- **Unit**: `useEvaluatorFlow.test.tsx` (phases transitions, localStorage persistence, submit flow), `components/form/RubricaForm.test.tsx` (5 dims, scoring valid range, notes).
- **Integration**: `pages/EvaluatorApp.test.tsx` (render landing + select preset + request pair via MSW + score → submit → thank you).
- **E2E** (carry-over si scope lo permite): `tests/e2e/specs/evaluator-public.spec.ts` — fingerprint → preset → pair → score → submit → farewell tras 3 evaluaciones.

### 9. Mock HTML

`assets/mocks/05-evaluator-flow.html` — review visual de las fases (idle → scoring → thanks). Tokens inline.

## Criterios de aceptación

- [ ] `EvaluatorApp.tsx` <350 LOC (solo orquestación + shell).
- [ ] Ningún archivo bajo `components/evaluator/` >300 LOC.
- [ ] 0 `lib/api` imports en EvaluatorApp ni sub-componentes.
- [ ] 0 `style={{}}` inline (excepción documentada si aparece).
- [ ] `RubricaForm` exportado y con story Storybook.
- [ ] `useEvaluatorFlow` consolida los 18 `useState` actuales en un hook.
- [ ] Visual end-to-end calcado al actual (smoke manual: `/` → idle, click "Empezar" → preset, "Generar par" → pair view, scoring → submit → thank you).
- [ ] `HeroSection` borrado de `components/primitives/` (no encontró consumer en 2 PRs).
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test --run`, `pnpm build` → 0 errores.
- [ ] Stories nuevas (`RubricaForm`, `Landing`, `PresetContextBar`, `StoryCard`, `SubmitBar`) sin axe-core violations.

## Fuera de scope

- Refactor de `Evaluacion.tsx` — usa `RubricaForm` que se crea acá, pero la migración de Evaluacion es PR FE-6.
- Refactor de `lib/api.ts` completo — solo se migran las 3 funciones del evaluador; el resto sigue para sus PRs respectivos.
- AdminShell, BreadcrumbsAuto consumer — sigue para PR FE-8.
- E2E completo del flow del evaluator — si el budget no alcanza, queda como carry-over.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Refactor de la página más compleja del FE rompe edge cases (timing del onboarding, persistencia en localStorage, dev panel debug) | Tests integration con MSW que cubren happy path + edge cases (preset sin pair, error 500, farewell tras 3 evaluaciones); smoke manual exhaustivo |
| `useEvaluatorFlow` queda como god-hook | Si supera 200 LOC, dividir en `useEvaluatorPair`, `useEvaluatorPresets`, `useEvaluatorScoring` |
| Migración a TanStack Query cambia el comportamiento de loading/error states que el visual asume | Mantener los mismos timings + estados de UI; comparar contra el current behavior en smoke |
| Migración rompe el campo `fingerprint` en localStorage (cambio de shape) | Usar el schema Zod ya creado en PR FE-2 (`schemas/evaluator-fingerprint.ts`) — no cambiar shape sin schema migration |
| Dev panel (`IS_DEV`) deja import-side-effects en prod build | Verificar bundle size: si `evaluator/dev/*` se importan estáticamente, lazy import; verificar que `tree-shaking` los borra cuando `IS_DEV=false` |

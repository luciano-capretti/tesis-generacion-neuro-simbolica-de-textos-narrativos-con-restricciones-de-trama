# TASKS: Refactor integral del frontend

**Spec:** [`spec.md`](./spec.md)
**Plan:** [`plan.md`](./plan.md)
**Rama:** `refactor/fe-architecture`
**Estado:** TASKS (pendiente OK humano antes de IMPLEMENT).

## Convenciones

- **Una task = un commit** (cuando es código) o una verificación (cuando es validación).
- Acceptance criteria SIEMPRE testeable con comando concreto.
- Cada **PR** tiene su propia carpeta SDD (`docs/specs/2026-05-XX-fe-arch-prN-<slug>/`) creada al arrancar el PR. Este `tasks.md` global lista los PRs y sus tasks principales; el detalle granular vive en la spec del PR.
- **Reglas no negociables (input del humano):**
  1. Mantener UI funcional en cada PR (cero regresión de flow).
  2. Tests + lint + typecheck verdes antes de cada merge.
  3. Sin `Co-Authored-By` en commits.
  4. Mergear solo con OK explícito.
  5. Rebase semanal sobre `refactor/db-restructure`.

---

## PR 1 — Foundation (tooling, deps, estructura)

**Spec específico**: `docs/specs/2026-05-17-fe-arch-pr1-foundation/`
**Tamaño estimado**: ~600 LOC modificadas (mostly config + moves)

### Task 1.1 — Crear rama + assets/mocks
- **Acceptance**:
  - `git branch --show-current` → `refactor/fe-architecture`
  - `assets/mocks/README.md` existe
- **Commit**: parte del 1.2 (no commit propio)

### Task 1.2 — Generar SDD del PR 1
- **Archivos**: `docs/specs/2026-05-17-fe-arch-pr1-foundation/{spec,plan,tasks}.md`
- **Acceptance**: 3 archivos siguiendo convención del proyecto.
- **Commit**: `docs(specs): SDD del PR FE-arch-1 (foundation)`

### Task 1.3 — Instalar deps nuevas
- **Acceptance**:
  ```bash
  cd frontend && pnpm add @tanstack/react-query @tanstack/react-query-devtools
  cd frontend && pnpm add -D prettier prettier-plugin-tailwindcss \
    eslint-plugin-jsx-a11y openapi-typescript msw \
    @testing-library/react @testing-library/user-event @testing-library/jest-dom \
    @types/node
  ```
  - `package-lock.json` actualizado
  - `pnpm build` sigue pasando
- **Commit**: `feat(fe): instalar deps base del refactor (TQ, prettier, jsx-a11y, tests, codegen)`

### Task 1.4 — Eliminar deps huérfanas
- **Acceptance**:
  ```bash
  cd frontend && pnpm remove @iconify/react @tanstack/react-router @types/react-router-dom
  ```
  - `pnpm build` sigue pasando
  - grep `@iconify`, `@tanstack/react-router` en src/ → 0 ocurrencias (si las hay, removerlas)
- **Commit**: `chore(fe): eliminar deps huérfanas (@iconify/react, @tanstack/react-router, @types/react-router-dom)`

### Task 1.5 — Configurar Prettier
- **Archivos**: `frontend/.prettierrc.json`, `frontend/.prettierignore`, `frontend/package.json` (scripts)
- **Acceptance**:
  - `.prettierrc.json` con `prettier-plugin-tailwindcss` activado
  - Scripts `format` y `format:check` en `package.json`
  - `pnpm format` aplicado a `frontend/src/**/*.{ts,tsx,css,json}` (1 commit con todo el reformat)
  - `pnpm format:check` clean
- **Commit 1**: `chore(fe): config Prettier + plugin Tailwind class sorting`
- **Commit 2**: `style(fe): aplicar Prettier al codebase (auto-format)`

### Task 1.6 — Configurar eslint-plugin-jsx-a11y
- **Archivos**: `frontend/eslint.config.js`
- **Acceptance**:
  - Plugin agregado con preset `recommended`
  - Reglas core (`alt-text`, `anchor-has-content`, `aria-props`, `label-has-associated-control`) como `warn` inicialmente
  - `pnpm lint` sigue pasando (warnings sí, errors no)
- **Commit**: `chore(fe): habilitar eslint-plugin-jsx-a11y (warn inicial)`

### Task 1.7 — Crear estructura de carpetas
- **Acceptance**: estos paths existen (con `.gitkeep` si están vacíos):
  - `frontend/src/api/{queries,mutations}/`
  - `frontend/src/hooks/`
  - `frontend/src/schemas/`
  - `frontend/src/types/`
  - `frontend/src/providers/`
  - `frontend/src/test/`
  - `frontend/src/components/{primitives,layout,feedback,story,form,data,navigation,evaluator,onboarding}/`
  - `frontend/src/lib/constants/`
- **Commit**: `chore(fe): crear estructura de carpetas del refactor (placeholders)`

### Task 1.8 — Mover hooks de lib/ a hooks/
- **Acceptance**:
  - Mover: `lib/useDelayedEvalNavigation.ts`, `lib/useFocusTrap.ts`, `lib/useListDensity.ts`, `lib/useMediaQuery.ts`, `lib/useReducedMotion.ts`, `lib/useSimulatedProgress.ts`, `lib/useTransitionNavigate.ts` → `hooks/`
  - Re-export temporal desde `lib/use*.ts` (1 línea cada uno: `export * from "@/hooks/useX"`) para no romper imports actuales
  - `pnpm build` pasa
  - `pnpm typecheck` pasa
- **Commit**: `refactor(fe): mover hooks de lib/ a hooks/ (re-export temporal)`

### Task 1.9 — Extraer constantes a lib/constants/
- **Archivos**: `lib/constants/{note-colors,modes,steps,routes}.ts`
- **Acceptance**:
  - `NOTE_COLORS` (de `MisGeneraciones`/`Evaluacion`) en `lib/constants/note-colors.ts`
  - `MODE_LABELS` en `lib/constants/modes.ts`
  - `STEP_KEYS` (de `Requerimiento`) en `lib/constants/steps.ts`
  - `ROUTES` (strings de paths tipadas) en `lib/constants/routes.ts`
  - Cada uso actual reemplazado por import desde constants
  - `pnpm build` y `typecheck` pasan
- **Commit**: `refactor(fe): extraer magic strings/arrays a lib/constants/`

### Task 1.10 — Script de codegen-openapi
- **Archivos**: `frontend/scripts/codegen-openapi.mjs`, `frontend/package.json` (script `codegen`)
- **Acceptance**:
  - Script descarga `http://127.0.0.1:8000/openapi.json` (con fallback URL configurable por env)
  - Genera `frontend/src/types/api.gen.ts` con `openapi-typescript`
  - Error claro si docker no está up
  - `pnpm codegen` corre sin error contra docker up
- **Commit**: `feat(fe): script de codegen de tipos backend (openapi-typescript)`

### Task 1.11 — Stubs de types/
- **Archivos**: `frontend/src/types/{api.gen.ts (vacío), api.ts, domain.ts, ui.ts}`
- **Acceptance**:
  - `api.gen.ts` con contenido inicial vacío o el generado por 1.10
  - `api.ts` re-exporta lo de api.gen.ts (queda listo para uso en PR 2)
  - `domain.ts` con un type básico (ej: `export type ID = string`)
  - `ui.ts` con un type básico (ej: `export type Size = "sm" | "md" | "lg"`)
- **Commit**: `feat(fe): stubs iniciales de types/ (api, domain, ui)`

### Task 1.12 — Mock inicial en assets/mocks/
- **Archivos**: `assets/mocks/01-overview.html`, `assets/mocks/README.md` (update)
- **Acceptance**:
  - HTML estático autocontenido con paleta + tipografía del DS (tokens copiados al `<head>` o link a CSS común)
  - Muestra: paleta de colores oklch, escala tipográfica Fraunces/Geist, radii, shadows
  - README actualizado con índice y cómo abrir
- **Commit**: `chore(mocks): overview del DS actual en assets/mocks/`

### Task 1.13 — Verificación final del PR 1
- **Acceptance**:
  - `cd frontend && pnpm build` → 0 errors
  - `cd frontend && pnpm typecheck` → 0 errors
  - `cd frontend && pnpm lint` → 0 errors (warnings aceptables)
  - `cd frontend && pnpm format:check` → clean
  - `cd frontend && pnpm codegen` → genera tipos sin error contra docker up
  - `docker compose up --build` → app levanta y todas las páginas funcionan idénticas (smoke manual: /, /login, /dashboard, /requerimiento, /mis-generaciones, /evaluacion, /evaluadores, /admin, /documentacion)
- **No requiere commit** (es verificación).

---

## PR 2 — Capa de datos (TanStack Query + API client + tipos generados)

**Spec específico**: `docs/specs/2026-05-XX-fe-arch-pr2-data-layer/`
**Tamaño estimado**: ~1200 LOC

### Tasks principales
- 2.1 Configurar QueryProvider + devtools
- 2.2 Componer AppProviders y simplificar App.tsx (<80 LOC)
- 2.3 Crear ApiClient module en `api/client.ts`
- 2.4 Splittear `lib/api.ts` en `api/queries/{auth,options,stories,evaluator,evaluation,admin}.ts`
- 2.5 Crear `api/mutations/*.ts`
- 2.6 Crear `api/keys.ts` con queryKey factories tipados
- 2.7 Generar tipos backend con `pnpm codegen` (commit del `types/api.gen.ts`)
- 2.8 Crear schemas Zod: `schemas/{evaluator-fingerprint,last-story-request}.ts`
- 2.9 Setup test infra: `test/{setup.ts,handlers.ts,render.tsx,factories/}`
- 2.10 Migrar `pages/Home.tsx` a TQ
- 2.11 Migrar `pages/Acceso.tsx` a TQ (sin tocar layout, solo data layer)
- 2.12 Migrar `pages/Documentacion.tsx` a TQ
- 2.13 Eliminar re-exports temporales de hooks (cleanup del PR 1)
- 2.14 Tests: unit de `api/client`, `schemas/evaluator-fingerprint`; integration de `pages/Home`
- 2.15 Verificación final

---

## PR 3 — Design system primitives + Storybook scaling

**Spec específico**: `docs/specs/2026-05-XX-fe-arch-pr3-primitives/`
**Tamaño estimado**: ~1000 LOC nuevas + stories

### Tasks principales
- 3.1 Instalar shadcn faltantes: `form`, `radio-group`, `checkbox`, `switch`, `breadcrumb`, `pagination`, `accordion`, `hover-card`, `context-menu`, `sidebar`, `calendar`, `drawer`
- 3.2 Crear `<Field>` compound (`Field.Root`, `Field.Label`, `Field.Description`, `Field.Control`, `Field.Error`)
- 3.3 Crear `<FormRow>`, `<SectionHeader>`
- 3.4 Refactor `<EmptyState>` como primitive del DS
- 3.5 Crear `<ConfirmDialog>` (AlertDialog wrapper)
- 3.6 Crear `<UnsavedChangesGuard>` + hook `useUnsavedChanges`
- 3.7 Crear `<Tag>` (reemplazo de Chip)
- 3.8 Refactor `<PageShell>` con slots de header/breadcrumbs
- 3.9 Eliminar wrappers: `Chip`, `Button` custom, `SelectDropdown`, `Field` actual; migrar usos
- 3.10 Storybook: 1 story por primitive + showcase de variantes shadcn nuevas (>=10 stories)
- 3.11 Generar `frontend/DESIGN.md` con skill `design-md`
- 3.12 Mock: `assets/mocks/03-primitives-showcase.html`
- 3.13 Tests unitarios de cada primitive
- 3.14 Verificación final

---

## PR 4 — Layouts compartidos + AppShell + a11y baseline

**Spec específico**: `docs/specs/2026-05-XX-fe-arch-pr4-layouts/`
**Tamaño estimado**: ~800 LOC

### Tasks principales
- 4.1 Crear `<AppShell>` (AppTop + content + Colophon)
- 4.2 Refactor `<AuthShell>` (eliminar inline gradient)
- 4.3 Crear `<AdminShell>` con shadcn sidebar
- 4.4 Refactor `<AppTop>` con shadcn navigation-menu
- 4.5 Crear `<BreadcrumbsAuto>`
- 4.6 Crear `<HeroSection>`
- 4.7 Schema Zod `schemas/auth.ts` (login + registro)
- 4.8 Refactor `pages/Acceso.tsx` (539→<200 LOC) con AuthShell + RHF + Zod
- 4.9 Refactor `pages/Home.tsx` (309→<180 LOC) con HeroSection + grid de FlowCards
- 4.10 A11y sweep: axe-core sin violations en /, /login, /registro, /dashboard
- 4.11 Subir reglas core de jsx-a11y a `error`
- 4.12 Mocks: `assets/mocks/04-{acceso,home-auth,app-shell}.html`
- 4.13 Tests: unit (`AppShell`, `BreadcrumbsAuto`, `HeroSection`); integration (`pages/Acceso`, `pages/Home`)
- 4.14 E2E: `tests/e2e/auth.spec.ts` (login + registro + logout)
- 4.15 Verificación final

---

## PR 5 — Refactor EvaluatorApp

**Spec específico**: `docs/specs/2026-05-XX-fe-arch-pr5-evaluator/`
**Tamaño estimado**: ~1500 LOC nuevas + ~1500 eliminadas

### Tasks principales
- 5.1 Splittear `EvaluatorApp.tsx` (1939→<350 LOC) en `components/evaluator/`:
  - `EvaluatorOnboarding`, `EvaluatorPresetPicker`, `EvaluatorPairView`, `EvaluatorRubricaPanel`, `EvaluatorHelp`, `EvaluatorDebugPanel`
- 5.2 Crear `<RubricaForm>` (compartido con Evaluacion, 5 dims con DotsRating o Slider)
- 5.3 Hook `useEvaluatorFlow()` (fase + sortear pair_type)
- 5.4 Schema Zod `schemas/rubrica.ts`
- 5.5 Migrar a TQ: `api/queries/evaluator.ts` (`useEvaluatorPresets`, `useEvaluatorPair`), `api/mutations/evaluator.ts` (`useSubmitScores`)
- 5.6 Refactor Dialog imperativo a shadcn Dialog con prop `open`
- 5.7 Validar fingerprint con Zod
- 5.8 Suspense + Error boundaries por sección
- 5.9 Mocks: `assets/mocks/05-evaluator-{onboarding,pair-view,rubrica,mobile}.html`
- 5.10 Tests: unit (`RubricaForm`, `useEvaluatorFlow`, `EvaluatorPairView`); E2E (`evaluator-public.spec.ts`)
- 5.11 Verificación final

---

## PR 6 — Refactor MisGeneraciones + Evaluacion (split + dedup)

**Spec específico**: `docs/specs/2026-05-XX-fe-arch-pr6-mis-generaciones-evaluacion/`
**Tamaño estimado**: ~2000 LOC nuevas + ~3000 eliminadas

### Tasks principales
- 6.1 Splittear `MisGeneraciones.tsx` (2370 LOC) en `pages/app/MisGeneraciones/`:
  - `index.tsx` (list, <300 LOC), `Detail.tsx` (<350 LOC)
  - `parts/{ShelfPanel,GenerationDetailToolbar,RevisionsTimeline,SuggestionsPanel,ExportMenu}`
  - `hooks/{useMyGenerationsList,useGenerationDetail,useRevisionHistory}`
- 6.2 Splittear `Evaluacion.tsx` (925→<300 LOC) reutilizando `RubricaForm` (PR 5) y `StoryReader` (nuevo en este PR)
- 6.3 Crear `<StoryReader>` en `components/story/` (visor con marks/notes/highlights)
- 6.4 Crear `<MarkBubble>` refactor (selección DOM + Zod schema)
- 6.5 Crear `<StoryCard>` único (reemplaza PreviewCard + MyGenerationListItem)
- 6.6 Refactor `<RevisionDiff>` sin `dangerouslySetInnerHTML` (XSS fix)
- 6.7 Virtualización de Shelf con `@tanstack/react-virtual`
- 6.8 Migrar fetches a `api/queries/stories.ts` + `api/mutations/stories.ts`
- 6.9 Schema Zod `schemas/mark.ts`
- 6.10 Mocks: `assets/mocks/06-{mis-generaciones-list,mis-generaciones-detail,evaluacion-rubrica-side-by-side,story-reader-marks}.html`
- 6.11 Tests: unit (`StoryReader`, `MarkBubble`, `RevisionDiff`, `useMyGenerationsList`); integration (`pages/MisGeneraciones`, `pages/Evaluacion`); E2E (`mis-generaciones.spec.ts`, `evaluacion.spec.ts`)
- 6.12 Verificación final

---

## PR 7 — Refactor Requerimiento

**Spec específico**: `docs/specs/2026-05-XX-fe-arch-pr7-requerimiento/`
**Tamaño estimado**: ~1500 LOC nuevas + ~1300 eliminadas

### Tasks principales
- 7.1 Splittear `Requerimiento.tsx` (1297→<250 LOC) en `pages/app/Requerimiento/`:
  - `index.tsx` (orquestación + stepper)
  - `parts/{ConfigStep,CharactersStep,AoIsStep,ModeStep,ReviewStep}` (un step por archivo)
- 7.2 Crear `<GenerationFormWizard>` compound (`Wizard.Root`, `Wizard.Step`, `Wizard.StepNav`, `Wizard.StepContent`)
- 7.3 Refactor `<CharacterBlock>` compound
- 7.4 Schema Zod `schemas/story-request.ts` (per-step + global)
- 7.5 react-hook-form con `useFieldArray` para characters
- 7.6 Persistencia localStorage con Zod parsing seguro (re-usar `last-story-request` schema del PR 2)
- 7.7 Migrar a TQ: `api/queries/options.ts`, `api/mutations/stories.ts` (`useCreateStory`)
- 7.8 Preview en último step con `<StoryCard>` (PR 6)
- 7.9 Mocks: `assets/mocks/07-requerimiento-{step1..5,mobile}.html`
- 7.10 Tests: unit (`GenerationFormWizard`, `schemas/story-request`); integration (`pages/Requerimiento`); E2E (`requerimiento.spec.ts`)
- 7.11 Verificación final

---

## PR 8 — Refactor Admin + Evaluadores + Documentacion + cleanup final

**Spec específico**: `docs/specs/2026-05-XX-fe-arch-pr8-admin-cleanup/`
**Tamaño estimado**: ~1800 LOC

### Tasks principales
- 8.1 Splittear `Admin.tsx` (1972→<350 LOC) en `pages/admin/Dashboard.tsx` + `tabs/{overview,timeseries,breakdown,activity,users}.tsx`
- 8.2 Crear `<DataTable>` genérico (tanstack-table + shadcn) con sorting/filtering/pagination/loading/empty
- 8.3 Crear `<MetricCard>` (value + label + trend + icon)
- 8.4 Migrar `AdminUserDetail`, `AdminStoryDetail`, `AdminPairs`, `AdminPairDetail` a `pages/admin/*` con AdminShell
- 8.5 Refactor `Evaluadores.tsx` (809→<300 LOC) con DataTable + Field + RHF/Zod
- 8.6 Refactor `Documentacion.tsx` (531→<250 LOC) con shadcn Accordion
- 8.7 Eliminar `lib/api.ts` (todo migrado a `api/`)
- 8.8 Auditar deps "opcionales": grep cada una; eliminar las no usadas:
  - `react-pageflip`, `lottie-react`, `react-pdf`, `react-calendar-heatmap`, `vaul`, `embla-carousel-react`
- 8.9 Generar `frontend/ARCHITECTURE.md` y actualizar `frontend/DESIGN.md`
- 8.10 Mocks: `assets/mocks/08-{admin-overview,admin-users-table,admin-pair-detail,evaluadores,documentacion}.html`
- 8.11 Tests: unit (`DataTable`, `MetricCard`); integration (`pages/admin/Dashboard`, `pages/Evaluadores`); E2E (`admin-metrics.spec.ts`)
- 8.12 Lighthouse a11y >=95 en /, /dashboard, /admin, /requerimiento
- 8.13 Verificación final del refactor completo (todos los criterios de éxito del `spec.md`)

---

## Checklist global pre-merge de cada PR

```
[ ] Spec específico del PR firmado (docs/specs/.../{spec,plan,tasks}.md con OK explícito)
[ ] Mocks en assets/mocks/ (si el PR toca UI)
[ ] pnpm typecheck → 0 errors
[ ] pnpm lint → 0 errors, warnings aceptables
[ ] pnpm format:check → clean
[ ] pnpm test → green
[ ] pnpm test:e2e → green (si aplica)
[ ] Storybook stories nuevas pasan axe-core
[ ] docker compose up --build → smoke manual de flows afectados OK
[ ] Coverage no regresa
[ ] Skills pasadas: simplify, polish, web-design-guidelines (si toca UI)
[ ] PR description con before/after screenshots si toca UI
[ ] Conventional Commit como mensaje
[ ] Sin Co-Authored-By
[ ] OK explícito del humano antes de mergear
```

---

**Próximo paso:** review humana de estas tasks → si OK, paso a IMPLEMENT del PR 1.

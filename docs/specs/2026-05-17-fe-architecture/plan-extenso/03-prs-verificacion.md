# Plan extenso · Parte 3 de 3 — Plan de PRs + Verificación

> **Plan extenso** · Parte **3 de 3** · [📑 Índice](./README.md) · [← Anterior: Arquitectura](./02-arquitectura-stack.md)

**En esta parte:** Detalle exhaustivo de los 8 PRs (alcance, archivos clave, criterios de aceptación, mocks, tests) · Mocks · Setup inicial · Verificación end-to-end · Riesgos y mitigaciones · Preguntas pendientes · Checklist pre-merge.

## 7. Plan de PRs incrementales

> Cada PR sigue el flujo SDD del proyecto: `docs/specs/YYYY-MM-DD-fe-arch-prN-<slug>/{spec.md,plan.md,tasks.md}` y se mergea con OK explícito tuyo. Después de cada merge, rebase de la rama sobre `refactor/db-restructure`.

### PR 1 — Foundation (tooling, deps, design system bridge)

**Tamaño estimado**: ~600 LOC modificadas, mostly config y moves.

**Alcance**:
- Crear rama `refactor/fe-architecture` desde `refactor/db-restructure`
- Instalar deps nuevas (TanStack Query, prettier + plugin, jsx-a11y, openapi-typescript, msw, testing-library)
- Eliminar deps huérfanas (`@iconify/react`, `@tanstack/react-router`, `@types/react-router-dom` v5)
- Crear `.prettierrc.json` + `.prettierignore` y correr `pnpm format` (1 commit con todo el reformat)
- Actualizar `eslint.config.js` con `jsx-a11y` (configurar como warning inicialmente, no error, para no bloquear)
- Crear estructura de carpetas vacías: `frontend/src/{api,api/queries,api/mutations,hooks,schemas,types,providers,test}` (con `.gitkeep`)
- Mover hooks de `lib/use*.ts` a `hooks/use*.ts` (con re-export desde lib/ temporal para no romper imports — eliminar re-exports en PR 2)
- Crear `lib/constants/{note-colors,modes,steps,routes}.ts` extrayendo magic strings/arrays actuales
- Crear `scripts/codegen-openapi.mjs` (placeholder funcional)
- Crear `frontend/src/types/{api.gen.ts (vacío), api.ts (re-export), domain.ts, ui.ts}`

**Archivos clave a modificar**:
- `frontend/package.json` (deps + scripts)
- `frontend/eslint.config.js`
- `frontend/.prettierrc.json` (nuevo)
- `frontend/.prettierignore` (nuevo)
- `frontend/scripts/codegen-openapi.mjs` (nuevo)
- `frontend/src/{hooks,api,schemas,types,providers,test}/` (nuevos dirs)
- `frontend/src/lib/constants/` (nuevo)

**Criterios de aceptación**:
- `pnpm build` pasa
- `pnpm lint` pasa (con jsx-a11y como warn)
- `pnpm format:check` pasa en todo el repo
- `pnpm codegen` corre sin error contra docker compose levantado y genera `types/api.gen.ts` válido
- Cero cambios en la UI rendered (verificación visual: levantar y hacer click por cada página)

**Mocks**: ninguno (es PR de infra)

**Tests**: setup de Vitest config + 1 test smoke en `lib/cn.test.ts`

---

### PR 2 — Capa de datos (TanStack Query + API client + tipos generados)

**Tamaño estimado**: ~1200 LOC (mayormente refactor de api.ts y nuevos archivos en `api/`)

**Alcance**:
- Configurar TanStack Query: `providers/QueryProvider.tsx` (QueryClient con defaults sensatos: staleTime 30s, retry según error) + devtools en dev
- Componer en `providers/AppProviders.tsx` (Theme + Query + Auth + Toaster) y simplificar `App.tsx` (queda ~60 LOC)
- Crear `api/client.ts`: clase `ApiClient` (o módulo) sobre fetchJson actual con:
  - Interceptor de fingerprint (mover de la function inline actual)
  - Interceptor de auth (cookie same-origin, igual que hoy)
  - Manejo unificado de errores (ApiError clase ya existe; mantener)
  - Helper para abort signals (integración con TanStack Query)
- Splitear `lib/api.ts` (1221 LOC) en `api/queries/{auth,options,stories,evaluator,evaluation,admin}.ts` + `api/mutations/{...}.ts`
- Crear `api/keys.ts` con queryKey factories tipadas (ej: `qk.stories.list({user, status})`)
- Generar tipos del backend con `pnpm codegen` → `types/api.gen.ts`, re-exportar tipos limpios en `types/api.ts`
- Migrar 1-2 páginas simples (Home + Documentacion + Acceso) a TanStack Query como prueba del patrón antes de tocar las mega-páginas
- Crear schemas Zod en `schemas/{evaluator-fingerprint,last-story-request}.ts` para parsear localStorage seguro
- Crear `test/setup.ts` + `test/handlers.ts` (MSW handlers básicos para los endpoints más usados) + `test/render.tsx` (renderWithProviders)

**Archivos clave a modificar**:
- `frontend/src/App.tsx` (simplificar)
- `frontend/src/providers/{QueryProvider,AppProviders}.tsx` (nuevos)
- `frontend/src/api/{client,keys}.ts` + `api/queries/*` + `api/mutations/*` (nuevos)
- `frontend/src/lib/api.ts` (deprecate progresivo: este PR migra páginas simples; los mega quedan migrados en sus PRs respectivos)
- `frontend/src/types/api.ts`, `types/api.gen.ts` (generado)
- `frontend/src/schemas/{evaluator-fingerprint,last-story-request}.ts`
- `frontend/src/test/{setup,handlers,render}.tsx`
- `frontend/src/pages/{Home,Acceso,Documentacion}.tsx` (migrar a TQ)

**Criterios de aceptación**:
- Devtools de TanStack Query visibles en dev
- `pnpm codegen` genera tipos coherentes con el backend
- Home + Acceso + Documentacion siguen funcionando idénticas en UI pero sus llamadas son hooks de TQ
- 5+ tests con Vitest pasan (smoke + 1-2 unit de queries)
- Coverage > 0% reportable

**Mocks**: ninguno

**Tests**:
- Unit: `api/client.test.ts`, `schemas/evaluator-fingerprint.test.ts`
- Integration: `pages/Home.test.tsx` (render con QueryClient + MSW)

---

### PR 3 — Design system primitives + Storybook scaling

**Tamaño estimado**: ~1000 LOC nuevas, stories incluidas.

**Alcance**:
- Instalar componentes shadcn faltantes: `form`, `radio-group`, `checkbox`, `switch`, `breadcrumb`, `pagination`, `accordion`, `hover-card`, `context-menu`, `sidebar`, `calendar`, `drawer`
- Crear `<Field>` compound en `components/primitives/Field/{Field.tsx, Field.stories.tsx, Field.test.tsx}`
- Crear `<FormRow>`, `<SectionHeader>`, `<EmptyState>` (refactor del actual), `<ConfirmDialog>`, `<UnsavedChangesGuard>` con su hook
- Refactor `<PageShell>` (mantener API pero limpiar internals; sumar slot de breadcrumbs)
- Crear `<Tag>` (reemplazo de Chip)
- Eliminar `components/{Chip,Button,SelectDropdown,Field}.tsx` (los custom) y migrar todos los usos a las primitives nuevas o shadcn directo
- Setup Prettier-plugin-tailwindcss aplicado al subset de archivos modificados (ya está config global)
- Storybook: crear 1 story por primitiva creada (Field, FormRow, SectionHeader, EmptyState, ConfirmDialog, Tag) + story para cada shadcn primitive nuevo agregado (variants showcase)
- `frontend/DESIGN.md` generado con skill `design-md` documentando: tokens, primitives, conventions

**Archivos clave**:
- `frontend/src/components/primitives/{Field,FormRow,SectionHeader,EmptyState,ConfirmDialog,Tag,UnsavedChangesGuard}/`
- `frontend/src/components/ui/*` (nuevos componentes shadcn instalados)
- `frontend/src/hooks/useUnsavedChanges.ts` (nuevo)
- `frontend/DESIGN.md` (nuevo)

**Criterios de aceptación**:
- `pnpm storybook` muestra 10+ stories nuevas
- Búsqueda de `Chip`, `Button` custom, `SelectDropdown`, `FieldGroup` actual en src/: cero ocurrencias
- Cero regresión visual en pages (verificación manual)
- A11y addon de Storybook: cero violations en las stories nuevas

**Mocks**:
- `assets/mocks/03-primitives-showcase.html` (página estática con todas las primitives en uso, abrible en browser)

**Tests**:
- Unit per primitive: `Field.test.tsx`, `EmptyState.test.tsx`, `Tag.test.tsx`, `ConfirmDialog.test.tsx`

---

### PR 4 — Layouts compartidos + AppShell + a11y baseline

**Tamaño estimado**: ~800 LOC (mostly refactor de layouts).

**Alcance**:
- Crear `<AppShell>` componiendo: `AppTop` + content + `Colophon` con grid responsive
- Crear `<AuthShell>` refactor (eliminar inline radial gradient hardcoded; usar `bg-gradient-to-br from-accent-fog to-bg`)
- Crear `<AdminShell>` con shadcn sidebar (refactor a futuro de Admin shells inline)
- Crear `<BreadcrumbsAuto>` que deriva del route tree
- Refactor `AppTop`: usar shadcn navigation-menu para el nav principal
- Crear `<HeroSection>` y migrar Home + EvaluatorApp landing + Documentacion para usarlo
- Migrar `pages/Acceso.tsx` a usar AuthShell limpio + react-hook-form + Zod login/registro schemas (hoy: 539 LOC con validación manual → meta: <200 LOC)
- Migrar `pages/Home.tsx` a layout con HeroSection + grid de FlowCards usando primitives (hoy: 309 LOC → meta: <180 LOC)
- A11y sweep: ejecutar axe-core en cada página afectada y corregir issues; subir el plugin jsx-a11y de warn a error para reglas críticas (alt-text, button-has-name, label, anchor-has-content)

**Archivos clave**:
- `frontend/src/components/layout/{AppShell,AuthShell,AdminShell}.tsx`
- `frontend/src/components/navigation/{AppTop,BreadcrumbsAuto}.tsx`
- `frontend/src/components/HeroSection.tsx`
- `frontend/src/schemas/auth.ts` (loginSchema, registroSchema)
- `frontend/src/pages/Acceso.tsx` (refactor)
- `frontend/src/pages/Home.tsx` (refactor)

**Criterios de aceptación**:
- Acceso y Home funcionan idéntico en UX pero código <200 LOC y <180 LOC respectivamente
- Cero `style={{...}}` inline en estos archivos
- Cero violación de axe-core en /login, /registro, /, /dashboard
- A11y rules core (alt, label, button-name, anchor) en error en eslint

**Mocks**:
- `assets/mocks/04-acceso-refined.html`
- `assets/mocks/04-home-auth-refined.html` (sobre el existente `home-auth-preview.html`)
- `assets/mocks/04-app-shell.html`

**Tests**:
- Unit: `AppShell.test.tsx`, `BreadcrumbsAuto.test.tsx`, `HeroSection.test.tsx`
- Integration: `pages/Acceso.test.tsx` (login con MSW, validation errors), `pages/Home.test.tsx` (auth context happy path)
- E2E: `tests/e2e/auth.spec.ts` (login + registro + logout)

---

### PR 5 — Refactor EvaluatorApp (1939 LOC → <350 LOC)

**Tamaño estimado**: PR grande (~1500 LOC nuevas + 1500 eliminadas). Mocks y stories incluidos.

**Alcance**:
- Splitear EvaluatorApp en sub-componentes en `components/evaluator/`:
  - `EvaluatorOnboarding` (gating + welcome)
  - `EvaluatorPresetPicker` (presets list, selection)
  - `EvaluatorPairView` (visor de pair con 2 cuentos lado-a-lado)
  - `EvaluatorRubricaPanel` (scoring 5 dims via RubricaForm)
  - `EvaluatorHelp` (modal con instrucciones)
  - `EvaluatorDebugPanel` (solo dev)
- Crear `<RubricaForm>` (también usado en PR 6 para Evaluacion)
- Crear hook `useEvaluatorFlow()` que maneja la fase + sortea pair_type al inicio
- Migrar queries/mutations a `api/queries/evaluator.ts` (`useEvaluatorPresets`, `useEvaluatorPair`, `useSubmitScores`)
- Eliminar useState explosion: estado de form en RHF, fase en hook propio, dialog en componente con prop `open`
- Refactor del manejo del Dialog imperativo crudo → usar shadcn Dialog limpio
- Aplicar Suspense boundaries + Error boundaries por sección
- Validar fingerprint con Zod schema (ya creado en PR 2)

**Archivos clave**:
- `frontend/src/pages/public/EvaluatorApp.tsx` (orquestación final <350 LOC)
- `frontend/src/components/evaluator/{...}.tsx` (6-8 nuevos)
- `frontend/src/components/form/RubricaForm.tsx`
- `frontend/src/hooks/useEvaluatorFlow.ts`
- `frontend/src/schemas/rubrica.ts` (scoreDimension schema)
- `frontend/src/api/queries/evaluator.ts`, `api/mutations/evaluator.ts`

**Criterios de aceptación**:
- EvaluatorApp <350 LOC
- Ningún sub-componente >300 LOC
- Flujo end-to-end igual al actual (verificación manual + E2E)
- A11y axe-core sin violations
- DotsRating ó Slider con `role="radiogroup"` correcto + `aria-checked`

**Mocks**:
- `assets/mocks/05-evaluator-onboarding.html`
- `assets/mocks/05-evaluator-pair-view.html`
- `assets/mocks/05-evaluator-rubrica.html`
- `assets/mocks/05-evaluator-mobile.html` (responsive)

**Tests**:
- Unit: `RubricaForm.test.tsx`, `useEvaluatorFlow.test.tsx`, `evaluator/EvaluatorPairView.test.tsx`
- E2E: `tests/e2e/evaluator-public.spec.ts` (fingerprint → preset → pair → score → submit)

---

### PR 6 — Refactor MisGeneraciones + Evaluacion (split + dedup)

**Tamaño estimado**: PR más grande del refactor (~2000 LOC nuevas + 3000 eliminadas, ratio 2:3).

Este es el más complejo porque ataca **dos páginas a la vez** para extraer las piezas compartidas en un solo movimiento (si las hacemos secuenciales, la segunda re-introduce duplicación).

**Alcance**:
- Splitear `pages/MisGeneraciones.tsx` (2370 LOC) en `pages/app/MisGeneraciones/`:
  - `index.tsx` (list view, <300 LOC)
  - `Detail.tsx` (detail view, <350 LOC)
  - `parts/{ShelfPanel, GenerationDetailToolbar, RevisionsTimeline, SuggestionsPanel, ExportMenu}`
  - `hooks/{useMyGenerationsList, useGenerationDetail, useRevisionHistory}`
- Splitear `pages/Evaluacion.tsx` (925 LOC) en:
  - `pages/app/Evaluacion.tsx` (<300 LOC, solo orquestación)
  - Reusa `RubricaForm` (de PR 5)
  - Reusa `StoryReader` (nuevo en este PR, compartido)
- Crear `<StoryReader>` en `components/story/StoryReader.tsx`: visor de cuento con marks/notes/highlights, sin scoring (lo usa MisGeneraciones y Evaluacion). Internamente usa `StoryBook` existente.
- Crear `<MarkBubble>` refactor sobre selección DOM + Zod schema para mark
- Crear `<StoryCard>` único para los listings (reemplaza PreviewCard y MyGenerationListItem)
- Refactorizar `<RevisionDiff>`: eliminar `innerHTML`, render con JSX seguro (lib `diff` ya está; convertir hunks a `<ins>/<del>`)
- Virtualización en Shelf (usar `@tanstack/react-virtual` — agregar como dep si no está)
- Migrar TODOS los fetches a queries/mutations bajo `api/queries/stories.ts`
- Loading states: skeletons consistentes (no spinners ad-hoc)
- `useBlocker` ahora vive en `useUnsavedChanges` (creado en PR 3) + `<UnsavedChangesGuard>`

**Archivos clave**:
- `frontend/src/pages/app/MisGeneraciones/{index,Detail}.tsx` + `parts/*` + `hooks/*`
- `frontend/src/pages/app/Evaluacion.tsx`
- `frontend/src/components/story/{StoryReader,StoryCard,MarkBubble}.tsx`
- `frontend/src/components/misGeneraciones/RevisionDiff.tsx` (refactor)
- `frontend/src/api/queries/stories.ts` + `api/mutations/stories.ts`
- `frontend/src/schemas/mark.ts`

**Criterios de aceptación**:
- MisGeneraciones list <300 LOC, detail <350 LOC, ningún `parts/*` >250 LOC
- Evaluacion <300 LOC
- Cero duplicación entre las dos páginas
- RevisionDiff usa JSX (cero `dangerouslySetInnerHTML`)
- Shelf renderiza 1000+ items sin lag (virtualización)
- A11y axe sin violations

**Mocks**:
- `assets/mocks/06-mis-generaciones-list.html`
- `assets/mocks/06-mis-generaciones-detail.html`
- `assets/mocks/06-evaluacion-rubrica-side-by-side.html`
- `assets/mocks/06-story-reader-marks.html`

**Tests**:
- Unit: `StoryReader.test.tsx`, `MarkBubble.test.tsx`, `RevisionDiff.test.tsx` (XSS coverage), `useMyGenerationsList.test.tsx`
- Integration: `pages/MisGeneraciones.test.tsx` (lista + detail), `pages/Evaluacion.test.tsx` (rubrica submit)
- E2E: `tests/e2e/mis-generaciones.spec.ts`, `tests/e2e/evaluacion.spec.ts`

---

### PR 7 — Refactor Requerimiento (1297 LOC → wizard compound)

**Tamaño estimado**: ~1500 LOC nuevas + 1300 eliminadas.

**Alcance**:
- Splitear en `pages/app/Requerimiento/`:
  - `index.tsx` (orquestación + stepper, <250 LOC)
  - `parts/{ConfigStep, CharactersStep, AoIsStep, ModeStep, ReviewStep}` (un step por archivo)
- Crear `<GenerationFormWizard>` compound component: `Wizard.Root`, `Wizard.Step`, `Wizard.StepNav`, `Wizard.StepContent`
- Crear `<CharacterBlock>` (refactor desde compound: avatar + nombre + traits + actions)
- Schema Zod en `schemas/story-request.ts` cubriendo todos los steps (validation por step + global)
- react-hook-form con `useFieldArray` para characters
- Persistencia en localStorage con Zod parsing seguro (lastStoryRequest schema)
- Migrar fetches a `api/queries/options.ts` (presets, aois, modes) + `api/mutations/stories.ts` (createStory)
- Preview en último step usando `<StoryCard>` de PR 6 con mock data

**Archivos clave**:
- `frontend/src/pages/app/Requerimiento/{index,parts/*}.tsx`
- `frontend/src/components/form/{GenerationFormWizard,CharacterBlock}.tsx`
- `frontend/src/schemas/story-request.ts`

**Criterios de aceptación**:
- Requerimiento <250 LOC; cada step <250 LOC
- react-hook-form maneja TODO el state (cero useState por field)
- Navigation entre steps no pierde data; back/forward del browser respetado
- Validación per-step en cada Next; submit final solo si todo válido

**Mocks**:
- `assets/mocks/07-requerimiento-step1-config.html`
- `assets/mocks/07-requerimiento-step2-characters.html`
- `assets/mocks/07-requerimiento-step3-aois.html`
- `assets/mocks/07-requerimiento-step4-mode.html`
- `assets/mocks/07-requerimiento-step5-review.html`
- `assets/mocks/07-requerimiento-mobile.html`

**Tests**:
- Unit: `GenerationFormWizard.test.tsx`, `schemas/story-request.test.ts`
- Integration: `pages/Requerimiento.test.tsx` (happy path + back navigation)
- E2E: `tests/e2e/requerimiento.spec.ts`

---

### PR 8 — Refactor Admin/* + Evaluadores + Documentacion + cleanup final

**Tamaño estimado**: ~1800 LOC (Admin grande, otras chicas).

**Alcance**:
- Splitear `pages/Admin.tsx` (1972 LOC) en `pages/admin/Dashboard.tsx`:
  - Tabs: Overview, TimeSeries, Breakdown, Activity, Users
  - Cada tab como sub-componente bajo `pages/admin/Dashboard/tabs/`
  - Reutiliza `<MetricCard>`, `<DataTable>`
- Crear `<DataTable>` genérico (tanstack-table + shadcn) con: sorting, filtering, pagination, loading, empty
- Crear `<MetricCard>` con value + label + trend + icon
- Migrar `AdminUserDetail`, `AdminStoryDetail`, `AdminPairs`, `AdminPairDetail` a `pages/admin/*` con AdminShell (sidebar)
- Refactor `Evaluadores.tsx` (809 LOC → <300 LOC) usando DataTable + Field compound + RHF/Zod
- Refactor `Documentacion.tsx` (531 LOC → <250 LOC) usando shadcn Accordion para secciones colapsables
- Cleanup final:
  - Eliminar `lib/api.ts` (todo migrado)
  - Verificar deps "auditar" (lottie, pageflip, react-pdf, calendar-heatmap, vaul, embla) y eliminar las no usadas
  - Subir mypy/eslint a strict total para FE
  - Generar `frontend/DESIGN.md` final con design-md skill
  - Generar `frontend/ARCHITECTURE.md` (estructura de carpetas + capas + reglas)

**Archivos clave**:
- `frontend/src/pages/admin/Dashboard.tsx` + `tabs/*`
- `frontend/src/pages/admin/{UserDetail,StoryDetail,Pairs,PairDetail}.tsx`
- `frontend/src/components/data/{DataTable,MetricCard,ChartConfigs}.tsx`
- `frontend/src/pages/app/Evaluadores.tsx`
- `frontend/src/pages/public/Documentacion.tsx`
- `frontend/DESIGN.md`, `frontend/ARCHITECTURE.md`

**Criterios de aceptación**:
- Admin Dashboard <350 LOC; cada tab <300 LOC
- DataTable usado en al menos 4 lugares (AdminUsers, AdminPairs, Evaluadores, EvaluatorPresets)
- `lib/api.ts` eliminado; cero referencias
- Coverage > 50% del FE (target inicial; expandir como carry-over)
- Lighthouse a11y >= 95 en /, /dashboard, /admin, /requerimiento

**Mocks**:
- `assets/mocks/08-admin-overview.html`
- `assets/mocks/08-admin-users-table.html`
- `assets/mocks/08-admin-pair-detail.html`
- `assets/mocks/08-evaluadores.html`
- `assets/mocks/08-documentacion.html`

**Tests**:
- Unit: `DataTable.test.tsx`, `MetricCard.test.tsx`
- Integration: `pages/admin/Dashboard.test.tsx`, `pages/Evaluadores.test.tsx`
- E2E: `tests/e2e/admin-metrics.spec.ts`

---

## 8. Mocks: qué entrego y cuándo

**Ubicación**: `assets/mocks/` (carpeta nueva al lado de `assets/screenshots/`)

**Formato**: HTML estático autocontenido. Linkea Tailwind CDN o usa los CSS tokens copiados al `<head>`. Diseñado para abrir directo en browser sin levantar docker. Sigue el patrón ya usado en `frontend/public/*-preview.html`.

**Estructura por PR**:

```
assets/mocks/
├── README.md                         ← índice + cómo abrir
├── 03-primitives-showcase.html
├── 04-acceso-refined.html
├── 04-home-auth-refined.html
├── 04-app-shell.html
├── 05-evaluator-onboarding.html
├── 05-evaluator-pair-view.html
├── 05-evaluator-rubrica.html
├── 05-evaluator-mobile.html
├── 06-mis-generaciones-list.html
├── 06-mis-generaciones-detail.html
├── 06-evaluacion-rubrica-side-by-side.html
├── 06-story-reader-marks.html
├── 07-requerimiento-step1-config.html
├── 07-requerimiento-step2-characters.html
├── 07-requerimiento-step3-aois.html
├── 07-requerimiento-step4-mode.html
├── 07-requerimiento-step5-review.html
├── 07-requerimiento-mobile.html
├── 08-admin-overview.html
├── 08-admin-users-table.html
├── 08-admin-pair-detail.html
├── 08-evaluadores.html
└── 08-documentacion.html
```

**Cuándo se entregan**:
- Cada PR de página (5, 6, 7, 8) trae sus mocks ANTES de empezar la implementación
- Te los reviewás → OK/cambios → procedo a implementar
- Si pedís cambios después de la implementación, ajusto y muestro diff mocks/implementación

**Storybook adicional**:
- Una story por componente atómico nuevo en `components/primitives/*.stories.tsx` y `components/{form,story,data,layout}/*.stories.tsx`
- Acceso vía `pnpm storybook` (port 6006)
- Sirven como design system docs vivo + visual regression con Chromatic (si lo agregamos en un PR futuro)

---

## 9. Setup inicial (cómo arrancamos)

Una vez aprobes este plan:

```bash
# 1. Asegurar que estamos en refactor/db-restructure y al día
git checkout refactor/db-restructure
git pull origin refactor/db-restructure

# 2. Crear rama nueva
git checkout -b refactor/fe-architecture

# 3. Crear estructura mínima para empezar PR 1
mkdir -p assets/mocks
echo "# Mocks visuales del refactor FE" > assets/mocks/README.md

# 4. Crear spec del PR 1 (siguiendo convención del proyecto)
mkdir -p docs/specs/2026-05-17-fe-arch-pr1-foundation
# Genero spec.md + plan.md + tasks.md siguiendo la skill spec-driven-development

# 5. Push de la rama (vacía) para que GitHub la conozca
git push -u origin refactor/fe-architecture
```

A partir de ahí cada PR es:
1. Spec en `docs/specs/2026-MM-DD-fe-arch-prN-<slug>/` (revisás los .md antes de codear)
2. Mocks en `assets/mocks/` (revisás visualmente)
3. Implementación
4. Tests (unit + e2e según corresponda)
5. Pasada por skills `simplify` + `polish` + `web-design-guidelines`
6. PR en GitHub → review tuyo → merge

---

## 10. Verificación end-to-end

Una vez completados los 8 PRs:

```bash
# Build limpio
docker compose up --build
cd frontend && pnpm build           # tsc -b + vite build sin warnings

# Type check
cd frontend && pnpm typecheck

# Lint
cd frontend && pnpm lint              # 0 errors, warnings aceptables

# Format
cd frontend && pnpm format:check

# Tests
cd frontend && pnpm test              # Vitest
cd frontend && pnpm test:coverage     # Cobertura
cd frontend && pnpm test:e2e          # Playwright (requiere docker up)

# Storybook
cd frontend && pnpm storybook         # Abre :6006, navegar todas las stories

# Codegen verifica sync con backend
cd frontend && pnpm codegen           # No debería generar diff (si genera, backend cambió)

# Smoke manual
docker compose up --build                # Ir a /, /login, /dashboard, /requerimiento,
                                         # /mis-generaciones, /evaluacion, /evaluadores,
                                         # /documentacion, /admin → cada una funciona

# Lighthouse
# Chrome DevTools → Lighthouse → Performance + Accessibility + Best Practices
# Target: >= 90 en todas las páginas críticas
```

---

## 11. Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Refactor de `refactor/db-restructure` cambia tipos del API durante el refactor FE | Alta | Media | `pnpm codegen` después de cada rebase; tsc -b falla rápido si hay mismatch. Mantener rama en sync semanal. |
| useBlocker / data router compatibilidad con TanStack Query | Baja | Media | Migración gradual + tests E2E que cubren navegación con cambios sin guardar |
| Performance regression al introducir TanStack Query | Baja | Baja | Devtools en dev; staleTime configurado por query según uso; comparar render counts con React DevTools |
| Codegen rompe si docker no está up | Baja | Baja | Script tiene fallback: si /openapi.json no responde, error claro con instrucciones (`docker compose up` primero) |
| Splitear MisGeneraciones rompe edge cases del flow de unsaved changes | Media | Alta | E2E exhaustivo cubriendo: leave page con cambios → modal → confirm/cancel; reload con cambios; navigation history |
| Eliminar deps "auditadas" rompe algo no testado | Baja | Media | Antes de eliminar cada dep, grep exhaustivo + ejecutar smoke E2E |
| RevisionDiff refactor introduce diff visual | Media | Baja | Tests de snapshot del output JSX para cuentos de prueba |
| Conflictos al rebasear sobre `refactor/db-restructure` | Alta | Media | Rebase frecuente (al menos semanal); preferir merges chicos sobre acumular |
| Diseño visual queda "raro" tras refactor | Baja (decidimos refinar, no rediseñar) | Media | Mocks ANTES de implementar; comparar before/after en cada PR |

---

## 12. Lo que me falta aclarar (preguntas pendientes / cosas a decidir más adelante)

Mientras avanzamos, hay decisiones secundarias que vale la pena cerrar en su momento. Las dejo listadas:

1. **Páginas legacy/dead**: ¿Realmente usás `AdminPairs.tsx` y `AdminPairDetail.tsx` con la versión actual del flow de pairs, o son experimento viejo? Si no se usan, las eliminamos en PR 8.
2. **`Evaluadores.tsx` propósito**: ¿Es para tu workflow interno de configurar evaluadores LaaJ o es feature público? Si interno, ¿lo mantenemos bajo `/admin/evaluadores` en vez de `/evaluadores`?
3. **Mobile**: ¿Cuán mobile-first vamos? El backend dice "make pages mobile-friendly" en commits recientes. ¿Cada PR debe asegurar breakpoints? ¿Solo evaluator-public porque es la pública?
4. **Densidad de tablas**: `DataTable` debería tener density toggle (comfortable/compact)? Tu `useListDensity` sugiere que sí.
5. **Modo dev del evaluator** (`VITE_EVALUATOR_DEV`): ¿Mantener el debug panel inline o mover a un `<DevToolbar>` que solo monte si la env var está activa?
6. **Onboarding flow** (`OnboardingFlow.tsx`): ¿Lo mantenemos exactamente como está o lo refactorizamos como compound component también?
7. **Chromatic / visual regression**: ¿Querés sumar Chromatic a Storybook para snapshot tests? Es freemium y atrapa drift visual.
8. **Bundle analyzer**: ¿Agregamos `rollup-plugin-visualizer` para revisar bundle size en cada PR? Útil para detectar regressions (ej: import que arrastra Recharts entero).
9. **i18n strings**: ¿Movemos progresivamente los hardcoded strings a `i18n/es/*.json` o lo dejamos como carry-over para después del refactor? Mi sugerencia: carry-over, no es bloqueante.
10. **PWA / offline**: ¿Es de interés para la tesis? Si no, ignoramos. Si sí, plan separado post-refactor.
11. **Bundle splitting** más allá del lazy actual: ¿Sumamos prefetch de rutas más probables (hover en link → preload)? Tu `routePreload.ts` insinúa que sí.
12. **Skill `tailwind-design-system`**: la mencionaste. Si querés que la use sistemáticamente en cada PR, decímelo y la invoco como check obligatorio en el flujo de cada PR.

---

## Checklist antes de mergear cada PR

```
[ ] Spec firmado (docs/specs/.../{spec,plan,tasks}.md con OK explícito)
[ ] Mocks revisados visualmente (si el PR toca UI)
[ ] pnpm typecheck → 0 errors
[ ] pnpm lint → 0 errors, warnings aceptables
[ ] pnpm format:check → clean
[ ] pnpm test → green
[ ] pnpm test:e2e → green (si aplica)
[ ] Storybook stories nuevas pasan axe-core
[ ] docker compose up --build → app funciona, smoke manual de los flows afectados
[ ] Coverage no regresa (>= valor anterior)
[ ] Skill simplify pasada
[ ] Skill polish pasada
[ ] Skill web-design-guidelines pasada (si toca UI)
[ ] PR description con before/after screenshots si toca UI
[ ] Sin Co-Authored-By en commits
[ ] Conventional Commit como mensaje
[ ] OK explícito tuyo en el comentario del PR antes del merge
```

---

## Resumen final del orden de ejecución

```
PR 1 (Foundation)
  └─ PR 2 (Capa de datos + tipos)
       └─ PR 3 (Primitives + Storybook)
            └─ PR 4 (Layouts + Acceso + Home)
                 ├─ PR 5 (EvaluatorApp)            ┐
                 ├─ PR 6 (MisGeneraciones + Eval)  │  Pueden ir en paralelo
                 └─ PR 7 (Requerimiento)           ┘  si hay tiempo
                      └─ PR 8 (Admin + cleanup final)
```

PRs 5, 6, 7 son independientes entre sí (cada uno toca pages distintas + componentes propios) y pueden mergearse en cualquier orden una vez PR 4 está mergeado. PR 8 espera todos los anteriores porque cleanup final asume todo migrado.

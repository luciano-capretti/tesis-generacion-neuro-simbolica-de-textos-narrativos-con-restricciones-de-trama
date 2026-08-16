# Plan extenso · Parte 2 de 3 — Arquitectura + Stack

> **Plan extenso** · Parte **2 de 3** · [📑 Índice](./README.md) · [← Anterior: Auditoría](./01-auditoria-decisiones.md) · [Siguiente → PRs + Verificación](./03-prs-verificacion.md)

**En esta parte:** Arquitectura objetivo (capas, estructura de carpetas, conventions) · Inventario completo de componentes (mantener, refactorizar, eliminar, crear) · Stack final con deps a agregar/eliminar · Skills sugeridas para cada PR.

## 3. Arquitectura objetivo

### 3.1 Estructura de carpetas final

```
frontend/
├── src/
│   ├── api/                    [NUEVO] Capa de datos (HTTP + queries)
│   │   ├── client.ts           HTTP wrapper sobre fetchJson (interceptores, errores, fingerprint)
│   │   ├── queries/            Hooks de TanStack Query agrupados por dominio
│   │   │   ├── auth.ts
│   │   │   ├── options.ts      /api/options, /api/aois, /api/presets
│   │   │   ├── stories.ts      mi-biblioteca, generación, refinements
│   │   │   ├── evaluator.ts    public scoring + presets
│   │   │   ├── evaluation.ts   scoring propio + LaaJ
│   │   │   └── admin.ts        métricas, users, pairs, audit
│   │   ├── mutations/          Mutations agrupadas (mismo splitting)
│   │   └── keys.ts             Query keys centralizadas (queryKey factories tipados)
│   │
│   ├── components/
│   │   ├── ui/                 [shadcn primitives] ← generados con CLI, no editar a mano
│   │   ├── primitives/         [NUEVO] Composiciones propias sobre shadcn (Field, FormRow, PageShell, EmptyState…)
│   │   ├── layout/             [NUEVO] RootLayout, AppShell, AppTop, AppFooter, AuthShell, AdminShell
│   │   ├── feedback/           [NUEVO] Toaster, ProgressBar, Skeleton variants, LoadingDots
│   │   ├── story/              [NUEVO] StoryBook, StoryReader (con marks), StoryCard, BookCover
│   │   ├── form/               [NUEVO] CharacterBlock, RubricaForm, GenerationForm (compound), PasswordInput
│   │   ├── data/               [NUEVO] DataTable, MetricCard, ContributionHeatmap, ChartConfig presets
│   │   ├── navigation/         [NUEVO] CommandPalette, Breadcrumbs, ThemeToggle, HelpFab
│   │   └── onboarding/         OnboardingFlow + steps
│   │
│   ├── pages/                  [Solo orquestación, <350 LOC cada una]
│   │   ├── public/
│   │   │   ├── EvaluatorApp.tsx
│   │   │   ├── Acceso.tsx
│   │   │   └── Documentacion.tsx
│   │   ├── app/
│   │   │   ├── Home.tsx
│   │   │   ├── Requerimiento.tsx
│   │   │   ├── MisGeneraciones/
│   │   │   │   ├── index.tsx       List view
│   │   │   │   ├── Detail.tsx      Detail view
│   │   │   │   ├── parts/          Sub-componentes específicos de esta página
│   │   │   │   └── hooks/
│   │   │   ├── Evaluacion.tsx
│   │   │   └── Evaluadores.tsx
│   │   └── admin/
│   │       ├── Dashboard.tsx       (ex Admin.tsx)
│   │       ├── UserDetail.tsx
│   │       ├── StoryDetail.tsx
│   │       ├── Pairs.tsx
│   │       └── PairDetail.tsx
│   │
│   ├── hooks/                  [NUEVO ubicación canónica]
│   │   ├── useDelayedEvalNavigation.ts
│   │   ├── useFocusTrap.ts          (revisar si se puede borrar — Radix lo cubre)
│   │   ├── useListDensity.ts
│   │   ├── useMediaQuery.ts
│   │   ├── useReducedMotion.ts
│   │   ├── useSimulatedProgress.ts
│   │   ├── useTransitionNavigate.ts
│   │   └── useUnsavedChanges.ts    (nuevo, extracción de useBlocker pattern)
│   │
│   ├── schemas/                [NUEVO] Zod schemas para formularios y storage
│   │   ├── auth.ts             login + registro
│   │   ├── story-request.ts    formulario de Requerimiento (5 pasos)
│   │   ├── rubrica.ts          scoring (1-10 por dimensión)
│   │   ├── evaluator-fingerprint.ts   parsing seguro de localStorage
│   │   └── last-story-request.ts
│   │
│   ├── types/                  [NUEVO]
│   │   ├── api.gen.ts          ← generado por openapi-typescript (no editar)
│   │   ├── api.ts              re-exports + helper types sobre api.gen.ts
│   │   ├── domain.ts           Character, Mark, NoteColor, ScoreDimension (no derivables del backend)
│   │   └── ui.ts               variants comunes (Size, Tone, Density…)
│   │
│   ├── lib/                    [UTILITY MODULES — sin hooks]
│   │   ├── cn.ts               tailwind-merge + clsx
│   │   ├── utils.ts            (lo que shadcn pone por default)
│   │   ├── constants/
│   │   │   ├── note-colors.ts
│   │   │   ├── modes.ts
│   │   │   ├── steps.ts
│   │   │   └── routes.ts       path strings tipadas
│   │   ├── dateDisplay.ts
│   │   ├── storyDisplay.ts
│   │   ├── spineTheme.ts
│   │   ├── routePreload.ts
│   │   ├── saveQueue.ts
│   │   └── generationUiTiming.ts
│   │
│   ├── context/                [Sin cambios]
│   │   ├── AuthContext.tsx
│   │   └── ThemeContext.tsx
│   │
│   ├── providers/              [NUEVO] Providers de top level
│   │   ├── QueryProvider.tsx   QueryClient + devtools
│   │   └── AppProviders.tsx    composición (Theme + Query + Auth + Toaster)
│   │
│   ├── i18n/                   [Sin cambios estructurales; mover strings hardcoded acá como carry-over]
│   ├── styles/                 [NUEVO] (opcional, si index.css crece >500 LOC)
│   │   ├── index.css           imports tailwind + tw-animate-css + design-tokens
│   │   ├── design-tokens.css   @theme + :root del DS
│   │   └── shadcn-bridge.css   @theme inline + alias layer
│   │
│   ├── test/                   [NUEVO]
│   │   ├── setup.ts            Vitest setup (jest-dom, msw server, cleanup)
│   │   ├── handlers.ts         MSW handlers compartidos
│   │   ├── render.tsx          renderWithProviders helper
│   │   └── factories/          datos de prueba (story, user, pair…)
│   │
│   ├── App.tsx                 Solo: providers + router (queda <80 LOC)
│   ├── main.tsx
│   └── index.css
│
├── tests/e2e/                  [Playwright, ya existe en el repo a nivel root]
│   ├── auth.spec.ts
│   ├── evaluator-public.spec.ts
│   ├── requerimiento.spec.ts
│   ├── mis-generaciones.spec.ts
│   ├── evaluacion.spec.ts
│   └── admin-metrics.spec.ts
│
├── public/
├── components.json
├── tailwind.config.cjs
├── postcss.config.cjs
├── vite.config.ts
├── tsconfig.json
├── package.json
└── scripts/
    ├── check-node.mjs
    ├── codegen-openapi.mjs     [NUEVO] descarga /openapi.json y corre openapi-typescript
    ├── capture-ui-screens.mjs
    └── capture-evaluator-public-screens.mjs
```

### 3.2 Capas y reglas de dependencia

```
pages/        →  components/, hooks/, api/queries, api/mutations, schemas/, types/, lib/
components/   →  components/ui, components/primitives, hooks/, lib/, types/  (NUNCA api/, NUNCA pages/)
api/queries/  →  api/client, types/, lib/
api/client/   →  types/, lib/
hooks/        →  hooks/, lib/, types/
schemas/      →  types/, lib/
lib/          →  lib/, types/  (sin React)
context/      →  api/, hooks/, types/
providers/    →  context/, api/, components/feedback
```

**Reglas no negociables:**
- `components/` NO conoce server state directamente. Recibe data como props o usa un hook de `api/queries` sólo si es un widget autónomo (ej: `EvaluatedCoversGrid` que se monta solo).
- `lib/` es 100% puro: sin React, sin hooks, sin DOM. Es la "stdlib" del frontend.
- `pages/` orquesta: layout + queries + mutations + composición de componentes. **Cero lógica de dominio inline**.
- `schemas/` se exporta junto con sus tipos inferidos (`export type LoginInput = z.infer<typeof loginSchema>`).
- Tipos generados (`types/api.gen.ts`) NO se editan a mano — `pnpm codegen` los reescribe.

### 3.3 Conventions de código

- **`cn()` siempre** para clases dinámicas; nunca template string crudo.
- **`tailwind-variants` (tv)** para componentes con > 2 variants. CVA queda para los que shadcn genera (`ui/*`) para no romper el CLI.
- **Imports relativos prohibidos** entre `pages/`, `components/`, `hooks/`, `api/`: siempre `@/...`.
- **Cero `style={{}}` inline**, salvo casos justificados (gradients dinámicos basados en props que no se pueden expresar con clases). Comentario obligatorio si se usa.
- **`oklch()` hardcoded en JSX prohibido**: usar siempre token via class (`bg-accent-soft`, `text-ink-mute`) o var CSS (`var(--accent)`).
- **Forms con `react-hook-form` + Zod resolver**. Cero `useState` por field.
- **Mutations con `useMutation` de TanStack Query** + toast on success/error con `sonner`. Cero `try/catch` inline en handlers.
- **Queries siempre con `queryKey` tipada** desde `api/keys.ts`.
- **Loading state**: skeleton (no spinner) por default; spinner solo para acciones puntuales (botón loading).
- **Error state**: error boundary por sección crítica, no solo a nivel router.
- **A11y**: cada componente interactivo necesita `aria-label` o texto visible + estado de focus visible (`focus-visible:ring`); tablas con `<caption>` o `aria-label`; live regions con `role="status"` o `aria-live="polite"`.
- **i18n**: cero strings hardcoded en JSX nuevo; siempre `t("namespace.key")`.

---

## 4. Inventario de componentes

### 4.1 Componentes shadcn que YA tenemos (mantener / no agregar)

```
alert, avatar, badge, button, card, carousel, chart, command,
dialog, dropdown-menu, input, label, popover, progress, scroll-area,
select, separator, sheet, skeleton, table, tabs, textarea,
toggle-group, toggle, tooltip, animated-theme-toggler
```

### 4.2 Componentes shadcn que FALTAN instalar (con `npx shadcn@latest add ...`)

| Componente | Por qué | Uso esperado |
|---|---|---|
| `form` | Wrapper sobre react-hook-form + zod | Todos los formularios |
| `radio-group` | Real ARIA radios (hoy hay role="radiogroup" sin radios) | EvaluatorApp pair choice, scoring options |
| `checkbox` | Selección múltiple en filtros admin | Admin filters, evaluator preferences |
| `slider` | Rúbrica scoring 1-10 (alternativa a DotsRating si se decide) | RubricaForm (opcional) |
| `switch` | Toggles binarios (dev mode, debug, dark mode) | ThemeToggle + AdminSettings |
| `breadcrumb` | Navegación admin/* | Admin shell |
| `pagination` | Listas largas (Shelf, AdminUsers) | Shelf, AdminUsers, AdminPairs |
| `sonner` (re-export) | Ya tenemos sonner pero falta el wrapper shadcn | AppToaster |
| `accordion` | Documentacion + Admin filters | Documentacion, AdminFilters |
| `hover-card` | Tooltips ricos en cards de cuento | StoryCard preview |
| `context-menu` | Acciones secundarias en stories | MyGenerationListItem |
| `drawer` (vaul) | Mobile equivalente de Sheet | Admin mobile, settings mobile |
| `calendar` | Si hay filtros por rango de fecha en admin | Admin date filters |
| `data-table` ⚠️ | NO existe oficialmente en shadcn — armamos uno propio con tanstack-table que cubra todos los casos | AdminUsers, AdminPairs, EvaluatorPresets |
| `sidebar` (shadcn 2024) | Admin shell con nav lateral plegable | AdminShell |
| `empty` (custom) | Ya tenemos `EmptyState` — refactor a primitivo del DS | Toda lista vacía |

### 4.3 Composiciones propias a CREAR en `components/primitives/`

| Componente | Composición | Reemplaza |
|---|---|---|
| **`<Field>`** (compound) | `Field.Root` + `Field.Label` + `Field.Description` + `Field.Control` + `Field.Error` sobre shadcn `Label` + `Input/Textarea/Select` | `components/FieldGroup.tsx` y los Field actuales |
| **`<FormRow>`** | Layout responsive de fields en grid | Reemplaza JSX manual repetido |
| **`<PageShell>`** | Layout consistente (max-width, padding, header slot, breadcrumbs slot) — refactor del actual | `components/PageShell.tsx` actual |
| **`<SectionHeader>`** | Title + description + actions (botones derecha) | Hoy repetido en cada página con divs |
| **`<EmptyState>`** | Icon + title + description + CTA opcional — basado en el actual pero unificado | `components/EmptyState.tsx` actual |
| **`<MetricCard>`** | Stat card para dashboard (value, label, trend, icon) | Cards inline en Admin.tsx |
| **`<DataTable>`** | Wrapper sobre tanstack-table + shadcn table con sorting/filtering/pagination/loading | Tablas inline en Admin |
| **`<ConfirmDialog>`** | AlertDialog wrapper con title/description/confirm/cancel + loading state | Dialogs inline en cada page |
| **`<UnsavedChangesGuard>`** | Hook + Dialog combinado con useBlocker | `components/UnsavedChangesModal.tsx` + lógica suelta |
| **`<RubricaForm>`** | Form completo con 5 dimensiones (DotsRating o Slider) + RHF + Zod | Duplicado hoy en EvaluatorApp + Evaluacion |
| **`<StoryReader>`** | Visor de cuento con marks/notes/highlights — sin scoring | Duplicado hoy en MisGeneraciones + Evaluacion |
| **`<MarkBubble>`** | Bubble de selección de texto para crear nota | `components/SelectionMarkBubble.tsx` refactor |
| **`<StoryCard>`** | Card consistente de cuento (cover + título + meta + actions) | `PreviewCard` + `MyGenerationListItem` (hoy divergen) |
| **`<CharacterBlock>`** (refactor) | Block compound: avatar + nombre + traits + actions | `components/CharacterBlock.tsx` (refactor) |
| **`<GenerationProgress>`** (refactor) | Progress con fases simuladas + ETA | `components/GenerationProgress.tsx` (refactor sobre Progress shadcn) |
| **`<AppShell>`** | Layout autenticado completo (top + nav + content + footer) | `RootLayout` extendido |
| **`<AuthShell>`** (refactor) | Shell para login/registro con bg gradient via token | `components/AuthShell.tsx` (eliminar inline gradient) |
| **`<AdminShell>`** | Layout admin con sidebar (usar shadcn sidebar) | Layout admin inline |
| **`<HeroSection>`** | Hero reusable para landings (EvaluatorApp, Home, Documentacion) | Hero inline duplicado |
| **`<HelpFab>`** (refactor) | FAB de ayuda usando shadcn Dialog + Popover | `components/HelpFab.tsx` (ya existe pero rehacer) |
| **`<CommandPalette>`** (refactor) | Cmdk + shadcn command + lista tipada de rutas | `components/CommandPalette.tsx` (ya existe pero rehacer sobre shadcn) |
| **`<BreadcrumbsAuto>`** | Breadcrumbs derivados del route tree | Nuevo |
| **`<Tag>`** | Reemplazo de `Chip` usando Badge directo + variants tv | Elimina wrapper `Chip` |

### 4.4 Componentes / archivos a ELIMINAR

| Archivo | Por qué | Reemplazo |
|---|---|---|
| `components/Chip.tsx` | Wrapper redundante sobre Badge | Usar `ui/badge` directo + `Tag` cuando se necesite tone semántico |
| `components/Button.tsx` (custom) | Redundante con `ui/button` | Usar `ui/button` directo |
| `components/SelectDropdown.tsx` | Re-inventa shadcn Select | Usar `ui/select` directo |
| `components/Field.tsx` (actual) | Reemplazado por `<Field>` compound | Field compound nuevo |
| `lib/useFocusTrap.ts` | Radix Dialog/Popover ya manejan focus trap | Eliminar si no se usa fuera de Radix |
| `@iconify/react` (dep) | Cero usos | Eliminar de package.json |
| `@tanstack/react-router` (dep) | Cero usos | Eliminar de package.json |
| `@types/react-router-dom` v5 (dep) | Mismatch con v7 (v7 incluye sus propios tipos) | Eliminar |

### 4.5 Componentes a refactorizar SIN cambiar API pública (refactor interno)

- `RootLayout` → renombrar a `AppShell` o componer con él
- `AppMark`, `Colophon`, `ThemeToggle`, `OnboardingFlow` → mantener, limpiar inline styles
- `story-book/*` (8 archivos) → mantener, está bien encapsulado; solo verificar que use tokens y no hex
- `library/*` (4 archivos) → mantener; refactorizar Shelf con virtualización + pagination
- `misGeneraciones/*` (5 archivos) → mantener structure, refactorizar RevisionDiff por XSS

---

## 5. Stack final / cambios de dependencias

### Agregar (devDeps)

```bash
pnpm add -D \
  prettier prettier-plugin-tailwindcss \
  eslint-plugin-jsx-a11y \
  openapi-typescript \
  msw \
  @testing-library/react @testing-library/user-event @testing-library/jest-dom \
  @types/node
```

### Agregar (deps)

```bash
pnpm add @tanstack/react-query @tanstack/react-query-devtools
```

### Eliminar

```bash
pnpm remove @iconify/react @tanstack/react-router @types/react-router-dom
```

### Auditar (decidir en cada PR según uso real)

- `react-pageflip`, `lottie-react`, `react-pdf`, `react-calendar-heatmap`, `vaul`, `embla-carousel-react`

Para cada una: grep, ver dónde se usa, si no se monta en runtime → eliminar.

### Configs nuevas a crear

- `frontend/.prettierrc.json` (con `prettier-plugin-tailwindcss`)
- `frontend/.prettierignore`
- `frontend/eslint.config.js` (agregar plugin jsx-a11y)
- `frontend/scripts/codegen-openapi.mjs` (descarga /openapi.json del docker compose y corre openapi-typescript)
- `frontend/scripts/codegen.sh` o npm script `"codegen": "node scripts/codegen-openapi.mjs"`

### Scripts nuevos en `package.json`

```jsonc
{
  "scripts": {
    "codegen": "node scripts/codegen-openapi.mjs",
    "test": "vitest",
    "test:ui": "vitest --ui",
    "test:coverage": "vitest run --coverage",
    "test:e2e": "playwright test",
    "test:e2e:ui": "playwright test --ui",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "typecheck": "tsc -b --noEmit"
  }
}
```

---

## 6. Skills sugeridas

### Ya instaladas y aplicables (usar en cada PR según corresponda)

| Skill | Cuándo usarla |
|---|---|
| `spec-driven-development` | Spec por PR (siguiendo convención del proyecto), bajo `docs/specs/YYYY-MM-DD-fe-arch-prN/` |
| `vercel-react-best-practices` | Default en cada PR de páginas/componentes |
| `vercel-composition-patterns` | Al diseñar APIs de componentes compound (Field, RubricaForm, StoryReader…) |
| `shadcn` | Cada vez que se agregue/use/personalice un componente shadcn |
| `frontend-design` | Al refinar layouts pesados (Admin dashboard, EvaluatorApp) |
| `emil-design-eng` | Polish final de cada PR (microinteracciones, hover states, focus rings) |
| `ui-ux-pro-max` | Decisiones de UX cuando haya alternativas (densidad, jerarquía) |
| `web-design-guidelines` | Review al final de cada PR para checklist a11y/usabilidad |
| `polish` | Pre-merge de cada PR (alignment, spacing, consistency) |
| `simplify` | Antes de cerrar el PR — pasada de reuso/calidad |
| `requesting-code-review` | Antes del merge final |
| `tailwind-design-system` (instalada por vos via wshobson/agents) | Validar uso de tokens vs hex, sistema de spacing/typography |
| `design-md` | Generar `frontend/DESIGN.md` documentando el DS final |
| `brainstorming` | Si aparece feature nuevo dentro del refactor |

### Skills que conviene que busques con `/find-skills` (no aparecen en tu lista actual)

Te sugiero estos términos de búsqueda — algunos pueden existir, otros no, pero vale la pena chequear:

```
/find-skills tanstack-query           # patrones de queries/mutations, optimistic updates
/find-skills react-testing            # Testing Library + Vitest patterns
/find-skills playwright               # E2E patterns, page object model
/find-skills react-hook-form          # forms + zod resolver patterns
/find-skills openapi codegen          # workflows de codegen, sync con backend
/find-skills accessibility            # checklist a11y para components React
/find-skills storybook                # design system docs + visual regression
/find-skills msw                      # mock service worker para tests
```

Las skills `find-skills` y `keybindings-help` ya las tenés instaladas (útiles para el meta-trabajo).

---


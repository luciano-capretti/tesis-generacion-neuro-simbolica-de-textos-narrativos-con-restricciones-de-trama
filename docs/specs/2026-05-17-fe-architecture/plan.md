# Plan: Refactor integral del frontend

**Spec:** [`spec.md`](./spec.md)
**Rama:** `refactor/fe-architecture`
**Estado:** PLAN (pendiente OK humano antes de avanzar a TASKS).

> Este `plan.md` es la versión SDD condensada del plan extenso aprobado por el humano el 2026-05-17. El plan completo con todo el detalle (auditoría exhaustiva por agente, ratings de severidad, inventario completo de componentes con su acción, detalle por PR, mocks, skills sugeridas, riesgos exhaustivos) vive en **[`plan-extenso/`](./plan-extenso/README.md)** dividido en 3 partes navegables (auditoría + decisiones · arquitectura + stack · PRs + verificación).

## Decisiones de diseño (confirmadas)

| # | Decisión | Elegida | Por qué |
|---|---|---|---|
| 1 | Alcance visual | **Refinar layouts, mantener tokens + fuentes** | El DS actual (oklch + Fraunces/Geist + shadcn bridge) es sólido; el problema es arquitectónico, no visual |
| 2 | Server state | **TanStack Query + devtools** | Elimina race conditions, caching automático, retries, devtools en dev |
| 3 | Estrategia PRs | **8 PRs incrementales** | Ninguno >1500 LOC de diff; reviewables; merge independiente cuando no hay dependencias entre PRs |
| 4 | Mocks | **HTML estáticos en `assets/mocks/` + Storybook stories** | HTML para layouts (abre en browser sin docker, patrón ya existente en `frontend/public/*-preview.html`); Storybook para componentes atómicos |
| 5 | Tests | **Vitest unit + Playwright E2E (6 flows críticos)** | Sweet spot para tesis: cubre componentes y flows sin sobre-ingeniería |
| 6 | Tipos + validación | **openapi-typescript (backend) + Zod (formularios)** | openapi-typescript elimina la duplicación manual de api.ts; Zod cubre runtime validation de inputs de usuario via zodResolver de react-hook-form |
| 7 | Router | **react-router-dom v7 (mantener), eliminar @tanstack/react-router** | v7 ya tiene data router + lazy + errorElement + useBlocker; migrar a TanStack Router es costo grande sin ganancia funcional |
| 8 | Rama | **refactor/fe-architecture** (sale de refactor/db-restructure) | Encaja con la convención del proyecto (`refactor/db-restructure`) |

## Arquitectura objetivo

### Capas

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

Reglas no negociables:
- `components/` NO conoce server state directamente (recibe data como props, salvo widgets autónomos con su propio hook de query).
- `lib/` es 100% puro (sin React, sin hooks, sin DOM). Stdlib del frontend.
- `pages/` orquesta (layout + queries + mutations + composición); cero lógica de dominio inline.
- `schemas/` exporta tipos inferidos junto con el schema (`export type LoginInput = z.infer<typeof loginSchema>`).
- `types/api.gen.ts` NO se edita a mano (lo reescribe `pnpm codegen`).

### Estructura de carpetas final

```
frontend/src/
├── api/                          ← NUEVO (PR 2)
│   ├── client.ts                 HTTP wrapper sobre fetchJson + interceptores
│   ├── queries/                  hooks de TQ agrupados por dominio
│   │   ├── auth.ts
│   │   ├── options.ts            /api/options, /api/aois, /api/presets
│   │   ├── stories.ts            biblioteca, generación, refinements
│   │   ├── evaluator.ts          public scoring + presets
│   │   ├── evaluation.ts         scoring propio + LaaJ
│   │   └── admin.ts              métricas, users, pairs, audit
│   ├── mutations/                mutations agrupadas (mismo splitting)
│   └── keys.ts                   queryKey factories tipados
│
├── components/
│   ├── ui/                       shadcn primitives (no editar a mano)
│   ├── primitives/               composiciones propias (Field, FormRow, PageShell, EmptyState…)
│   ├── layout/                   RootLayout/AppShell, AppTop, AppFooter, AuthShell, AdminShell
│   ├── feedback/                 Toaster, ProgressBar, Skeleton variants, LoadingDots
│   ├── story/                    StoryBook, StoryReader (con marks), StoryCard, BookCover
│   ├── form/                     CharacterBlock, RubricaForm, GenerationFormWizard, PasswordInput
│   ├── data/                     DataTable, MetricCard, ContributionHeatmap, ChartConfig presets
│   ├── navigation/               CommandPalette, BreadcrumbsAuto, ThemeToggle, HelpFab
│   ├── evaluator/                EvaluatorOnboarding, PresetPicker, PairView, RubricaPanel, Help, DebugPanel
│   └── onboarding/               OnboardingFlow + steps
│
├── pages/                        Solo orquestación, <350 LOC cada una
│   ├── public/
│   │   ├── EvaluatorApp.tsx
│   │   ├── Acceso.tsx
│   │   └── Documentacion.tsx
│   ├── app/
│   │   ├── Home.tsx
│   │   ├── Requerimiento/
│   │   │   ├── index.tsx
│   │   │   └── parts/Step{1..5}.tsx
│   │   ├── MisGeneraciones/
│   │   │   ├── index.tsx         list view
│   │   │   ├── Detail.tsx        detail view
│   │   │   ├── parts/            sub-componentes específicos
│   │   │   └── hooks/
│   │   ├── Evaluacion.tsx
│   │   └── Evaluadores.tsx
│   └── admin/
│       ├── Dashboard.tsx         (ex Admin.tsx)
│       ├── tabs/                 (overview, timeseries, breakdown, activity, users)
│       ├── UserDetail.tsx
│       ├── StoryDetail.tsx
│       ├── Pairs.tsx
│       └── PairDetail.tsx
│
├── hooks/                        ← NUEVO ubicación canónica (PR 1)
├── schemas/                      ← NUEVO (PR 2, 4, 5, 7)
├── types/                        ← NUEVO (PR 2)
│   ├── api.gen.ts                generado por openapi-typescript
│   ├── api.ts                    re-exports + helpers
│   ├── domain.ts                 Character, Mark, NoteColor, ScoreDimension
│   └── ui.ts                     variants comunes (Size, Tone, Density…)
├── providers/                    ← NUEVO (PR 2)
│   ├── QueryProvider.tsx
│   └── AppProviders.tsx
├── context/                      sin cambios (AuthContext, ThemeContext)
├── lib/                          ← LIMPIO (PR 1, 8)
│   ├── cn.ts
│   ├── utils.ts
│   ├── constants/
│   ├── dateDisplay.ts
│   ├── storyDisplay.ts
│   ├── spineTheme.ts
│   ├── routePreload.ts
│   ├── saveQueue.ts
│   └── generationUiTiming.ts
├── i18n/                         sin cambios estructurales
├── test/                         ← NUEVO (PR 2)
│   ├── setup.ts                  Vitest setup
│   ├── handlers.ts               MSW handlers compartidos
│   ├── render.tsx                renderWithProviders
│   └── factories/                datos de prueba
├── styles/                       opcional, si index.css crece >500 LOC
├── App.tsx                       providers + router (<80 LOC)
├── main.tsx
└── index.css
```

### Stack final / cambios de dependencias

**Agregar (deps)**: `@tanstack/react-query`, `@tanstack/react-query-devtools`.

**Agregar (devDeps)**: `prettier`, `prettier-plugin-tailwindcss`, `eslint-plugin-jsx-a11y`, `openapi-typescript`, `msw`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `@types/node` (si no está).

**Eliminar**: `@iconify/react`, `@tanstack/react-router`, `@types/react-router-dom`.

**Auditar en PR 8 (eliminar si no se usan)**: `react-pageflip`, `lottie-react`, `react-pdf`, `react-calendar-heatmap`, `vaul`, `embla-carousel-react`.

### Scripts pnpm nuevos

```jsonc
{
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
```

## Orden de ejecución (PRs)

```
PR 1 (Foundation)
  └─ PR 2 (Capa de datos + tipos)
       └─ PR 3 (Primitives + Storybook)
            └─ PR 4 (Layouts + Acceso + Home + a11y)
                 ├─ PR 5 (EvaluatorApp)            ┐
                 ├─ PR 6 (MisGeneraciones + Eval)  │  Pueden ir en paralelo
                 └─ PR 7 (Requerimiento)           ┘  si hay tiempo
                      └─ PR 8 (Admin + cleanup final)
```

Dependencias:
- PR 2 depende de PR 1 (tooling + estructura).
- PR 3 depende de PR 2 (necesita test setup para crear tests de primitives).
- PR 4 depende de PR 3 (usa primitives nuevas + AppShell).
- PRs 5/6/7 dependen de PR 4 (usan layouts + primitives). Entre sí son independientes.
- PR 8 depende de los tres anteriores (cleanup final asume todo migrado).

## Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| `refactor/db-restructure` cambia tipos del API durante el refactor FE | Alta | Media | `pnpm codegen` después de cada rebase; `tsc -b` falla rápido si hay mismatch. Rebase semanal de `refactor/fe-architecture` sobre la padre. |
| useBlocker / data router incompatible con TQ | Baja | Media | Migración gradual + tests E2E que cubren navegación con cambios sin guardar |
| Performance regression al introducir TQ | Baja | Baja | Devtools en dev; staleTime configurado por query según uso; comparar render counts con React DevTools |
| Codegen rompe si docker no está up | Baja | Baja | Script con fallback: si /openapi.json no responde, error claro con instrucciones (`docker compose up` primero) |
| Splitear MisGeneraciones rompe edge cases del flow de unsaved changes | Media | Alta | E2E exhaustivo cubriendo: leave con cambios → modal → confirm/cancel; reload con cambios; navigation history |
| Eliminar deps "auditadas" rompe algo no testado | Baja | Media | Antes de eliminar cada dep: grep exhaustivo + smoke E2E |
| RevisionDiff refactor introduce diff visual | Media | Baja | Tests de snapshot del output JSX para cuentos de prueba |
| Conflictos al rebasear sobre `refactor/db-restructure` | Alta | Media | Rebase frecuente (semanal); preferir merges chicos sobre acumular |

## Skills a usar (orden sugerido en cada PR)

1. `spec-driven-development` — generar spec/plan/tasks de cada PR antes de codear
2. `vercel-react-best-practices` — default al escribir componentes
3. `vercel-composition-patterns` — al diseñar APIs de compound components
4. `shadcn` — al agregar/usar componentes shadcn
5. `frontend-design` — al refinar layouts pesados
6. `tailwind-design-system` — validar uso de tokens y sistema de spacing
7. `emil-design-eng` — polish de microinteracciones
8. `polish` — pre-merge de cada PR
9. `simplify` — pasada final de reuso/calidad
10. `web-design-guidelines` — review a11y/UX
11. `requesting-code-review` — antes del merge final
12. `design-md` — generar `frontend/DESIGN.md` (PR 3) y actualizar en PR 8

## Verificación end-to-end (post PR 8)

```bash
docker compose up --build
cd frontend && pnpm build                # tsc + vite, 0 warnings
cd frontend && pnpm typecheck            # 0 errors
cd frontend && pnpm lint                 # 0 errors (warnings OK)
cd frontend && pnpm format:check         # clean
cd frontend && pnpm test                 # green
cd frontend && pnpm test:coverage        # >50%
cd frontend && pnpm test:e2e             # 6 suites green
cd frontend && pnpm storybook            # navegar todas las stories
cd frontend && pnpm codegen              # 0 diff post-codegen

# Manual smoke
# /, /login, /registro, /dashboard, /requerimiento, /mis-generaciones,
# /evaluacion, /evaluadores, /documentacion, /admin → cada una funciona

# Lighthouse
# Chrome DevTools → a11y >=95 en páginas críticas
```

---

**Próximo paso:** review humana de este plan → si OK, paso a TASKS (ya escrito como `tasks.md` adjunto, con el desglose por PR).

# Refactor integral del frontend — `refactor/fe-architecture`

> **Plan extenso** · Parte **1 de 3** · [📑 Índice](./README.md) · [Siguiente → Arquitectura + Stack](./02-arquitectura-stack.md)

**En esta parte:** Contexto del refactor · TL;DR · Auditoría completa del estado actual (lo bueno, lo malo, mega-componentes, stack heredado vs target) · Decisiones tomadas confirmadas.


> Plan extenso con auditoría completa del FE actual + arquitectura objetivo + plan de 8 PRs incrementales.
> Rama padre: `refactor/db-restructure` · Rama hija: `refactor/fe-architecture`

---

## Contexto

El frontend bajo `frontend/` lleva ~7 meses creciendo orgánicamente como complemento del backend de la tesis. Hoy son **~11.700 líneas en 13 páginas**, con 5 mega-páginas (>900 líneas) que concentran el **72% del código** y mezclan presentación, estado, fetching, lógica de dominio y side effects en un único `default export`. El stack es excelente (React 19, Vite 7, Tailwind v4, shadcn/ui `new-york` con 25 componentes instalados, tokens oklch perceptually-uniform, fuentes editorial-grade Fraunces+Geist) pero la **arquitectura de aplicación** quedó atrás del design system: cada página llama `fetchJson` directo en `useEffect`, los tipos del backend están copiados a mano en `lib/api.ts` (1221 líneas), no hay tests reales, y hay duplicación seria entre `Evaluacion.tsx` y `MisGeneraciones.tsx` (~400 líneas compartidas de lógica de marcas/scoring).

El objetivo de este refactor NO es rediseñar visualmente (el design system ya es sólido) ni hacer una v2 conceptual, sino **dejar la arquitectura a la altura del design system**: server state con TanStack Query, tipos auto-generados desde OpenAPI, formularios con Zod, mega-páginas spliteadas en componentes pequeños y reutilizables, layouts pulidos, tests reales sobre los flows críticos, y storybook como documentación viva del DS. El resultado tiene que ser código que se lea en 30 segundos, sin duplicación, con componentes lo suficientemente genéricos para que cada página nueva sea instanciar piezas y no escribir lógica.

**Trabajamos sobre `refactor/db-restructure` porque ese refactor va a tocar tipos del API (Pydantic) que el FE consume.** El codegen automático del PR 2 nos protege de que cualquier rename del schema rompa el FE silenciosamente: si cambia el backend, los tipos TS cambian solos y el `tsc -b` del build avisa qué hay que arreglar.

---

## TL;DR

- **8 PRs incrementales** (ninguno >1500 líneas de diff aprox), mergeables independientemente
- **Mantener**: tokens oklch, fuentes Fraunces/Geist, shadcn `new-york`, react-router-dom v7, i18next, Storybook
- **Agregar**: TanStack Query, openapi-typescript codegen, Zod schemas para formularios, Prettier + plugin de Tailwind, eslint-plugin-jsx-a11y, msw para tests
- **Eliminar**: `@iconify/react` (cero usos), `@tanstack/react-router` (huérfano), `@types/react-router-dom` v5 (mismatch con v7), wrappers innecesarios (`Chip`, `Button` custom redundante)
- **Splitear**: MisGeneraciones (2370 → 4-5 componentes), Admin (1972 → secciones por tab), EvaluatorApp (1939 → fases del flow como sub-componentes), Requerimiento (1297 → wizard como compound component), Evaluacion (925 → reusar piezas con MisGeneraciones)
- **Dedup**: extraer `StoryReader` (visor de cuento con marks) compartido por Evaluacion+MisGeneraciones, `RubricaForm` compartido por EvaluatorApp+Evaluacion
- **Entregables visuales**: HTML mocks en `assets/mocks/` antes de cada PR de página + Storybook stories para cada primitiva del DS
- **Tests**: Vitest + Testing Library para componentes, Playwright E2E para 6 flows críticos (login, registro, evaluator-public, generación, edición con marcas, admin metrics)

---

## 1. Auditoría del estado actual

### 1.1 Lo que ESTÁ bien (no tocar)

| Área | Estado | Notas |
|---|---|---|
| **Tokens de color** | ✅ Excelente | `frontend/src/index.css:34-73` — paleta oklch (paper/ink/accent warm+cool/mark/danger/success), perceptually-uniform, dark mode via `data-theme` attribute |
| **Bridge shadcn** | ✅ Excelente | `frontend/src/index.css:75-119` — `@theme inline` mapea tokens custom a vars que consumen los componentes shadcn (bg-background, text-foreground, etc.) sin doble fuente de verdad |
| **Tipografía** | ✅ Excelente | Fraunces (display serif) + Source Serif 4 (body serif) + Geist (sans) + Geist Mono. Cargadas via Google Fonts. Editorial-grade. |
| **shadcn instalado** | ✅ 25 componentes | `frontend/src/components/ui/*` — alert, avatar, badge, button, card, carousel, chart, command, dialog, dropdown-menu, input, label, popover, progress, scroll-area, select, separator, sheet, skeleton, table, tabs, textarea, toggle-group, toggle, tooltip + animated-theme-toggler |
| **components.json** | ✅ OK | `frontend/components.json` — style `new-york`, baseColor `neutral`, cssVariables true, registry `@magicui` habilitado |
| **Vite + TS** | ✅ Strict | React 19.1.1, Vite 7.1.9, TS 5.9.3 strict, alias `@/*`, plugin `@tailwindcss/vite` |
| **Router base** | ✅ data router | `frontend/src/App.tsx` — `createBrowserRouter` + `RouteErrorBoundary` + lazy loading + `Navigate` 404 → "/" |
| **Mobile globals** | ✅ Pulido | `frontend/src/index.css:11-31` — iOS zoom-fix en inputs, overflow-x clip, overscroll-behavior-y none |
| **vite:preloadError** | ✅ Pensado | `frontend/src/main.tsx:13-18` — chunks viejos tras deploy → redirect a "/" en vez de crashear |
| **API ApiError class** | ✅ Bien tipada | `frontend/src/lib/api.ts:3-13` — status + detail + parseDetail() que entiende FastAPI validation errors |
| **Theme + Auth context** | ✅ Mínimos correctos | `frontend/src/context/{ThemeContext,AuthContext}.tsx` — sin sobre-ingeniería |

### 1.2 Lo que está MAL (prioridad de fix)

| # | Problema | Severidad | Ubicación | PR donde se arregla |
|---|---|---|---|---|
| 1 | **Mega-páginas (>900 LOC)** mezclan presentación + state + fetching + dominio | 🔴 CRÍTICA | `pages/{MisGeneraciones,Admin,EvaluatorApp,Requerimiento,Evaluacion}.tsx` | PRs 5-8 |
| 2 | **Sin server state**: cada componente fetch + useEffect → race conditions, refetch innecesario, sin caché | 🔴 CRÍTICA | Toda página | PR 2 |
| 3 | **Tipos del backend duplicados a mano** en api.ts (1221 LOC, 100+ interfaces) | 🔴 CRÍTICA | `frontend/src/lib/api.ts` | PR 2 |
| 4 | **Duplicación grave**: `StoryBook` lazy + marks/scoring/notes/export entre Evaluacion y MisGeneraciones | 🔴 ALTA | `pages/{Evaluacion,MisGeneraciones}.tsx` + `components/SelectionMarkBubble.tsx` | PR 6 |
| 5 | **Cero tests reales** en `frontend/` (solo 1 story Storybook) | 🔴 ALTA | `frontend/src/**/*.{test,stories}.tsx` | PR 3 setup + cada PR sus tests |
| 6 | **Wrappers innecesarios sobre shadcn**: `Chip` re-exporta Badge, `Button` custom redundante con `ui/button.tsx` | 🟠 MEDIA | `components/{Chip,Button}.tsx` | PR 3 |
| 7 | **Inline styles** y `oklch()` hardcoded en JSX en vez de tokens (45+ ocurrencias) | 🟠 MEDIA | `pages/{Acceso,Home}.tsx` principalmente | PR 4 |
| 8 | **State explosion**: useState múltiples para form (Requerimiento: 8+ states) en vez de useReducer/react-hook-form | 🟠 MEDIA | `pages/{Requerimiento,EvaluatorApp,Acceso}.tsx` | PRs 5-7 |
| 9 | **Prop drilling profundo**: Requerimiento → FormAside → Field → Input (4 niveles) | 🟠 MEDIA | Requerimiento + EvaluatorApp flow | PRs 5, 7 |
| 10 | **Sin Prettier** ni `prettier-plugin-tailwindcss` (clases Tailwind sin orden canónico) | 🟡 BAJA | Repo entero | PR 1 |
| 11 | **Sin `eslint-plugin-jsx-a11y`**, hay `aria-hidden` mal usado y `role=radiogroup` sin radios reales | 🟡 BAJA | EvaluatorApp + Acceso | PR 1 + correcciones en PRs de pages |
| 12 | **Deps huérfanas**: `@iconify/react` (cero usos), `@tanstack/react-router` (cero usos), `@types/react-router-dom` v5 (mismatch con v7) | 🟡 BAJA | `frontend/package.json` | PR 1 |
| 13 | **Diff renderizado como `innerHTML`** sin sanitize | 🟠 MEDIA (XSS risk) | `components/misGeneraciones/RevisionDiff.tsx` | PR 6 |
| 14 | **No virtualization** en tabla de usuarios admin + Shelf de cuentos (500 items hardcoded limit) | 🟠 MEDIA | Admin.tsx, library/Shelf.tsx | PR 8 + PR 6 |
| 15 | **Magic strings / arrays sin constantes**: `NOTE_COLORS`, `STEP_KEYS`, `MODE_LABELS` duplicados | 🟡 BAJA | Cross-page | PR 4 (mover a `frontend/src/lib/constants/`) |
| 16 | **Hooks custom en `lib/`** mezclados con utils (sin carpeta `hooks/` aunque `components.json` la alias) | 🟡 BAJA | `frontend/src/lib/use*.ts` | PR 1 (mover a `hooks/`) |
| 17 | **localStorage parseado sin schema** (fingerprint, lastStoryRequest) → silently broken si el shape cambia | 🟡 BAJA | `lib/api.ts:38-49` | PR 2 (validar con Zod) |
| 18 | **Storybook con 1 sola story** (PageShell) | 🟡 BAJA | `frontend/src/**/*.stories.tsx` | PR 3 + cada componente nuevo |

### 1.3 Mega-componentes (top offenders confirmados con `wc -l`)

```
2370  MisGeneraciones.tsx   ← MEGA: lista + detalle + timeline + diffs + toolbar + sugerencias inline + export
1972  Admin.tsx              ← MEGA: dashboard overview + timeseries + breakdown + activity + users + 6 chartConfigs inline
1939  EvaluatorApp.tsx       ← MEGA: onboarding + presets + pares + rúbrica + dialog imperativo + help + debug
1297  Requerimiento.tsx      ← MEGA: form wizard 5 pasos + chars + presets + preview + persistencia
 925  Evaluacion.tsx         ← LARGE: rúbrica + marks + visor + export (duplicación con MisGeneraciones)
 809  Evaluadores.tsx        ← LARGE: tabla evaluadores + form config + slots
 539  Acceso.tsx             ← MEDIO: login + registro inline + validación manual
 531  Documentacion.tsx      ← MEDIO: contenido estático mayormente
 457  AdminStoryDetail.tsx
 309  Home.tsx
 264  AdminUserDetail.tsx
 147  AdminPairDetail.tsx
 129  AdminPairs.tsx
─────
11688 total
```

**Objetivo post-refactor**: ninguna página > 350 LOC. El JSX queda como orquestación; toda la lógica vive en hooks (`use*`), componentes (`components/`) y schemas (`schemas/`).

### 1.4 Stack heredado vs target

| Dep | Hoy | Target | Acción |
|---|---|---|---|
| `react` / `react-dom` | 19.1.1 | 19.1.1 | ✅ Mantener |
| `vite` | 7.1.9 | 7.1.9 | ✅ Mantener |
| `tailwindcss` | 4.1.14 | 4.1.14 | ✅ Mantener |
| `typescript` | 5.9.3 strict | 5.9.3 strict | ✅ Mantener |
| `@radix-ui/*` (17 paquetes) | varios | varios | ✅ Mantener |
| `tailwind-merge` + `tailwind-variants` + `cva` + `clsx` | ✅ | ✅ | ✅ Mantener |
| `react-hook-form` + `@hookform/resolvers` | ✅ | ✅ | ✅ Activar (hoy casi sin uso) |
| `zod` | 4.1.12 | 4.1.12 | ✅ Activar (hoy sin uso) |
| `lucide-react` | 1.8.0 | 1.8.0 | ✅ Mantener como ÚNICO icon set |
| `sonner` | ✅ | ✅ | ✅ Mantener (AppToaster) |
| `cmdk` | ✅ | ✅ | ✅ Mantener (CommandPalette) |
| `react-router-dom` | 7.9.4 | 7.9.4 | ✅ Mantener (data router) |
| `@tanstack/react-table` | 8.21.3 | 8.21.3 | ✅ Mantener (Admin tables) |
| `@tanstack/react-query` | ❌ | **AGREGAR** | + `@tanstack/react-query-devtools` |
| `openapi-typescript` | ❌ | **AGREGAR** (devDep) | Codegen desde /openapi.json |
| `msw` | ❌ | **AGREGAR** (devDep) | Mocks para Vitest + Storybook |
| `prettier` + `prettier-plugin-tailwindcss` | ❌ | **AGREGAR** (devDep) | Class sorting + format consistente |
| `eslint-plugin-jsx-a11y` | ❌ | **AGREGAR** (devDep) | A11y en lint |
| `@testing-library/react` + `@testing-library/user-event` + `@testing-library/jest-dom` | ❌ | **AGREGAR** (devDep) | Para Vitest |
| `@iconify/react` | 6.0.2 | ❌ | **ELIMINAR** (cero usos) |
| `@tanstack/react-router` | 1.132.47 | ❌ | **ELIMINAR** (huérfana) |
| `@types/react-router-dom` (v5) | 5.3.3 | ❌ | **ELIMINAR** (mismatch con v7) |
| `react-pageflip` | 2.0.3 | TBD | Auditar uso en PR 8; si solo lo usa StoryBook y no es crítico, eval reemplazar |
| `lottie-react` | 2.4.1 | TBD | Auditar — ¿hay alguna Lottie animation real? Si no, eliminar |
| `react-pdf` | 10.2.0 | TBD | Auditar — ¿hay export PDF? Si no se usa, eliminar (peso ~400KB) |
| `react-calendar-heatmap` | 1.10.0 | TBD | Auditar — `ContributionHeatmap.tsx` ¿se usa? |
| `vaul` | 1.1.2 | TBD | Drawer mobile — auditar uso; si no se monta, eliminar |
| `embla-carousel-react` | 8.6.0 | TBD | Si solo lo usa `ui/carousel.tsx` shadcn y no se monta, eliminar |
| `i18next` + `react-i18next` | ✅ | ✅ | ✅ Mantener; mover strings hardcoded a `t()` (carry-over) |

---

## 2. Decisiones tomadas (confirmadas)

| # | Decisión | Elegida |
|---|---|---|
| 1 | **Alcance visual** | Refinar layouts pesados, mantener tokens + fuentes |
| 2 | **Server state** | TanStack Query + devtools |
| 3 | **PRs** | Múltiples incrementales (~8 PRs) |
| 4 | **Mocks** | HTML estáticos en `assets/mocks/` + Storybook stories |
| 5 | **Tests** | Vitest unit + Playwright E2E críticos |
| 6 | **Tipos + validación** | `openapi-typescript` (tipos backend) + Zod (formularios) |
| 7 | **Router** | Mantener react-router-dom v7, eliminar dep huérfana |
| 8 | **Rama** | `refactor/fe-architecture` (sale de `refactor/db-restructure`) |

Decisiones que tomo yo (no preguntadas pero parte del refactor):

| Decisión | Justificación |
|---|---|
| Unificar en `lucide-react` y eliminar `@iconify/react` | Cero usos hoy; doble icon library agrega peso y confusión |
| Mover hooks a `frontend/src/hooks/` | `components.json` ya tiene el alias `hooks: @/hooks`; hoy viven mezclados con utils en `lib/` |
| Extraer types a `frontend/src/types/` | api.ts es monolítico; separar tipos generados (`types/api.gen.ts`) de tipos de dominio (`types/domain.ts`) |
| Constantes a `frontend/src/lib/constants/` | NOTE_COLORS, MODE_LABELS, STEP_KEYS hoy se duplican en cada página |
| Mantener i18next (todo en `es`) | Ya está; mover strings hardcoded a `t()` (carry-over a tracking en `docs/process/carry-over.md`) |
| Storybook escalado | Story por componente atómico (Button, Field, Card variants…); cubre el doble propósito de docs + visual regression |
| Reemplazar `innerHTML` de RevisionDiff por render JSX seguro | XSS risk; usar lib como `react-diff-view` o un mapeo manual de hunks a `<ins>/<del>` |

---


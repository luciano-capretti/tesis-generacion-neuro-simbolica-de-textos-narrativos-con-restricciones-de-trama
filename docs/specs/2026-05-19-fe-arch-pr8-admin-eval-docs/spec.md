# Spec: PR FE-8 — Admin + Evaluadores + Documentacion + cleanup final

> Fase: **SPECIFY**
> Rama: `refactor/fe-arch-pr8-admin-eval-docs` (base: `refactor/fe-architecture`)
> Fecha: 2026-05-19
> **Último PR del refactor integral del frontend.**

---

## Objetivo

Cerrar el refactor del frontend tocando las pages que quedaron sin migrar:
- `Admin.tsx` (1893 LOC) — mega-page con 5 tabs (Overview/TimeSeries/Breakdown/Activity/Users)
- `AdminUserDetail.tsx` (258 LOC)
- `AdminStoryDetail.tsx` (426 LOC)
- `AdminPairs.tsx` (127 LOC) + `AdminPairDetail.tsx` (159 LOC)
- `Evaluadores.tsx` (802 LOC) — tabla LaaJ + form configuración
- `Documentacion.tsx` (498 LOC) — contenido mayormente estático

Más cleanup del refactor integral:
- Crear `<DataTable>`, `<MetricCard>`, `<AdminShell>` (primitives que el master plan dejó para este PR)
- Audit deps no usadas (`lottie-react`, `react-pdf` — ningún consumer; `vaul` — solo story sin runtime mount)
- Si todo lo demás migró a TQ, evaluar borrar el shim `lib/api.ts` (los `lib/api.legacy.ts` exports siguen necesarios para tipos hasta el codegen real, pero `lib/api.ts` puede dejar de re-exportar functions ya migradas)

**Constraint principal** (memoria `feedback_refactor_preserve_visual`): visual **idéntico** al actual. Refactor = código mejor (TanStack Query, primitives reusables, RHF+Zod, split de mega-pages), NUNCA rediseño.

## Supuestos

1. Los hooks `api/queries/admin.ts` (11 hooks: useAdminOverview, useAdminTimeseries, useAdminBreakdown, useAdminTopEndpoints, useAdminRecentActivity, useAdminGenerations, useAdminGenerationDetail, useAdminUsers, useAdminUserSummary, useAdminUserGenerations) ya existen desde PR FE-2 y cubren el 90% de los fetches admin. Si falta alguno (ej. pairs admin) se suma en `api/queries/admin.ts` antes de tocar el page.
2. `react-table` (`@tanstack/react-table`) ya está instalado (lo usaba Admin originalmente). El `<DataTable>` se construye sobre él.
3. `pages/Admin.tsx` tiene 5 tabs visibles vía sticky nav + scroll. NO es un router con sub-routes — todo vive en la misma URL. El split mecánico es por sub-component (1 tab = 1 file en `parts/`).
4. `<AdminShell>` con sidebar (recomendado por master plan) es OPCIONAL para este PR — solo entra si encaja con el visual actual del admin sin alterarlo. Si el visual actual no tiene sidebar, no se fuerza.
5. `Documentacion.tsx` es 80% texto + 20% logic; refactor mínimo (mover strings duplicados a constants, usar `<Accordion>` shadcn para secciones colapsables si ya hay esa intención visual; si no, no se fuerza).
6. `lib/api.ts` (el shim de 17 LOC) NO se borra en este PR mientras `lib/api.legacy.ts` (1115 LOC) siga existiendo. La promesa del master plan era "cuando `legacy.ts` llegue a 0 LOC efectivo, los dos se borran juntos" — eso requiere el codegen real, que está fuera de scope de este PR.

## Stack

Sin nuevas deps. **Eliminar**:
- `lottie-react` (0 consumers)
- `react-pdf` (0 consumers)
- `vaul` (solo story de drawer; sin runtime mount confirmado)

## Comandos

Estándar (`docker compose up --build`, `pnpm test`, etc.).

## Estructura del proyecto (target tras este PR)

```
frontend/src/
├── components/
│   ├── data/                            [NUEVO]
│   │   ├── DataTable.tsx                generic table con tanstack-table + shadcn
│   │   ├── DataTable.stories.tsx
│   │   ├── DataTable.test.tsx
│   │   ├── MetricCard.tsx               stat card (value + label + trend opcional + icon)
│   │   ├── MetricCard.stories.tsx
│   │   ├── MetricCard.test.tsx
│   │   └── index.ts
│   ├── layout/                          [extiende lo que hay]
│   │   └── AdminShell.tsx               [OPCIONAL] solo si encaja con visual actual
│   └── ui/drawer.tsx                    [BORRADO] sin runtime consumer
│
├── pages/
│   ├── admin/                           [NUEVO carpeta — split de Admin.tsx]
│   │   ├── Dashboard/
│   │   │   ├── index.tsx                orquestación + tab nav (<400 LOC)
│   │   │   ├── tabs/
│   │   │   │   ├── OverviewTab.tsx      Metrics + KPIs
│   │   │   │   ├── TimeSeriesTab.tsx    Charts temporales
│   │   │   │   ├── BreakdownTab.tsx     Splits por mode/model/source
│   │   │   │   ├── ActivityTab.tsx      Recent activity list
│   │   │   │   └── UsersTab.tsx         Users table
│   │   │   └── shared.ts                tipos + helpers
│   │   ├── UserDetail.tsx               (ex AdminUserDetail.tsx)
│   │   ├── StoryDetail.tsx              (ex AdminStoryDetail.tsx)
│   │   ├── Pairs.tsx                    (ex AdminPairs.tsx)
│   │   └── PairDetail.tsx               (ex AdminPairDetail.tsx)
│   │
│   ├── Evaluadores.tsx                  [REFACTOR — <802 LOC; reusa DataTable + RHF/Zod]
│   └── Documentacion.tsx                [REFACTOR — moderado; <300 LOC]
│
├── schemas/                             [extiende lo que hay]
│   └── evaluador-config.ts              [NUEVO] Zod para form de Evaluadores
│
└── lib/api.legacy.ts                    sigue tal cual (codegen real no entra en este PR)
```

## Estilo de código

Mismo del proyecto. Patrón establecido por PRs FE-3..7:
- Compound components donde aplique (`<DataTable.Root + Header + Body + Pagination>`)
- React 19 ref-as-prop (no `forwardRef`)
- Inline styles SOLO con justificación documentada
- Tokens del DS para colores; nada de `oklch()` hardcoded
- TQ para fetches; mutations componen `onSuccess` (no sobreescriben)
- i18n keys para mensajes user-facing

`<DataTable>` API tentativa:

```tsx
interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  isLoading?: boolean;
  emptyState?: ReactNode;
  // Opt-in features
  sortable?: boolean;
  filterable?: boolean;
  paginated?: boolean | { pageSize: number };
}
```

## Estrategia de testing

| Pieza | Tests |
|---|---|
| `<DataTable>` | render con data, empty state, sortable column, pagination |
| `<MetricCard>` | render con value + label, con trend up/down, con icon |
| `pages/admin/Dashboard/tabs/*` | smoke render de cada tab con mock data |
| `pages/admin/UserDetail` | smoke con userId, render del summary + heatmap |
| `pages/Evaluadores` | smoke + form submit |
| `pages/Documentacion` | smoke (mayormente estático) |

Cobertura mínima: +20 nuevos tests.

## Límites

**Siempre:**
- Visual idéntico al actual.
- Tests + typecheck + lint verdes antes de cada commit.
- Commit SDD (spec+plan+tasks) PRIMERO + push + crear PR draft (workflow nuevo establecido en PR FE-7).
- Conventional Commits sin co-author.
- pnpm.

**Preguntar primero:**
- Si la migración del tab Users a `<DataTable>` cambia visualmente la tabla actual (ordering, paginación, sticky header, etc.).
- Si el split de Admin.tsx en 5 tabs files agrega prop-drilling notable (state de filtros compartido entre tabs).
- Si `<AdminShell>` no encaja con el visual actual — en ese caso lo dropeo (no forzar, regla CO-15).
- Si borrar `vaul` rompe algo no detectado (grep dijo "solo story", confirmar antes).

**Nunca:**
- Cambiar el visual del admin/evaluadores/documentacion.
- Tocar tipos del backend (`lib/api.legacy.ts`).
- Mergear sin OK explícito.

## Criterios de éxito

1. `Admin.tsx` (1893) → `pages/admin/Dashboard/index.tsx` <400 LOC + cada tab <300 LOC.
2. `Evaluadores.tsx` (802) → <400 LOC.
3. `Documentacion.tsx` (498) → <300 LOC.
4. `AdminUserDetail/StoryDetail/Pairs/PairDetail` → migrados a `pages/admin/*` con cero `fetchJson` directo.
5. `<DataTable>` consumido en ≥2 lugares (Admin Users tab + Evaluadores).
6. `<MetricCard>` consumido en Admin Overview (al menos 4 cards).
7. Cero llamadas `fetchJson` o functions directas de `lib/api` en `pages/admin/*` y `pages/Evaluadores.tsx` (solo type imports OK).
8. `lottie-react`, `react-pdf`, `vaul` eliminadas de `package.json`.
9. Suite tests: +20 nuevos (DataTable + MetricCard + smoke de tabs).
10. Comparación visual pixel-equivalent contra `refactor/fe-architecture` en `/admin`, `/admin/users/:id`, `/admin/stories/:id`, `/admin/pairs`, `/admin/pairs/:id`, `/evaluadores`, `/documentacion`.

## Preguntas abiertas

1. **`<AdminShell>` con sidebar**: el master plan lo proponía, pero el Admin actual NO tiene sidebar — es un mega-page lineal. ¿Lo creamos igual (decisión de rediseño) o lo dropeamos (visual idéntico)? **Mi recomendación**: dropear y abrir CO si en un PR futuro se decide rediseñar el admin.
2. **Tab Users → `<DataTable>`**: la tabla actual del tab Users posiblemente ya tiene su propio styling. Si `<DataTable>` cambia el visual, ¿prefieres NO migrarlo y dejar la tabla inline? **Mi recomendación**: probar la migración; si pasa el visual-check, OK; si no, dejarla inline y marcar el tab Users en carry-over.
3. **`<AdminShell>` + breadcrumbs**: el `<BreadcrumbsAuto>` del PR FE-3 sigue sin consumer (CO-15). Si dropeamos `<AdminShell>`, también dropeamos `<BreadcrumbsAuto>` (cierra CO-15).
4. **Documentacion**: ¿hacer refactor mínimo (mover constantes, RHF si hay form) o no tocar (es 80% texto)? **Mi recomendación**: mínimo + opcional `<Accordion>` si las secciones del page ya son colapsables semánticamente.

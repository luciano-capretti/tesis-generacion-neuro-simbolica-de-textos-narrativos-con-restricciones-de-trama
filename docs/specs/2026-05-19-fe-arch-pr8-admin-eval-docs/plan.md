# Plan: PR FE-8 — Admin + Evaluadores + Documentacion + cleanup final

> Fase: **PLAN**
> Rama: `refactor/fe-arch-pr8-admin-eval-docs` (base: `refactor/fe-architecture`)
> Fecha: 2026-05-19
> Spec: `./spec.md`

---

## Filosofía del plan

Es el **último PR del refactor integral**. Hay tres bloques independientes (Admin / Evaluadores / Documentacion) + cleanup final. Estrategia: ir de **primitives → consumers → cleanup** para no andar refactorizando primitives a mitad del consumo.

Memoria `feedback_refactor_preserve_visual`: cada page tiene que quedar pixel-equivalente al actual. El refactor toca solo arquitectura (TQ + split + primitives), nunca diseño.

Memoria `feedback_sdd_commit_strategy` + workflow nuevo PR FE-7: **T0 commitea spec+plan+tasks JUNTO, pushea, crea PR draft #59**. Recién después T1...Tn implementan.

---

## Orden de ejecución

```
T0 SDD: spec + plan + tasks → 1 commit + push + crear PR draft #59
 │
 ├─ T1  primitives: <DataTable> + tests + story
 ├─ T2  primitives: <MetricCard> + tests + story
 │
 ├─ T3  split Admin.tsx → pages/admin/Dashboard/{index, tabs/*, shared}
 │         OverviewTab consume <MetricCard>
 │         UsersTab consume <DataTable> (validar visual; si rompe, fallback inline)
 │
 ├─ T4  migrar AdminUserDetail → pages/admin/UserDetail.tsx (TQ-only, sin fetchJson)
 ├─ T5  migrar AdminStoryDetail → pages/admin/StoryDetail.tsx (TQ-only)
 ├─ T6  migrar AdminPairs → pages/admin/Pairs.tsx (TQ + <DataTable>)
 ├─ T7  migrar AdminPairDetail → pages/admin/PairDetail.tsx (TQ-only)
 │
 ├─ T8  refactor Evaluadores.tsx (<400 LOC; <DataTable> + RHF/Zod + schema)
 │
 ├─ T9  refactor Documentacion.tsx (<300 LOC; constants + Accordion si encaja)
 │
 ├─ T10 cleanup deps: rm lottie-react + react-pdf + vaul; pnpm install; smoke
 │
 └─ T11 verify final: typecheck + lint + test + build + smoke visual de todas las rutas
```

Cada T (excepto T0) cierra con su propio commit Conventional. T0 es el único que toca docs/.

---

## Decisiones de implementación

### `<DataTable>` (T1)
- Sobre `@tanstack/react-table` (ya instalado).
- Compound: `DataTable.Root` + ya el wrapper sabe header+body+pagination según props (`paginated`, `sortable`).
- Default sin sticky header (matchear visual actual del tab Users).
- `isLoading` → render N skeleton rows (N = `pageSize` o 5).
- `emptyState` slot — si no se pasa, render simple `<EmptyState>` con título genérico i18n.
- Pagination minimal: ← N de M → (no jumper de page numbers todavía; ningún tab actual lo tiene).
- Tests: render con data, empty, loading skeleton, sortable click, paginated next/prev.

### `<MetricCard>` (T2)
- Props: `label`, `value` (string|number|ReactNode), `trend?` (`{ direction: "up"|"down"|"flat", text: string }`), `icon?` (ReactNode), `isLoading?`.
- Visual: matchea cards actuales del Admin Overview (auditar Admin.tsx antes de definir el spacing exacto).
- React 19 ref-as-prop. Sin variants (la jerarquía de colors la dicta el icon/trend, no el card en sí).

### Split Admin.tsx (T3)
- Auditar Admin.tsx primero: identificar boundaries entre los 5 tabs + estado compartido (filtros, rango de fecha).
- State compartido (range, mode filters) **se queda en `Dashboard/index.tsx`** y se pasa por props a cada tab → cero context para este PR (memoria preserve_visual: no inventar arquitectura nueva).
- Cada tab usa los hooks `useAdminOverview`, `useAdminTimeseries`, etc. que ya existen.
- Charts (chartConfigs inline en Admin.tsx) → mover a `Dashboard/shared.ts` como constantes.
- Tab Users: intentar `<DataTable>`; si el visual diverge (sort/paginate distinto), dejar tabla inline en `UsersTab.tsx` y anotar en carry-over.

### Sub-pages admin (T4-T7)
- Movimiento mecánico: `pages/AdminX.tsx` → `pages/admin/X.tsx`.
- Update imports en `App.tsx`.
- Reemplazar cualquier `fetchJson` directo por hook de `api/queries/admin.ts` (si falta el hook, sumarlo ahí primero).
- T6 (Pairs) usa `<DataTable>` — segundo consumer del primitive (criterio de éxito #5).
- NO agregar nav link a `/admin/pairs` (CO-11 deferido fuera de scope, confirmado por usuario).

### Refactor Evaluadores (T8)
- Crear `schemas/evaluador-config.ts` con Zod.
- Migrar form a RHF + zodResolver.
- Tabla de evaluadores → `<DataTable>` (tercer consumer).
- Si pasa de 400 LOC, splitear en `pages/Evaluadores/{index.tsx, parts/{EvaluadorTable,EvaluadorForm}.tsx}` (mismo pattern que Requerimiento del PR FE-7).

### Refactor Documentacion (T9)
- Auditar primero: ¿hay secciones que actualmente colapsan? Si sí, `<Accordion>` shadcn. Si no, NO forzar.
- Mover strings duplicados a constantes (regla CO-15: si pasa de 300 LOC con cambios mínimos, splitear; si no, dejar como 1 file con constantes arriba).

### Cleanup deps (T10)
- `pnpm rm lottie-react react-pdf vaul`
- `pnpm install` → commitea `pnpm-lock.yaml`.
- Smoke: `docker compose up --build` + verificar que la UI levanta sin errores en consola.

### Verify final (T11)
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
- Smoke manual de `/admin`, `/admin/users/:id`, `/admin/stories/:id`, `/admin/pairs`, `/admin/pairs/:id`, `/evaluadores`, `/documentacion`.
- Storybook: `pnpm storybook` → verificar DataTable + MetricCard stories.
- Si todo verde, marcar PR ready-for-review.

---

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| `<DataTable>` cambia visual del tab Users de Admin | Fallback: dejar tabla inline en `UsersTab.tsx`; anotar carry-over. Criterio #5 igual se cumple con Pairs + Evaluadores como consumers. |
| Split Admin.tsx introduce prop-drilling notable (filtros) | Si más de 3 niveles, usar context local en `Dashboard/index.tsx` (NO global). Decisión en T3 según LOC real. |
| Cleanup deps rompe algo no detectado | Grep doble check antes de `pnpm rm`; smoke obligatorio en T10. Si rompe → revert el commit puntual. |
| Admin Overview charts visualmente distintos tras mover chartConfigs | Confirmar visual contra `refactor/fe-architecture` con browser side-by-side antes de mergear el commit T3. |
| Evaluadores form pierde validación condicional al pasar a Zod | Replicar regla por regla la validación inline actual en el schema; tests de happy + edge cases. |

---

## Checklist pre-merge

```
[ ] T0 SDD commit + PR draft creado
[ ] T1-T11 commits Conventional, cada uno con typecheck/lint/test verdes
[ ] Criterios de éxito de spec.md (10) cumplidos o documentados como deferred
[ ] CO-11 sigue abierto (no se cerró en este PR — confirmado por usuario)
[ ] Visual smoke de 7 rutas pixel-equivalent
[ ] Sin `fetchJson` directo en `pages/admin/*` ni `pages/Evaluadores.tsx`
[ ] `lottie-react`, `react-pdf`, `vaul` eliminadas de `package.json` + lockfile
[ ] PR description con before/after screenshots de Admin Dashboard (Overview + Users)
[ ] OK explícito del usuario antes de `gh pr merge` (memoria `feedback_merge_authorization`)
```

---

## Preguntas que ya tienen respuesta

(De spec.md, resueltas para no bloquear el plan):

1. `<AdminShell>` con sidebar → **DROPEADO**. Admin actual no tiene sidebar; visual idéntico manda. Cierra parte de la promesa del master plan; queda como nota.
2. Tab Users → `<DataTable>` → **INTENTAR; fallback inline si rompe visual**.
3. `<BreadcrumbsAuto>` (CO-15) → **NO se toca en este PR**. Sin AdminShell no hay consumer; queda abierto para decisión futura junto con eventual rediseño admin.
4. Documentacion Accordion → **CONDICIONAL**: solo si secciones ya son colapsables; si no, refactor mínimo (constants).

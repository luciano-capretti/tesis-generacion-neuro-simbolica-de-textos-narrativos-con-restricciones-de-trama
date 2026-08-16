# Tasks: PR FE-8 — Admin + Evaluadores + Documentacion + cleanup final

> Fase: **TASKS**
> Rama: `refactor/fe-arch-pr8-admin-eval-docs`
> Spec: `./spec.md` · Plan: `./plan.md`

---

## T0 — SDD trio + PR draft  ⚡ va primero

**Hacer**:
1. `git add docs/specs/2026-05-19-fe-arch-pr8-admin-eval-docs/{spec.md,plan.md,tasks.md} docs/process/carry-over.md`
2. `git commit -m "docs(specs): SPECIFY+PLAN+TASKS del PR FE-8 (admin + evaluadores + docs)"`
3. `git push -u origin refactor/fe-arch-pr8-admin-eval-docs`
4. `gh pr create --draft --base refactor/fe-architecture --title "refactor(fe): PR FE-8 — admin + evaluadores + documentacion + cleanup final" --body ...`

**Criterio**: PR draft #59 creado, link en consola.

---

## T1 — `<DataTable>` primitive

**Crear**:
- `frontend/src/components/data/DataTable.tsx` — wrapper sobre tanstack-table + shadcn `ui/table`
- `frontend/src/components/data/DataTable.test.tsx` — render/empty/loading/sortable/paginated
- `frontend/src/components/data/DataTable.stories.tsx` — basic + sortable + paginated + loading + empty
- `frontend/src/components/data/index.ts` — barrel

**API**: ver spec §"DataTable API tentativa".

**Verificar**: `pnpm test DataTable`, `pnpm typecheck`, `pnpm storybook` muestra 5 stories.

**Commit**: `feat(fe): components/data/DataTable primitive + tests + stories`

---

## T2 — `<MetricCard>` primitive

**Crear**:
- `frontend/src/components/data/MetricCard.tsx`
- `frontend/src/components/data/MetricCard.test.tsx`
- `frontend/src/components/data/MetricCard.stories.tsx`
- Update `components/data/index.ts`

**Verificar**: typecheck + tests + storybook.

**Commit**: `feat(fe): components/data/MetricCard primitive + tests + stories`

---

## T3 — Split Admin.tsx → pages/admin/Dashboard

**Hacer**:
1. Auditar `pages/Admin.tsx` (1893 LOC): listar boundaries de los 5 tabs + state compartido.
2. Crear `pages/admin/Dashboard/{index.tsx, shared.ts, tabs/{Overview,TimeSeries,Breakdown,Activity,Users}Tab.tsx}`.
3. `index.tsx`: tab nav + state compartido (range filters); pasa props a cada tab.
4. `OverviewTab`: consume `<MetricCard>` (≥4 cards) + `useAdminOverview`.
5. `UsersTab`: intentar `<DataTable>`; si rompe visual, tabla inline.
6. Mover chartConfigs inline → `shared.ts`.
7. Borrar `pages/Admin.tsx`; update import en `App.tsx`.

**Verificar**: typecheck + lint + smoke visual `/admin` (cada tab idéntico al actual). LOC: index <400, cada tab <300.

**Commit**: `refactor(fe): split Admin.tsx → pages/admin/Dashboard con tabs/`

---

## T4 — Migrar AdminUserDetail

**Hacer**: mover `pages/AdminUserDetail.tsx` → `pages/admin/UserDetail.tsx`; cero `fetchJson` (usar hooks de `api/queries/admin.ts`); update `App.tsx`.

**Commit**: `refactor(fe): pages/admin/UserDetail con TanStack Query`

---

## T5 — Migrar AdminStoryDetail

Idem T4 para `AdminStoryDetail.tsx` → `pages/admin/StoryDetail.tsx`.

**Commit**: `refactor(fe): pages/admin/StoryDetail con TanStack Query`

---

## T6 — Migrar AdminPairs + consumir DataTable

**Hacer**:
1. `pages/AdminPairs.tsx` → `pages/admin/Pairs.tsx`.
2. Listado → `<DataTable>` (segundo consumer del primitive).
3. Si falta hook de pairs admin, sumar a `api/queries/admin.ts` primero.

**Commit**: `refactor(fe): pages/admin/Pairs con DataTable + TanStack Query`

---

## T7 — Migrar AdminPairDetail

`pages/AdminPairDetail.tsx` → `pages/admin/PairDetail.tsx`; TQ; sin nav cross todavía (CO-11 deferido).

**Commit**: `refactor(fe): pages/admin/PairDetail con TanStack Query`

---

## T8 — Refactor Evaluadores.tsx

**Hacer**:
1. Crear `schemas/evaluador-config.ts` (Zod).
2. Migrar form a RHF + zodResolver.
3. Tabla → `<DataTable>` (tercer consumer).
4. Si >400 LOC, splitear `pages/Evaluadores/{index.tsx, parts/*}`.
5. Cero `fetchJson` (usar/crear hooks en `api/queries/`).

**Verificar**: typecheck + tests + smoke `/evaluadores`.

**Commit**: `refactor(fe): Evaluadores con RHF+Zod + DataTable`

---

## T9 — Refactor Documentacion.tsx

**Hacer**:
1. Auditar: ¿secciones colapsables ya en la UI?
2. Si sí → `<Accordion>` shadcn. Si no → mover constantes/strings + cleanup.
3. Target <300 LOC.

**Commit**: `refactor(fe): Documentacion cleanup (constantes + accordion si aplica)`

---

## T10 — Cleanup deps

**Hacer**:
1. Grep final de `lottie-react`, `react-pdf`, `vaul` para confirmar 0 consumers.
2. `pnpm rm lottie-react react-pdf vaul` (en docker o local — mantener sync con lockfile).
3. Si `ui/drawer.tsx` solo se monta en story, borrarlo también.
4. `docker compose up --build` smoke.

**Commit**: `chore(fe): rm deps no usadas (lottie-react, react-pdf, vaul)`

---

## T11 — Verify final + mark PR ready

**Hacer**:
1. `pnpm typecheck && pnpm lint && pnpm test && pnpm build` → todo verde.
2. Smoke visual: `/admin`, `/admin/users/:id`, `/admin/stories/:id`, `/admin/pairs`, `/admin/pairs/:id`, `/evaluadores`, `/documentacion`.
3. Verificar 10 criterios de éxito de spec.md.
4. Actualizar PR description con before/after de Admin Dashboard.
5. `gh pr ready 59`.
6. Esperar OK explícito del usuario antes de `gh pr merge` (memoria `feedback_merge_authorization`).

**Sin commit propio** (es verify).

---

## Resumen de commits esperados

```
T0  docs(specs): SPECIFY+PLAN+TASKS del PR FE-8 (admin + evaluadores + docs)
T1  feat(fe): components/data/DataTable primitive + tests + stories
T2  feat(fe): components/data/MetricCard primitive + tests + stories
T3  refactor(fe): split Admin.tsx → pages/admin/Dashboard con tabs/
T4  refactor(fe): pages/admin/UserDetail con TanStack Query
T5  refactor(fe): pages/admin/StoryDetail con TanStack Query
T6  refactor(fe): pages/admin/Pairs con DataTable + TanStack Query
T7  refactor(fe): pages/admin/PairDetail con TanStack Query
T8  refactor(fe): Evaluadores con RHF+Zod + DataTable
T9  refactor(fe): Documentacion cleanup (constantes + accordion si aplica)
T10 chore(fe): rm deps no usadas (lottie-react, react-pdf, vaul)
```

11 commits totales (T11 no commitea).

# Tasks: Quick wins de primitivos del FE

Derivadas de [`plan.md`](./plan.md). Ordenadas por dependencia. Agrupadas en 3 commits de IMPLEMENT (tras el commit #1 del SDD + PR draft).

Comandos de verificación (desde `frontend/`): `npx tsc --noEmit`, `pnpm vitest run`, `pnpm build`. Smoke: `docker compose up --build`.

---

## Commit IMPLEMENT 1 — Spinner (A2)

- [ ] **T1 — Crear primitivo `Spinner`**
  - Acceptance: `components/primitives/Spinner.tsx` con cva sobre `inline-block animate-spin rounded-full border-line border-t-accent`; `size: sm (h-4 w-4 border-2) / md (h-8 w-8 border-2) / lg (h-12 w-12 border-[3px])`, default `md`. `md` replica EXACTO la clase actual. `cn` de `@/lib/cn`, `ref` como prop, spreads `...props`. Export `spinnerVariants` con `eslint-disable react-refresh/only-export-components`. Agregado al barrel.
  - Verify: `npx tsc --noEmit` limpio; `import { Spinner } from "@/components/primitives"` resuelve.
  - Files: `components/primitives/Spinner.tsx` (nuevo), `components/primitives/index.ts`.

- [ ] **T2 — Story + test de `Spinner`**
  - Acceptance: story con los 3 sizes; test mínimo (render + que aplica la clase del size pedido). Sin sobre-testear.
  - Verify: `pnpm vitest run` verde (incluye la story).
  - Files: `components/primitives/Spinner.stories.tsx`, `Spinner.test.tsx` (nuevos).

- [ ] **T3 — Migrar los usos del spinner**
  - Acceptance: las 4 copias byte-idénticas usan `<Spinner />` conservando sus `aria-*` (algunas tienen `aria-hidden`); verificada la 5ª (`admin/Dashboard`) y migrada si es el mismo loader (o anotada si difiere). Cero ocurrencias de `animate-spin rounded-full border-2 border-line border-t-accent` en consumidores.
  - Verify: grep de la string → 0 en consumidores; `npx tsc --noEmit`; smoke `/acceso` (loading) + guards + `/evaluacion`.
  - Files: `components/RequireAuth.tsx`, `components/RequireAdmin.tsx`, `pages/Acceso.tsx`, `pages/Evaluacion.tsx` (+ `pages/admin/Dashboard/index.tsx` si aplica).

---

## Commit IMPLEMENT 2 — Card elevation (A4)

- [ ] **T4 — `Card` a cva con `elevation`**
  - Acceptance: `cardVariants` con `elevation: flat | floating`; `flat` = `rounded-xl border bg-card shadow` (visual actual EXACTO) y default; `floating` = `rounded-lg border border-line bg-card shadow-[0_12px_40px_oklch(0.2_0.02_75_/_0.18)]`. `Card` toma `elevation` por `VariantProps`, sigue spreadeando `...props`/`ref`. Export `cardVariants` con el `eslint-disable`. Subcomponentes (Header/Content/…) sin cambios.
  - Verify: `npx tsc --noEmit`; smoke de un consumidor existente (EmptyState / dashboard) → sin cambio visual.
  - Files: `components/ui/card.tsx`.

- [ ] **T5 — Migrar los 3 paneles flotantes**
  - Acceptance: `MarkBubble.tsx:76` y `:213` y `UnsavedChangesModal.tsx:118` usan `<Card elevation="floating" className="<posición/pointer-events/max-w>">` con `role="dialog"`/`aria-*`/`onPointerDown`/`ref` como props. Visual idéntico. Cero `shadow-[0_12px_40px…]` hand-rolled en esos archivos.
  - Verify: `npx tsc --noEmit`; smoke: abrir una nota (bubble sidebar + wide) y disparar el UnsavedChangesModal → box idéntico.
  - Files: `components/story/MarkBubble.tsx`, `components/UnsavedChangesModal.tsx`.

---

## Commit IMPLEMENT 3 — Alert editorial (B2)

- [ ] **T6 — Editorializar `Alert`**
  - Acceptance: en `alertVariants.variant`: **drop** `destructive`; `default` con tokens editoriales (`border-line bg-surface text-ink`); **add** `danger` (`border-danger/30 bg-danger/10 text-danger [&>svg]:text-danger`) y `success` (análogo con `success`). Confirmar nombres/opacidad de tokens contra el theme. Base de layout intacta.
  - Verify: `npx tsc --noEmit`; smoke de `NoteBox` (usa `default` + overrides) → sin cambio visual; story actualizada/creada con default/danger/success.
  - Files: `components/ui/alert.tsx` (+ `alert.stories.tsx` si existe/aplica).

- [ ] **T7 — Migrar las 2 cajas `red-200` a `<Alert variant="danger">`**
  - Acceptance: `Requerimiento/index.tsx:664` y `Evaluadores/index.tsx:416` usan `<Alert variant="danger" className="mb-6"><AlertDescription>{generateError}</AlertDescription></Alert>` (sin `role="alert"` manual — lo pone Alert). **Cero `red-(50|200|900)` en `pages/`.**
  - Verify: grep `red-(50|100|200|900)` en `pages/` → 0; `npx tsc --noEmit`; smoke forzando `generateError` en ambas páginas → se ve el tono `danger` del DS.
  - Files: `pages/Requerimiento/index.tsx`, `pages/Evaluadores/index.tsx`.

---

## Cierre

- [ ] **T8 — Verificación integral + PR ready**
  - Acceptance: se cumplen los 6 criterios de éxito del spec; B2 muestra el cambio de tono esperado (no es regresión).
  - Verify: `npx tsc --noEmit` + `pnpm vitest run` + `pnpm build` verdes; smoke de los 3 casos; `gh pr ready`.
  - Files: ninguno (validación).

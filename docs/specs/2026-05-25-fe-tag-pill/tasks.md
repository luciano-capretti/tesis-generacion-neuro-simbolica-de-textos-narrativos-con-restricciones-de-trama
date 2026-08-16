# Tasks: Consolidar chips en `Tag` + retirar `Badge`

De [`plan.md`](./plan.md). Verificación (desde `frontend/`): `npx tsc --noEmit`, `pnpm vitest run`, `pnpm build`, `npx prettier --write <tocados>`. Smoke: `docker compose up --build`.

---

## Commit IMPLEMENT 1 — expandir Tag

- [ ] **T1 — `Tag` con `shape` + `tone="solid"`**
  - Acceptance: `rounded-md` movido de la base a `shape.default`; `shape: { default, pill }`; `tone` suma `solid: "bg-ink text-[var(--paper)]"`. Default `tone:neutral`/`shape:default` = visual actual exacto. `Tag({ tone, shape, className, ref, ...props })`; export `tagVariants` con el eslint-disable.
  - Verify: `npx tsc --noEmit`; default de `Tag` sin cambio visual.
  - Files: `components/primitives/Tag.tsx`.

- [ ] **T2 — story + test**
  - Acceptance: story con fila `pill` + `solid`; test suma asserts `shape="pill"`→`rounded-full` y `tone="solid"`→`bg-ink`, conservando los existentes.
  - Verify: `pnpm vitest run Tag` verde.
  - Files: `components/primitives/Tag.stories.tsx`, `Tag.test.tsx`.

---

## Commit IMPLEMENT 2 — migrar Badge → Tag + borrar Badge

- [ ] **T3 — migrar los 6 usos de `Badge` a `<Tag>`**
  - Acceptance: recetas de `plan.md`. `StoryDetail.tsx:235,244,291` → `<Tag tone="neutral" className="…mono…">`; `UserDetail.tsx:80` y `UsersTab.tsx:304` → `<Tag tone="solid">`; `ActivityTab.tsx:260` → `<Tag className="border border-line bg-transparent …">`. Visual idéntico (match por className donde la base difiera). Importar `Tag` de `@/components/primitives`.
  - Verify: `npx tsc --noEmit`; smoke admin (chips creator/judge/winner, rol admin sólido, método).
  - Files: `admin/StoryDetail.tsx`, `admin/UserDetail.tsx`, `admin/Dashboard/parts/UsersTab.tsx`, `admin/Dashboard/parts/ActivityTab.tsx`.

- [ ] **T4 — borrar `Badge`**
  - Acceptance: eliminar los `import { Badge } from "@/components/ui/badge"` (ya migrados) y **borrar `components/ui/badge.tsx`**. Cero `<Badge` y cero `@/components/ui/badge` en el repo.
  - Verify: grep ambos → 0; `npx tsc --noEmit`.
  - Files: `components/ui/badge.tsx` (borrado) + los 4 imports de T3.

---

## Commit IMPLEMENT 3 — migrar chips pill

- [ ] **T5 — chips pill mono + AOIs a `<Tag shape="pill">`**
  - Acceptance: `MyGenerationListItem.tsx:109` (mode, con el dot como child) y `:115` (model) → `<Tag shape="pill" className="…mono…">`; `AoisSection.tsx:39` (set `.map`) → `<Tag shape="pill" className="…sans/hover…">` con los children actuales. Visual idéntico. Importar `Tag` de `@/components/primitives`.
  - Verify: `npx tsc --noEmit`; smoke `/mis-generaciones` (mode/model) + `/documentacion` (AOIs).
  - Files: `components/misGeneraciones/MyGenerationListItem.tsx`, `pages/Documentacion/parts/AoisSection.tsx`.

---

## Cierre

- [ ] **T6 — verificación integral + PR ready**
  - Acceptance: criterios de éxito del spec cumplidos; cero `<Badge`/`@/components/ui/badge`.
  - Verify: `npx tsc --noEmit` + `pnpm vitest run` + `pnpm build` + `npx prettier --write` (tocados) + `prettier --check`; smoke de las pantallas; `gh pr ready`.
  - Files: ninguno (validación).

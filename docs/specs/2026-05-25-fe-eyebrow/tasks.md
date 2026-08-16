# Tasks: Primitivo `<Eyebrow>`

Derivadas de [`plan.md`](./plan.md). Verificación (desde `frontend/`): `npx tsc --noEmit`, `pnpm vitest run`, `pnpm build`. Smoke: `docker compose up --build`.

---

## Commit IMPLEMENT 1 — primitivo

- [ ] **T1 — Crear `Eyebrow`**
  - Acceptance: `components/primitives/Eyebrow.tsx` con cva `eyebrowVariants("font-mono uppercase", { size: {sm:"text-[10px]", md:"text-[10.5px]"}, tracking: {tight:"tracking-[0.18em]", wide:"tracking-[0.22em]"} })`, default `md`/`wide`. Renderiza `<p>`; prop `rule?: boolean|string` (`true` → `h-px w-8 bg-accent`); cuando hay `rule` aplica `inline-flex items-center gap-3` y antepone `<span aria-hidden className="block flex-shrink-0 {rule}">`. `cn` de `@/lib/cn`, `ref` como prop, export `eyebrowVariants` con el `eslint-disable`. Agregado al barrel.
  - Verify: `npx tsc --noEmit`; `import { Eyebrow } from "@/components/primitives"` resuelve.
  - Files: `components/primitives/Eyebrow.tsx` (nuevo), `components/primitives/index.ts`.

- [ ] **T2 — Story + test de `Eyebrow`**
  - Acceptance: story (con/sin `rule`, `sm`/`md`, `tight`/`wide`); test (con `rule` existe el `<span aria-hidden>`; sin `rule` no existe; aplica clase de `size`/`tracking`; override de `className`).
  - Verify: `pnpm vitest run` verde (incluye la story).
  - Files: `components/primitives/Eyebrow.stories.tsx`, `Eyebrow.test.tsx` (nuevos).

---

## Commit IMPLEMENT 2 — kickers de tokens estándar (7)

- [ ] **T3 — Migrar los 7 kickers estándar a `<Eyebrow>`**
  - Acceptance: cada sitio usa `<Eyebrow>` preservando color/display/margin por className (recetas en `plan.md`):
    `Home.tsx:86`, `home/HomeStats.tsx:32`, `Documentacion/index.tsx:96`, `Documentacion/parts/SectionHead.tsx:28`, `Documentacion/parts/RubricSection.tsx:37`, `Documentacion/parts/GlossarySection.tsx:28`, `Documentacion/parts/ModesSection.tsx:46`. Visual idéntico.
  - Verify: `npx tsc --noEmit`; smoke Home + `/` + `/documentacion` (hero + section heads + cards) idénticos.
  - Files: los 7 archivos de arriba (≤7; `SectionHead` cubre varias secciones de una).

---

## Commit IMPLEMENT 3 — kickers page-specific (2)

- [ ] **T4 — Migrar los 2 kickers page-specific a `<Eyebrow>`**
  - Acceptance: `EvaluatorApp.tsx:261` → `<Eyebrow rule="h-px w-6 bg-[oklch(1_0_0_/_0.6)]" className="text-[oklch(0.98_0.015_85/0.82)]">`; `Acceso.tsx:53` → `<Eyebrow rule="h-px w-6 bg-white/60" className="relative z-[1] mb-4 text-acceso-paper/80">`. Visual idéntico. Cero `<span aria-hidden className="…h-px…">` hairline hand-rolled en los 9 consumidores.
  - Verify: `npx tsc --noEmit`; grep hairline → 0 en consumidores; smoke evaluador landing + `/acceso`.
  - Files: `pages/EvaluatorApp.tsx`, `pages/Acceso.tsx`.

---

## Cierre

- [ ] **T5 — Verificación integral + PR ready**
  - Acceptance: criterios de éxito del spec cumplidos; los 2 `<span>` de RubricaForm quedan afuera (anotar en notas si hace falta).
  - Verify: `npx tsc --noEmit` + `pnpm vitest run` + `pnpm build` verdes; smoke de las pantallas; `gh pr ready`.
  - Files: ninguno (validación).

# Plan: Consolidar chips en `Tag` + retirar `Badge`

Plan técnico de [`spec.md`](./spec.md). 3 commits con checkpoint de `tsc` entre cada uno. Borrar `Badge` **solo** tras migrar sus 6 usos.

## Paso 1 — Expandir `Tag` (commit IMPLEMENT 1)

1. `components/primitives/Tag.tsx`: mover `rounded-md` de la base a `shape.default`; agregar `shape: { default: "rounded-md", pill: "rounded-full" }` y `tone: { …, solid: "bg-ink text-[var(--paper)]" }`. `Tag({ tone, shape, className, ref, ...props })`. Default `tone:neutral`/`shape:default` (visual idéntico).
2. `Tag.stories.tsx`: fila con `shape="pill"` y `tone="solid"`.
3. `Tag.test.tsx`: asserts `shape="pill"` → `rounded-full`; `tone="solid"` → `bg-ink`; conservar los actuales.
4. **Checkpoint**: `npx tsc --noEmit` + `pnpm vitest run Tag`.

## Paso 2 — Migrar `Badge` → `Tag` + borrar Badge (commit IMPLEMENT 2)

Leer cada bloque exacto al migrar; preservar visual con className donde la base difiera (border/`font-semibold`/`px-2.5`).

| Sitio | Badge actual | `<Tag>` resultante |
|---|---|---|
| `admin/StoryDetail.tsx:235,244` | `variant="secondary"` + `gap-1.5 px-2.5 py-1 font-mono text-[11px]` + icono | `<Tag tone="neutral" className="gap-1.5 px-2.5 py-1 font-mono text-[11px]">` (mismo contenido) |
| `admin/StoryDetail.tsx:291` | `variant="secondary"` + `px-1.5 py-0 font-mono text-[9.5px] tracking-wider uppercase` (winner) | `<Tag tone="neutral" className="px-1.5 py-0 font-mono text-[9.5px] tracking-wider uppercase">` |
| `admin/UserDetail.tsx:80` | `className="bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--ink)]"` | `<Tag tone="solid">` (+ `px-2.5` si hace falta para igualar) |
| `admin/Dashboard/parts/UsersTab.tsx:304` | idem rol admin | `<Tag tone="solid">` |
| `admin/Dashboard/parts/ActivityTab.tsx:260` | `variant="outline"` + `font-mono text-[10px] font-medium tracking-wider text-[var(--ink-2)]` | `<Tag className="border border-line bg-transparent font-mono text-[10px] tracking-wider text-[var(--ink-2)]">` (outline por className) |

Luego: actualizar/eliminar los `import { Badge } from "@/components/ui/badge"` (4 archivos) y **borrar `components/ui/badge.tsx`**.

**Checkpoint**: `npx tsc --noEmit`; grep cero `<Badge` y cero `@/components/ui/badge`.

## Paso 3 — Migrar chips pill (commit IMPLEMENT 3)

| Sitio | Resultante |
|---|---|
| `MyGenerationListItem.tsx:109` (mode, dot + mono uppercase) | `<Tag shape="pill" className="gap-1.5 border border-line bg-bg-sunk px-2.5 font-mono text-[10.5px] tracking-wide text-ink-soft uppercase">` con el dot `<span>` como child |
| `MyGenerationListItem.tsx:115` (model, mono) | `<Tag shape="pill" className="border border-line-soft bg-transparent px-2.5 font-mono text-[10.5px] tracking-wide text-ink-mute">` |
| `Documentacion/parts/AoisSection.tsx:39` (set `.map`, sans, hover) | `<Tag shape="pill" className="gap-1.5 text-ink-2 border border-line bg-bg-sunk px-3 py-1 text-[12.5px] transition-colors duration-150 hover:border-ink-mute hover:text-ink">` con los children actuales |

**Checkpoint**: `npx tsc --noEmit`.

## Verificación final (T-cierre)

```bash
cd frontend && npx tsc --noEmit && pnpm vitest run && pnpm build
cd frontend && npx prettier --write <archivos tocados>   # nit del PR #82
docker compose up --build   # smoke visual
```

Smoke: admin (StoryDetail chips creator/judge/winner; UserDetail + lista usuarios rol admin sólido; ActivityTab método); `/mis-generaciones` (chips mode/model); `/documentacion` AOIs. **Idéntico**.

Grep final: cero `<Badge`, cero `@/components/ui/badge`.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Base `Badge` ≠ `Tag` (border/peso/padding) → shift visual | Cada migración matchea por className; smoke por pantalla. |
| `bg-secondary` (Badge) ≠ `bg-muted` (Tag neutral) | Verificar en smoke; si difiere, override `bg` por className en los 3 de StoryDetail. |
| Borrar Badge rompe un import perdido | Grep `@/components/ui/badge` = 0 antes de borrar; `tsc` lo caza. |
| `tone="solid"` usa `bg-ink` / `text-[var(--paper)]` | Confirmar tokens (igual que el original `bg-[var(--ink)] text-[var(--paper)]`). |

## Commits IMPLEMENT (tras SDD commit + PR draft)

1. `feat(fe): Tag con shape (pill) + tone solid`
2. `refactor(fe): migrar Badge a Tag + borrar el primitivo Badge`
3. `refactor(fe): migrar chips pill a Tag (MisGen, AOIs)`

`gh pr ready` al cerrar.

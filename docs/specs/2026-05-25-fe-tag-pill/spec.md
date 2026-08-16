# Spec: Consolidar chips en `Tag` (variante pill + retirar `Badge`)

> Rama hija de la umbrella `docs/fe-component-audit` (#80). Cierra **A3** (variante pill para el chip) y **S1** (solapamiento `Badge` vs `Tag`) del audit. Ver [`docs/audits/2026-05-25-fe-component-audit.md`](../../audits/2026-05-25-fe-component-audit.md).

## Objetivo

Dejar **un solo primitivo de chip**: `components/primitives/Tag.tsx` (editorial, tokens del proyecto), y **borrar `components/ui/badge.tsx`** (shadcn). Se le agrega a `Tag` lo que necesita para absorber los usos reales, y se migran todos los consumidores.

**Corrección del audit**: el audit estimó "13 pills". El relevo real:
- `Tag` tiene **0 consumers runtime** (solo story+test) — nunca se adoptó.
- `Badge` tiene **6 consumers** (admin: StoryDetail ×3, UserDetail, UsersTab, ActivityTab).
- Las "13 pills" eran casi todas **botones/triggers/avatares** (rounded-full pero interactivos → CO-25, no chips). Chips de estado reales: **2 mono** en `MyGenerationListItem` + el set de **chips de AOIs** en Documentacion.

Decisión del usuario (2026-05-25): **consolidar en `Tag`, retirar `Badge`**.

## Supuestos

1. `Tag` es el canónico (editorial). `Badge` se borra una vez migrados sus 6 usos.
2. `Tag` no se exporta desde el barrel `@/components` (se consume desde `@/components/primitives`); `Badge` se importa directo de `@/components/ui/badge` en los 6 sitios → hay que actualizar/eliminar esos imports.
3. **Las bases difieren** (riesgo de visual): `Badge` = `rounded-md border px-2.5 py-0.5 text-xs font-semibold`; `Tag` = `rounded-md gap-1 px-2 py-0.5 text-xs font-medium` (sin border). Para **preservar visual** ([[feedback-refactor-preserve-visual]]) cada migración ajusta por className lo que difiera (padding/peso/border), igual que esos usos ya overrideaban a `Badge`.
4. No hay `badge.stories.tsx`/`badge.test.tsx` (verificado en el glob de `ui/`). Borrar `badge.tsx` no deja tests colgados.

## Stack

React 19 + cva + `cn` (`@/lib/cn`). Patrón primitivo: el propio `Tag.tsx` / `Spinner` / `Eyebrow`.

## Diseño de `Tag` (expandido)

```tsx
const tagVariants = cva("inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium", {
  variants: {
    tone: {
      info: "bg-accent-fog text-accent-ink",
      success: "bg-success/10 text-success",
      warning: "bg-mark text-ink",
      danger: "bg-danger/10 text-danger",
      neutral: "bg-muted text-muted-foreground",
      solid: "bg-ink text-[var(--paper)]",   // NUEVO: rol admin (2 usos)
    },
    shape: {
      default: "rounded-md",   // = visual actual (sale de la base a la variante)
      pill: "rounded-full",    // NUEVO
    },
  },
  defaultVariants: { tone: "neutral", shape: "default" },
});
```

- `rounded-md` se mueve de la base a `shape.default` → el visual default de `Tag` queda idéntico.
- `tone="solid"` cubre el badge de rol admin (`bg-ink text-paper`, 2 usos idénticos).
- El resto de looks custom (mono, tamaños, iconos, `outline`) va por `className` en cada uso — como ya hacían con `Badge`.

## Estructura / migraciones

```
frontend/src/
  components/primitives/Tag.tsx          → + shape (default/pill) + tone solid
  components/primitives/Tag.stories.tsx  → + ejemplos pill / solid
  components/primitives/Tag.test.tsx     → + asserts de shape/solid
  components/ui/badge.tsx                → BORRAR
  # migraciones de Badge (6):
  pages/admin/StoryDetail.tsx (×3)       → <Tag> (secondary→neutral; winner pill)
  pages/admin/UserDetail.tsx (rol)       → <Tag tone="solid">
  pages/admin/Dashboard/parts/UsersTab.tsx (rol)     → <Tag tone="solid">
  pages/admin/Dashboard/parts/ActivityTab.tsx (método) → <Tag className="border…"> (outline por className)
  # migraciones de chips mono pill (2):
  components/misGeneraciones/MyGenerationListItem.tsx:109,115 → <Tag shape="pill" className="…mono…">
  # AOI chips (ver Q1):
  pages/Documentacion/parts/AoisSection.tsx (set .map) → <Tag shape="pill" className="…">
```

## Testing

- `Tag.test.tsx`: agregar asserts de `shape="pill"` (rounded-full) y `tone="solid"` (bg-ink); mantener los existentes.
- `Tag.stories.tsx`: agregar fila pill + solid.
- Regresión: `npx tsc --noEmit` + `pnpm vitest run` + `pnpm build`.
- **Visual (clave)**: smoke de admin (StoryDetail, UserDetail, lista de usuarios, activity) + `/mis-generaciones` (chips mode/model) + Documentacion (AOIs). Debe quedar **idéntico** (los chips admin overridean, así que el match se logra con className).
- Grep final: cero `from "@/components/ui/badge"` y cero `<Badge` en el repo.

## Límites

- **Siempre**: visual idéntico; borrar `Badge` solo después de migrar sus 6 usos; tokens del DS; `tsc`+`vitest`+`build` limpios; correr **prettier** sobre los archivos tocados ([[feedback-refactor-preserve-visual]], review del PR #82); conventional commits sin co-author; SDD commit primero + PR draft contra la umbrella ([[feedback-sdd-commit-strategy]]).
- **Preguntar primero**: incluir/excluir los chips de AOIs (Q1); agregar `tone` extra más allá de `solid` (Q2).
- **Nunca**: convertir a `<Tag>` los rounded-full que son **botones/triggers** (AppTop menu, ExportMenu, MonthPicker, SegmentedToggle, paginación, icon-toggles) — esos son CO-25 ([[feedback-no-native-button]]), no chips. No borrar `Tag`. No rediseñar.

## Criterios de éxito

1. `Tag` expone `shape` (default/pill) + `tone="solid"`; default visual intacto; story+test actualizados.
2. Los 6 usos de `Badge` migrados a `<Tag>` (visual idéntico) y **`components/ui/badge.tsx` borrado**; cero referencias a Badge.
3. Los 2 chips mono de `MyGenerationListItem` usan `<Tag shape="pill">`.
4. (Según Q1) los chips de AOIs migrados o explícitamente diferidos+documentados.
5. `tsc` + `vitest` + `build` + `prettier --check` verdes.
6. spec/plan/tasks commiteados; PR (draft→ready) contra la umbrella.

## Preguntas abiertas

Resueltas con el usuario (2026-05-25):

- **Q1 (resuelta).** Los chips de AOIs **se incluyen** (`shape="pill"` + className para sans/hover).
- **Q2 (resuelta).** Solo se agrega `tone="solid"`; el `outline` del método HTTP (1 uso) va por className.

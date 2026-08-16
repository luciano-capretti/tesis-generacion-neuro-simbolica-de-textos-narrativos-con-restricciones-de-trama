# PLAN — `refactor/fe-empty-states` (PR #5)

> Implementa el SPECIFY aprobado (`text-xs` confirmado). PR chica.

## Arquitectura

`EmptyState.Inline` se suma al compound existente (`primitives/EmptyState/`),
sin tocar `Root`/`RootPlain`/`Icon`/`Title`/`Description`/`Actions`.

```tsx
// primitives/EmptyState/EmptyState.tsx
export function EmptyStateInline({ className, ref, ...props }: HTMLAttributes<HTMLParagraphElement> & { ref?: Ref<HTMLParagraphElement> }) {
  return (
    <p
      ref={ref}
      role="status"
      className={cn("py-8 text-center font-mono text-xs text-ink-3", className)}
      {...props}
    />
  );
}
// index.ts: EmptyState.Inline = EmptyStateInline
```

- `role="status"` → anuncio a SR (lo que faltaba en los inline).
- Default `py-8`; los chart cards pasan `className="py-6"`.

## Pasos

### 1. Primitivo
- Agregar `EmptyStateInline` a `EmptyState.tsx`.
- Exportar `Inline` en `EmptyState/index.ts`.
- Test (`EmptyState.test.tsx`): `Inline` rinde `role="status"` + children. Story opcional.

### 2. i18n (Pairs)
- Agregar `admin.pairs.empty` a `locales/es.json` ("Todavía no hay pares.") y
  `locales/en.json` ("No pairs yet.").

### 3. Migrar los 7
| Archivo | Cómo |
|---|---|
| `admin/Pairs.tsx:112` | `emptyState={<EmptyState.Inline className="py-6">{t("admin.pairs.empty")}</EmptyState.Inline>}`. Verificar `useTranslation` (si no está, agregarlo). |
| `BreakdownSection.tsx:61,101` | `<EmptyState.Inline className="py-6">{t("admin.breakdown.empty")}</EmptyState.Inline>` |
| `StoriesTab.tsx:192` | `<p>` → `<EmptyState.Inline>` (py-8 default) |
| `EndpointsTab.tsx:44` | idem |
| `UsersTab.tsx:258` | está en `<TableCell colSpan>`: `<TableCell colSpan={N}><EmptyState.Inline>{…}</EmptyState.Inline></TableCell>` — quitar las clases de empty del cell (las trae el Inline); cuidar no duplicar padding. |
| `ActivityTab.tsx:239` | idem TableCell (`colSpan={6}`) |

- Import en cada archivo: `import { EmptyState } from "@/components/primitives"` (o `@/components` si ya re-exporta — verificar; el barrel `components/index.ts` exporta `EmptyState`).

### 4. Verificación
```bash
cd frontend && npx tsc --noEmit && npx vitest run && pnpm build
npx prettier --check <tocados>
```
+ smoke admin (tablas vacías/filtradas, charts sin datos, Pairs vacío).

## Archivos tocados
- `primitives/EmptyState/EmptyState.tsx`, `index.ts`, `EmptyState.test.tsx` (+ stories opc.)
- `locales/es.json`, `locales/en.json`
- `admin/Pairs.tsx`, `Dashboard/parts/{BreakdownSection,UsersTab,StoriesTab,ActivityTab,EndpointsTab}.tsx`

## Riesgos
- **TableCell doble-padding** (UsersTab/ActivityTab): el `<p>` con `role=status`
  dentro del cell — verificar que el cell no agregue su propio padding/clases que
  choquen. Bajo riesgo.
- `text-ink-3` debe ser token válido (lo usan UserDetail/StoryDetail) — confirmar
  en build.

## Commits (SDD)
- **Commit 1**: `spec+plan+tasks` → push -u + draft PR `--base docs/fe-component-audit`.
- **Commit 2**: primitivo + i18n + migraciones + tests.
- `gh pr ready`.

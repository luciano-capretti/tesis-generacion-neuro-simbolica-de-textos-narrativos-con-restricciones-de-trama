# SPECIFY — `refactor/fe-empty-states` (PR #5 del audit FE)

> Rama hija de la umbrella `docs/fe-component-audit`. Cierra **B3** del audit
> (`docs/audits/2026-05-25-fe-component-audit.md`): empty-states inline que no
> usan el primitivo `primitives/EmptyState`.

## Contexto

El audit listó **3** empty-states inline (Pairs, BreakdownSection ×2). Al
inventariar, el patrón aparece en **7 lugares** del admin, todos idénticos:
one-liner `font-mono text-[11px] text-[var(--ink-3)] text-center py-6/8`.

El compound `primitives/EmptyState` **ya se usa** para los empties **full-page
ricos** (MisGeneraciones: eyebrow + título serif + body + CTAs). Pero su
`EmptyState.Root`/`RootPlain` (ícono 56px, título serif, `py-12`) **no encaja**
en los one-liners densos del admin — meterlos ahí quedaría pesado y fuera de la
estética mono/compacta del dashboard.

Lo que encaja es lo que el propio audit anotó: una **variante compacta**.

**Bonus a11y**: los `<p>` inline de hoy **no tienen `role="status"`**; el
primitivo sí. Migrar suma el anuncio a SR + dedup de 7 copias del mismo string.

## Objetivo

Agregar `EmptyState.Inline` (variante compacta, `role="status"`, look denso del
admin) y migrar los 7 empty-states inline a ella, eliminando las copias del
class-string y unificando el patrón.

## Decisión del usuario

> Scope: **variante compacta + los 7**. Completar el barrido (el audit se quedó
> corto en 3). Incluye fixear el string hardcodeado de Pairs.

## Diseño de `EmptyState.Inline`

```tsx
// en primitives/EmptyState/EmptyState.tsx, exportado como EmptyState.Inline
export function EmptyStateInline({ className, ...props }: ...) {
  return (
    <p
      role="status"
      className={cn("py-8 text-center font-mono text-xs text-ink-3", className)}
      {...props}
    />
  );
}
```

- `role="status"` (lo que falta hoy en los inline).
- `font-mono text-xs text-ink-3 text-center`: el look denso del admin.
  **`text-[11px]` → `text-xs`** (12px) por la regla "clases de escala TW, no
  arbitrarios" (la más cercana; el +1px es aceptable). _A confirmar en review si
  preferís conservar exactamente `text-[11px]`._
- `py-8` por default (tablas); los chart cards (BreakdownSection) pasan `py-6`
  por `className`.

## Inventario (7 a migrar)

| # | Archivo | Hoy | Notas |
|---|---|---|---|
| 1 | `admin/Pairs.tsx:112` | `<div className="px-3 py-6 text-center text-ink-mute">Todavía no hay pares.</div>` (string **hardcodeado**, no mono) | i18n nuevo `admin.pairs.empty`; adopta look estándar |
| 2-3 | `Dashboard/parts/BreakdownSection.tsx:61,101` | `<p className="py-6 text-center font-mono text-[11px] text-[var(--ink-3)]">` | chart cards → `py-6` |
| 4 | `Dashboard/parts/UsersTab.tsx:258` | `<TableCell ... className="py-8 text-center font-mono text-[11px] text-[var(--ink-3)]">` | empty dentro de TableCell |
| 5 | `Dashboard/parts/StoriesTab.tsx:192` | `<p className="py-8 ...">` | |
| 6 | `Dashboard/parts/ActivityTab.tsx:239` | `<TableCell colSpan={6} className="py-8 ...">` | empty dentro de TableCell |
| 7 | `Dashboard/parts/EndpointsTab.tsx:44` | `<p className="py-8 ...">` | |

> Los empties **full-page** (MisGeneraciones library/filtered, RubricaForm desk)
> ya usan el compound `EmptyState` — **no se tocan**.

## Fuera de alcance

- Los empties full-page existentes (ya migrados).
- Migración de `<button>` nativos (CO-25).
- Refactors no relacionados con empty-states.

## Criterios de aceptación

1. `EmptyState.Inline` existe en el compound (`EmptyState.Inline`), con `role="status"`.
2. Los 7 inline usan `EmptyState.Inline`; no queda el class-string duplicado.
3. `Pairs` usa i18n (`admin.pairs.empty` en es/en), sin string hardcodeado.
4. Las celdas de tabla (UsersTab/ActivityTab) quedan bien (sin doble padding).
5. Tests del primitivo verdes (+ test de `Inline` si aporta).
6. `tsc` + `vitest` + `pnpm build` OK; `prettier` limpio en tocados.
7. Visual: los empties se ven igual (o +1px por `text-xs`), con `role="status"`.

## Verificación

```bash
cd frontend && npx tsc --noEmit && npx vitest run && pnpm build
```
+ smoke: vaciar/filtrar tablas del admin (Users/Stories/Activity/Endpoints),
Pairs vacío, charts sin datos (Breakdown).

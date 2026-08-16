# Plan: Quick wins de primitivos del FE

Plan técnico de [`spec.md`](./spec.md). Tres cambios independientes; se hacen **secuenciales** con checkpoint de `tsc` entre cada uno para que cada paso sea un commit aislado y bisecteable.

## Distinción importante de naturaleza del cambio

- **A2 (Spinner) y A4 (Card elevation)** → **refactor visual-preserving**: el look queda idéntico, solo se DRY-ea ([[feedback-refactor-preserve-visual]]).
- **B2 (Alert)** → **fix con cambio de look intencional**: las cajas pasan de la paleta cruda `red-50/red-200/red-900` a los tokens `danger` del DS. NO es visual-idéntico (la corrección de la violación implica el cambio de color). Es esperado y aprobado.

> Corrige el criterio de éxito #4 del spec: "visual idéntico" aplica a A2/A4; B2 cambia el tono al `danger` tokenizado.

## Orden de implementación

### Paso 1 — `<Spinner>` (A2) · riesgo bajo

1. Crear `components/primitives/Spinner.tsx`: cva sobre `inline-block animate-spin rounded-full border-line border-t-accent`, `size: { sm: "h-4 w-4 border-2", md: "h-8 w-8 border-2", lg: "h-12 w-12 border-[3px]" }`, default `md`. Patrón `Tag.tsx` (`cn` de `@/lib/cn`, `ref` como prop, export del helper `spinnerVariants` con el `eslint-disable react-refresh/only-export-components`). Spreads `...props` para que cada call-site conserve sus `aria-*`.
2. `components/primitives/index.ts`: agregar `export * from "./Spinner"`.
3. Migrar las 4 copias byte-idénticas (mantener el `aria-label`/`aria-hidden` que tenga cada una):
   - `components/RequireAuth.tsx:18`, `components/RequireAdmin.tsx:20`, `pages/Acceso.tsx:460`, `pages/Evaluacion.tsx:373`.
4. Verificar la 5ª (`pages/admin/Dashboard/index.tsx`, hit de "spinner"): si es el mismo loader → migrar; si es otro tamaño → `size` correspondiente; si es otra cosa → fuera de scope (anotar).
5. `Spinner.stories.tsx` (sm/md/lg) + `Spinner.test.tsx` mínimo (render + clase de size).
6. **Checkpoint**: `npx tsc --noEmit`.

### Paso 2 — `Card` con `elevation` (A4) · riesgo bajo-medio

1. `components/ui/card.tsx`: pasar `Card` a cva sin cambiar el resto de subcomponentes.
   ```tsx
   const cardVariants = cva("text-card-foreground", {
     variants: { elevation: {
       flat: "rounded-xl border bg-card shadow",                                        // = visual actual EXACTO
       floating: "rounded-lg border border-line bg-card shadow-[0_12px_40px_oklch(0.2_0.02_75_/_0.18)]",
     }},
     defaultVariants: { elevation: "flat" },
   });
   ```
   `Card` usa `cn(cardVariants({ elevation }), className)`; `elevation` entra por `VariantProps`. Export `cardVariants` con el `eslint-disable` (igual que button/badge).
2. Migrar los 3 paneles flotantes — reemplazar el `<div className="…rounded-lg border border-line bg-[var(--card)] shadow-[…]">` por `<Card elevation="floating" className="<resto: posición/pointer-events/max-w>">`, pasando `ref`/`role="dialog"`/`aria-*`/`onPointerDown` como props (Card los spreadea):
   - `components/story/MarkBubble.tsx:76` y `:213` (leer `:213` exacto al migrar).
   - `components/UnsavedChangesModal.tsx:118` (leer exacto al migrar).
3. Paridad de token: el original usaba `bg-[var(--card)]`; la variante usa `bg-card` (mismo token). Verificar en el smoke que no cambió el fondo.
4. **Checkpoint**: `npx tsc --noEmit` + smoke rápido (abrir una nota → bubble; disparar el unsaved modal). Consumidores existentes de `Card` (EmptyState, MetricCard, DataTable) quedan en `flat` y además overridean por className → sin cambios.

### Paso 3 — editorializar `Alert` (B2) · cambio de look intencional

1. `components/ui/alert.tsx`: reescribir `alertVariants.variant`:
   - **drop** `destructive` (Q1).
   - `default` → tokens editoriales neutros (`border-line bg-surface text-ink`) en vez de los shadcn (`bg-background text-foreground`).
   - **add** `danger` (`border-danger/30 bg-danger/10 text-danger [&>svg]:text-danger`) y `success` (`border-success/30 bg-success/10 text-success [&>svg]:text-success`). Confirmar nombres de tokens contra el theme al implementar; ajustar opacidades para legibilidad.
   - Base de layout sin cambios (`relative w-full rounded-lg border px-4 py-3 text-sm` + manejo de `[&>svg]`).
2. Migrar las 2 cajas `red-200` a `Alert`:
   - `pages/Requerimiento/index.tsx:664` y `pages/Evaluadores/index.tsx:416`:
     ```tsx
     {generateError && (
       <Alert variant="danger" className="mb-6">
         <AlertDescription>{generateError}</AlertDescription>
       </Alert>
     )}
     ```
   - Importar `Alert, AlertDescription` de `@/components/ui/alert`. Borrar el `role="alert"` manual (lo pone `Alert`).
3. `NoteBox.tsx` queda intacto (usa `default` sin variante y overridea bg/borde/texto → robusto). Verificar en smoke que no cambió.
4. Si hay `alert.stories.tsx`/test previo, actualizarlo con los nuevos tonos; si no, agregar story con `default`/`danger`/`success`.
5. **Checkpoint**: `npx tsc --noEmit`. Confirmar **cero** `red-(50|200|900)` en `pages/`.

## Verificación final (antes de marcar el PR ready)

```bash
cd frontend && npx tsc --noEmit         # tipos limpios
cd frontend && pnpm vitest run          # unit + stories verdes
cd frontend && pnpm build               # bundle compila
docker compose up --build               # smoke visual de los 3 casos
```

Smoke manual:
- **Spinner**: `/acceso` (estado loading), guards de ruta, `/evaluacion` → mismo spinner que antes.
- **Card floating**: abrir una nota (MarkBubble) y disparar UnsavedChangesModal → mismo box que antes.
- **Alert danger**: forzar `generateError` en `/requerimiento` y `/evaluadores` → ahora se ve el `Alert` con tono `danger` del DS (cambió respecto al rojo crudo — esperado).

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| `Card`→cva rompe consumidores existentes | `defaultVariants.elevation = flat` con las clases actuales exactas; además los consumidores overridean por className. Smoke de EmptyState/dashboard. |
| MarkBubble es un componente posicionado complejo (CO-18) | El cambio es solo el skin del box; `ref`/`role`/`aria`/handlers pasan por props (firma de `Card` los spreadea). No se toca su API. |
| `Alert` rompe `NoteBox` | `NoteBox` usa `default` + overridea bg/borde/texto → robusto. Smoke explícito de NoteBox. |
| Tokens `danger`/`success` con nombre/opacidad equivocada | Confirmar contra el theme (DESIGN.md) al implementar; ajustar en el smoke. |

## Secuencia de commits (FASE IMPLEMENT)

Tras el commit #1 del SDD (spec+plan+tasks) + push + PR draft contra `docs/fe-component-audit`, IMPLEMENT son ~3 commits:
1. `feat(fe): primitivo Spinner + migrar 4 (5) usos`
2. `feat(fe): variante elevation en Card + migrar paneles flotantes`
3. `refactor(fe): editorializar Alert (tonos danger/success) + remover paleta cruda red-*`

Cada uno se pushea al PR draft. Al cerrar todo: `gh pr ready`.

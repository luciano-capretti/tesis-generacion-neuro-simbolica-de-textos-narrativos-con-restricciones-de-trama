# Spec: Quick wins de primitivos del FE (Spinner + elevación de Card + editorializar Alert)

> Rama hija de la umbrella `docs/fe-component-audit` (PR #80). Cierra 3 hallazgos chicos y de bajo riesgo del audit: **A2** (Spinner), **A4** (variante de elevación de Card) y **B2** (editorializar Alert + remover paleta TW cruda). Ver [`docs/audits/2026-05-25-fe-component-audit.md`](../../audits/2026-05-25-fe-component-audit.md).

## Objetivo

Cerrar tres huecos chicos de la capa de primitivos, cada uno con duplicación o violación concreta del DS:

1. **A2 — `<Spinner>`**: hoy la MISMA string `inline-block h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent` está copiada textual en 4 archivos. Crear un primitivo y migrar.
2. **A4 — `elevation` en `Card`**: 3 paneles flotantes hand-rollean `rounded-lg border border-line bg-[var(--card)] shadow-[0_12px_40px_…]`. Darle a `Card` una variante de elevación y migrarlos.
3. **B2 — editorializar `Alert`**: 2 cajas de error usan paleta TW cruda (`border-red-200 bg-red-50 text-red-900`), que **viola la regla del DS "sin hex/paleta hardcodeada, usar tokens"**. Agregar tonos editoriales a `Alert` (`danger`/`success`) y migrar las 2 cajas a `<Alert variant="danger">`.

**Usuario**: el equipo de FE. Beneficio: menos duplicación, un único lugar para el look de cada patrón, y se elimina una violación de tokens del DS.

**Criterio de aceptación informal**: cero copias de las strings de spinner/card-flotante en consumidores; cero `red-(50|200|900)` en `pages/`; visual idéntico al actual en los 3 casos (regla [[feedback-refactor-preserve-visual]]).

## Supuestos

1. **Spinner es nuevo**: no existe ningún componente Spinner hoy (verificado: los 2 hits de "spinner" son texto/markup inline, no un componente). Vive en `components/primitives/Spinner.tsx` (archivo único, como `Tag.tsx`) y se exporta desde el barrel `components/primitives/index.ts`.
2. **Las 4 copias del spinner son byte-idénticas** (`RequireAuth.tsx:18`, `RequireAdmin.tsx:20`, `Acceso.tsx:460`, `Evaluacion.tsx:373`) → `size="md"`. Hay un 5º `animate-spin` en `admin/Dashboard` que se verifica en PLAN; si difiere en tamaño, se mapea a otro `size` o se deja fuera de scope.
3. **`Card` pasa a cva** (hoy es plano). Default `elevation: "flat"` = visual EXACTO actual (`rounded-xl border bg-card text-card-foreground shadow`). Los consumidores existentes (EmptyState, MetricCard, DataTable…) no pasan `elevation` → quedan en `flat` sin cambios. Card sigue spreadeando `...props`/`ref`, así que los paneles `role="dialog"` de MarkBubble migran pasando `role`/`aria-*`/`onPointerDown`/`className` de posición como props.
4. **`Alert` se puede editorializar sin shim**: único consumer runtime es `NoteBox.tsx`, que usa `<Alert>` SIN variante y overridea bg/borde/texto por className → es robusto a cambios de variantes. Se agregan tonos editoriales (`danger`, `success`) junto al `default`; se puede dropear `destructive` (0 consumidores de esa variante).
5. **Las 2 cajas `red-200`** (`Requerimiento/index.tsx:664`, `Evaluadores/index.tsx:416`) son ambas error alerts (`{generateError && <div role="alert">…}`) → `<Alert variant="danger">`. El `role="alert"` ya lo pone `Alert` internamente.
6. **Scope acotado a estos 3 ítems.** No se tocan otros hallazgos del audit (eyebrow, pill, form skins, botones, etc.) — van en sus propias ramas hijas.

## Stack

- React 19 + Vite + TypeScript, Tailwind v4 (tokens OKLCH del DS), `class-variance-authority` (cva), `tailwind-merge` vía `cn`.
- Patrón de primitivo editorial: ver `components/primitives/Tag.tsx` (cva + `tone`, `cn` de `@/lib/cn`).
- Patrón de primitivo shadcn: ver `components/ui/{button,badge,alert}.tsx` (cva + `cn` de `@/lib/utils`).

## Comandos

```bash
# Type check (desde frontend/)
cd frontend && npx tsc --noEmit

# Tests unit + stories (vitest)
cd frontend && pnpm vitest run

# Build de prod (valida que compila el bundle)
cd frontend && pnpm build

# Smoke visual: levantar la app y mirar los 3 casos
docker compose up --build
#   - Spinner: /acceso (loading), guards RequireAuth/RequireAdmin, /evaluacion
#   - Card floating: MarkBubble (abrir una nota en /evaluacion o /mis-generaciones), UnsavedChangesModal
#   - Alert danger: /requerimiento y /evaluadores forzando un generateError
```

## Estructura del proyecto

```
frontend/src/
  components/
    primitives/
      Spinner.tsx          → NUEVO: primitivo cva con size sm/md/lg
      Spinner.stories.tsx  → NUEVO: story (opcional test Spinner.test.tsx)
      index.ts             → agregar `export * from "./Spinner"`
    ui/
      card.tsx             → plano → cva con variante `elevation: flat | floating`
      alert.tsx            → variantes shadcn → tonos editoriales (default/danger/success)
  components/RequireAuth.tsx, RequireAdmin.tsx        → usar <Spinner />
  pages/Acceso.tsx, Evaluacion.tsx                    → usar <Spinner />
  components/story/MarkBubble.tsx (×2)                → <Card elevation="floating">
  components/UnsavedChangesModal.tsx                  → <Card elevation="floating">
  pages/Requerimiento/index.tsx, Evaluadores/index.tsx → <Alert variant="danger">
docs/specs/2026-05-25-fe-quick-primitives/
  spec.md / plan.md / tasks.md
```

## Estilo de código

`Spinner` siguiendo el patrón de `Tag` (cva + `cn` de `@/lib/cn`, `ref` como prop):

```tsx
const spinnerVariants = cva("inline-block animate-spin rounded-full border-line border-t-accent", {
  variants: { size: { sm: "h-4 w-4 border-2", md: "h-8 w-8 border-2", lg: "h-12 w-12 border-[3px]" } },
  defaultVariants: { size: "md" },
});
// uso: <Spinner aria-label={t("common.loading")} /> (rol/label de a11y donde corresponda)
```

`Card` con cva preservando el default exacto:

```tsx
const cardVariants = cva("text-card-foreground", {
  variants: {
    elevation: {
      flat: "rounded-xl border bg-card shadow",                       // = visual actual
      floating: "rounded-lg border border-line bg-card shadow-[0_12px_40px_oklch(0.2_0.02_75_/_0.18)]",
    },
  },
  defaultVariants: { elevation: "flat" },
});
```

Convenciones: tokens del DS (nunca `red-*`/hex); variantes explícitas vía cva (no props booleanas); comentarios solo donde el porqué no es obvio ([[feedback-comments]]).

## Estrategia de testing

- **Spinner**: story en Storybook (sm/md/lg) + test mínimo (`render` + que aplica la clase de tamaño). No sobre-testear un div.
- **Card**: extender/crear story con `elevation="floating"`. Sin test nuevo (es CSS).
- **Alert**: extender story con los tonos editoriales. Si hay `alert` test previo, ajustarlo.
- **Regresión**: `pnpm vitest run` sigue verde; `npx tsc --noEmit` limpio; `pnpm build` ok.
- **Visual (clave)**: smoke manual de los 3 casos — el visual debe quedar idéntico al actual (no es rediseño, [[feedback-refactor-preserve-visual]]).

## Límites

- **Siempre:**
  - Visual idéntico al actual en los 3 casos (preservar look).
  - Tokens del DS; eliminar los `red-(50|200|900)` de las 2 cajas.
  - `npx tsc --noEmit` + `pnpm vitest run` + `pnpm build` limpios antes de commitear.
  - Conventional commit, sin `Co-Authored-By` ([[feedback-commits]]), author `lucho.capretti@gmail.com` ([[feedback-git-author]]).
  - SDD: spec+plan+tasks en UN commit final junto al código ([[feedback-sdd-commit-strategy]]).
- **Preguntar primero:**
  - Sumar tonos extra a `Alert` más allá de `danger`/`success` (`warning`/`info`) — pospuesto (ver Q2).
- **Nunca:**
  - Rediseñar (cambiar el look) ninguno de los 3.
  - Tocar otros hallazgos del audit en esta rama (separar responsabilidades [[feedback-separate-responsibilities]]).
  - Borrar componentes UI ya implementados sin OK ([[feedback-keep-implemented-ui]]).
  - Migrar `<button>` nativos acá (eso es CO-25, otra rama).

## Criterios de éxito

1. Existe `<Spinner>` (primitivo, exportado del barrel) y las 4 copias byte-idénticas usan `<Spinner />` (+ la 5ª si aplica). Cero ocurrencias de la string `animate-spin rounded-full border-2 border-line border-t-accent` en consumidores.
2. `Card` acepta `elevation="floating"`; los 3 paneles flotantes lo usan; `elevation` default = `flat` = visual actual; consumidores existentes de `Card` sin cambios visuales.
3. `Alert` expone tonos editoriales (`danger`/`success`); las 2 cajas de error usan `<Alert variant="danger">`; **cero `red-(50|200|900)` en `pages/`**.
4. Visual idéntico al actual en **A2 (Spinner)** y **A4 (Card)**; **B2 (Alert)** cambia al tono `danger` tokenizado del DS (fix esperado de la violación de paleta, no regresión).
5. `npx tsc --noEmit` + `pnpm vitest run` + `pnpm build` verdes; stories nuevas/actualizadas.
6. spec/plan/tasks commiteados y referenciados en el PR (que apunta a la umbrella).

## Preguntas abiertas

Todas resueltas con el usuario (2026-05-25):

- **Q1 (resuelta).** Se **dropea** la variante `destructive` de `Alert` (0 consumers; `NoteBox` no la usa).
- **Q2 (resuelta).** `Alert` solo con `danger` + `success` por ahora; `warning`/`info` quedan para después.
- **Q3 (resuelta).** A4 **se incluye** en este bundle (solo cambia el skin del box de `MarkBubble`, mecánico, no toca su API).

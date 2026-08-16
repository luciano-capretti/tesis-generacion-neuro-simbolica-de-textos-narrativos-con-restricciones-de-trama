# Spec: Botones del evaluador público al primitive `Button` (+ fix de cursor)

## Objetivo

Los botones del **evaluador público** no muestran `cursor: pointer` al pasar el mouse, así que no comunican que son clickeables. El usuario lo reportó como bug de UI y fijó un principio de proyecto:

> Nunca usar `<button>` nativo en el frontend; siempre usar el componente `Button` que ya tenemos (`components/ui/button.tsx`) y, si hace falta otro look, **agregar una variante** al `buttonVariants` (cva).

**Causa raíz:** Tailwind v4 (`tailwindcss@^4.1.14`) cambió el Preflight para que `<button>` use `cursor: default`. El primitive `Button` ya incluye `cursor-pointer` en su base cva, por eso **solo fallan los `<button>` nativos** estilados a mano. La solución no es parchear cada nativo con `cursor-pointer`, sino migrarlos al primitive (única fuente de verdad) y agregar las variantes editoriales que faltan.

**Por qué solo el evaluador público:** es la superficie pública del piloto (la que ven los evaluadores humanos), así que su afordance de clickeo es necesaria ya. El resto de la UI (flujo de generación, admin, misGeneraciones, etc.) se migra después en un PR separado de "toda la UI". Acotar el blast radius mantiene el PR chico y la regresión visual contenida.

**Resultado esperado:** todos los botones de acción del evaluador público usan el primitive `Button`; el onboarding (HTML) muestra cursor pointer; el visual es **idéntico** al actual (ver [[feedback-refactor-preserve-visual]]).

## Supuestos

1. El primitive canónico es `frontend/src/components/ui/button.tsx` (shadcn + `class-variance-authority@^0.7.1`); su base cva ya trae `cursor-pointer`. **Confirmar leyendo el archivo.**
2. **Alcance estricto = evaluador público.** Solo entran los componentes que renderiza la ruta del evaluador público y que NO son compartidos con otros flujos:
   - `frontend/src/pages/EvaluatorApp.tsx` — 10 `<button>` nativos de acción.
   - `frontend/src/components/HelpFab.tsx` — 1 `<button>` (FAB de ayuda), usado solo por el evaluador público.
   - `frontend/public/onboarding/bienvenida.html` y `bienvenida-mobile.html` — onboarding del evaluador (HTML en iframe).
3. **El onboarding es HTML estático en iframe, no React** → el primitive no aplica; el fix es agregar `cursor: pointer` en el CSS del propio HTML (la clase `.letterpress` y demás botones interactivos no lo tienen). **Confirmado por el usuario.**
4. El estilo editorial custom (CTA "letterpress" terracota, ghost con borde, flechas del pager, link "Leer/Ocultar") se preserva agregando **variantes cva nuevas** al primitive, no con `<button>` sueltos ni `className` ad-hoc. **Confirmado por el usuario.**
5. **Fuera de este PR (van al PR de "toda la UI"):** `Evaluacion.tsx`, `Requerimiento/*`, `CharacterBlock.tsx`, `FlowCard.tsx`, `GenerationProgress.tsx` (compartido con el flujo de generación), admin, misGeneraciones y cualquier otro `<button>` nativo del repo.
6. `DotsRating` (el rating de la rúbrica, vía `RubricaForm`/`ScoreCell`) es un **control de rating**, no un botón del DS, y además es compartido → **queda fuera**. No hay otros controles especializados dentro del público. (Esto resuelve la antigua Q1: dentro del público todo `<button>` migrable es un botón de acción genuino.)
7. No se toca lógica de negocio, handlers, ni i18n keys. Es refactor de presentación.

## Stack

- React 19 + TypeScript + Vite 7 (`frontend/`).
- Tailwind CSS v4.1.14 (`@import "tailwindcss"` en `src/index.css`; tokens en `@theme`, sin config clásico).
- `class-variance-authority@^0.7.1` para variantes del primitive.
- Primitive shadcn-style en `src/components/ui/button.tsx` (usa `@radix-ui/react-slot` para `asChild`).

## Comandos

```bash
# Type-check (desde frontend/)
cd frontend && npx tsc --noEmit

# Lint + format del frontend
cd frontend && pnpm lint
cd frontend && pnpm exec prettier --write <archivos>

# Dev / smoke visual
docker compose up    # levanta todo

# Tests de componente (Vitest), si se tocan componentes con test
cd frontend && pnpm test
```

## Estructura del proyecto

```
frontend/src/
  components/ui/button.tsx   → PRIMITIVE canónico (acá se agregan variantes cva)
  pages/EvaluatorApp.tsx     → evaluador público (10 <button> de acción a migrar)
  components/HelpFab.tsx      → FAB de ayuda del evaluador (1 <button> a migrar)
frontend/public/onboarding/
  bienvenida.html            → onboarding desktop (fix CSS cursor:pointer)
  bienvenida-mobile.html     → onboarding mobile (fix CSS cursor:pointer)
docs/specs/2026-05-25-use-button-primitive-cursor/
  spec.md / plan.md / tasks.md (+ notas.md opcional)
```

### Inventario de botones a migrar (evaluador público)

`EvaluatorApp.tsx` (10):
1. `PresetPager` ‹ anterior — flecha pager (dev).
2. `PresetPager` › siguiente — flecha pager (dev).
3. `Landing` CTA "Generar" — letterpress full-width con `›`.
4. `StoryCard` "Leer/Ocultar" (mobile) — link mono uppercase underline.
5. `SubmitBar` enviar — letterpress.
6. `ThankYou` "otra vez" — letterpress full-width con `›`.
7. `ThankYou` "terminar" — ghost editorial (borde).
8. `Farewell` "otra vez" — ghost editorial (borde).
9. Diálogo confirmar · cancelar — ghost/outline.
10. Diálogo confirmar · enviar — accent sólido.

`HelpFab.tsx` (1): FAB redondo accent con ícono.

### Variantes cva previstas (a afinar en PLAN, visual idéntico)

- `letterpress` — CTA terracota con anillos inset + sombra (botones 3, 5, 6 + enviar del diálogo, con matices de tamaño/ancho por `size`/`className`).
- `editorial-ghost` — borde `line`, fondo transparente, mono uppercase, hover `bg-bg-sunk` (botones 7, 8, cancelar del diálogo).
- `pager` — flechas ‹/› display accent (botones 1, 2).
- link/underline — para el "Leer/Ocultar" (reusar `variant="link"` o variante mínima).
- FAB — redondo accent (`size="icon"` + variante/clase para `rounded-full`).

## Estilo de código

Antes (botón nativo letterpress en `EvaluatorApp.tsx`):

```tsx
<button
  type="button"
  onClick={onStart}
  disabled={busy || !selectedId}
  className="group relative inline-flex w-full ... bg-accent ... uppercase transition-all hover:bg-[...] disabled:cursor-not-allowed disabled:opacity-50"
  style={{ boxShadow: "inset 0 0 0 1px ..." }}
>…</button>
```

Después (variante en `button.tsx` + uso):

```tsx
// buttonVariants.variants.variant
letterpress:
  "bg-accent text-[var(--paper)] font-mono uppercase tracking-[0.26em] " +
  "shadow-[inset_0_0_0_1px_oklch(1_0_0/0.34),inset_0_0_0_4px_var(--accent),inset_0_0_0_5px_oklch(1_0_0/0.55),0_10px_24px_oklch(0_0_0/0.18)] " +
  "hover:bg-[color-mix(in_oklch,var(--accent)_92%,black_8%)]",

// EvaluatorApp.tsx
<Button variant="letterpress" className="w-full" onClick={onStart} disabled={busy || !selectedId}>…</Button>
```

Convenciones:
- Variantes nuevas en `buttonVariants` con nombres semánticos.
- `disabled:*` y `cursor-pointer` salen de la base cva → no repetir por uso.
- Tokens runtime (`var(--paper)`, `color-mix`) como arbitrary values dentro de la variante.
- Comentarios solo donde el porqué no sea obvio (ver [[feedback-comments]]).

## Estrategia de testing

- **Type-check**: `npx tsc --noEmit` sin errores.
- **Lint/format**: `pnpm lint` limpio + prettier sobre los archivos tocados.
- **Tests de componente**: si `button.tsx` tiene test, correrlo; el visual no cambia, no se esperan nuevos tests salvo que una variante meta lógica.
- **Smoke visual manual (Playwright MCP)**: recorrer el evaluador público — landing + CTA, pager (en dev), generación, par de cuentos + rúbrica, submit, thank-you, farewell, diálogo de confirmación, HelpFab y onboarding (desktop y mobile). Verificar: (a) visual idéntico, (b) `cursor: pointer` en hover de todos los botones, (c) estados hover/disabled/focus intactos, (d) 0 errores de consola.

## Límites

- **Siempre:**
  - Preservar el visual EXACTO de cada botón (ver [[feedback-refactor-preserve-visual]]).
  - Centralizar estilos repetidos como variantes cva, no `className` duplicado.
  - Mantener `type`, `aria-*`, `disabled`, handlers e i18n keys tal cual.
  - Type-check + lint + format antes de commit (ver CLAUDE.md).
- **Preguntar primero:**
  - Tocar cualquier `<button>` fuera del evaluador público (incl. compartidos como `GenerationProgress`).
  - Agregar dependencias (no debería hacer falta).
- **Nunca:**
  - Rediseñar o "mejorar" el look de los botones.
  - Borrar el primitive o variantes existentes en uso.
  - Tocar DB / backend.
  - Agregar `Co-Authored-By` en commits (ver [[feedback-commits]]); author `lucho.capretti@gmail.com` (ver [[feedback-git-author]]).

## Criterios de éxito

1. En `EvaluatorApp.tsx` y `HelpFab.tsx` **ningún botón de acción** es `<button>` nativo: todos usan `Button` del primitive.
2. Los estilos editoriales del evaluador se expresan como **variantes cva** en `button.tsx` (sin `<button>` sueltos ni className ad-hoc duplicado).
3. Todos los botones del evaluador público muestran `cursor: pointer` en hover, incl. el onboarding (vía CSS del HTML).
4. El visual (colores, sombras, tipografía, spacing, estados hover/disabled/focus) es **indistinguible** del actual.
5. `npx tsc --noEmit` limpio; `pnpm lint` limpio; prettier aplicado.
6. Smoke visual (Playwright MCP) verde en todo el recorrido del evaluador público, 0 errores de consola.
7. Spec/plan/tasks commiteados junto al código y referenciados en el PR.
8. Se deja anotado en `docs/process/carry-over.md` que el resto de la UI (botones no-público) se migra en un PR posterior.

## Preguntas abiertas

- **Q2.** Las flechas del pager ‹/› y el link "Leer/Ocultar" del `StoryCard`, ¿se migran como variantes (`pager` / `link`) o se dejan como micro-controles? **Default: migrarlos** (entran en "todos los botones de acción del público").
- **Q3.** El `HelpFab` (FAB redondo) ¿lo modelamos como `size="icon"` + variante `fab`, o como variante propia? Detalle de implementación a resolver en PLAN; visual idéntico en cualquier caso.

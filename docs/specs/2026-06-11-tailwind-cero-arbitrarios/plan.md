# Plan técnico — Limpieza de Tailwind (cero arbitrary values)

## Fundación (PR1, esta rama) — sin tocar JSX

1. **Tokens en `@theme`** (`frontend/src/index.css`):
   - Mover `--shadow-sm/md/lg` de `:root` a `@theme` → generan `shadow-sm/md/lg`
     y siguen emitiéndose como `var(--shadow-*)`. `--shadow-inset`/`--shadow-focus-*`
     quedan en `:root` (solo se usan como CSS var). Seguro: no hay ningún
     `shadow-sm/md/lg` "pelado" hoy (0 consumidores).
   - Agregar `--tracking-caps` (0.14em) y `--tracking-eyebrow` (0.2em) →
     `tracking-caps` / `tracking-eyebrow` para labels uppercase (la escala
     default llega solo a `tracking-widest` = 0.1em).
   - `--radius-xs..xl` ya existen → `rounded-xs/sm/md/lg/xl`. `--text-xxs` ya
     existe para captions.

2. **Guardrail** (`frontend/scripts/lint-tailwind-arbitrary.mjs` + baseline):
   - Script Node propio (cero deps nuevas). Escanea `src/**/*.{ts,tsx}` buscando
     arbitrary values flaggeables; falla si hay alguno fuera del baseline.
   - Auto-permite (sin baseline): variantes (`data-[..]:`, `[&_..]`), y valores
     dinámicos (`calc/min/max/clamp/theme/url`, unidades `vh/vw/svh/dvh/fr/ch`).
   - Excluye `components/ui/*` (shadcn).
   - Baseline tipo *ratchet* (`tailwind-arbitrary-baseline.json`): tolera lo
     existente y se achica con `pnpm lint:tw:update` tras cada tanda.
   - Wire: `pnpm lint` → `eslint . && lint:tw`; `pnpm lint:tw`, `pnpm lint:tw:update`.

3. **`DESIGN.md`**: tabla de mapeo canónico + política de arbitrarios legítimos
   + guardrail. Corregir la sección radius/shadow (ya hay tokens custom).

## Mapeos canónicos (todas las tandas)

- **Color**: `[var(--ink-3)]`→`text-ink-mute`, `[var(--card)]`→`bg-card`,
  `[oklch(...)]` literal → token semántico en `@theme` + opacity modifier
  (`bg-danger/10`, `bg-black/15`).
- **Tipografía**: snap a `text-xs..6xl` (+`text-xxs`); `leading-*`/`tracking-*`
  al step más cercano; uppercase → `tracking-caps/eyebrow`. Heros con `clamp()`
  → legítimo o responsive prefixes (`text-3xl md:text-5xl`).
- **Radius**: `rounded-[3/6/10/14/20px]` → `rounded-xs/sm/md/lg/xl`.
- **Sombras**: `shadow-[0_..._oklch(...)]` → `shadow-sm/md/lg` (sombras únicas →
  token nombrado, no arbitrario).
- **Spacing/tamaño/posición**: snap a escala 4px; `min()/calc()/ch/vh` → legítimo.
- **`style={{}}` reducible** (~15-20): mover a clase. Gradients/grid dinámicos
  quedan, con comentario.

## Riesgos

- Micro-shifts tipográficos: aceptados; revisar heros/eyebrows a ojo.
- Diff grande: mitigado por tandas chicas + verificación visual por PR.
- Clasificación de arbitrarios legítimos: el guardrail los auto-permite por
  sintaxis; casos borde van al baseline con comentario.

## Verificación (por PR)

`pnpm build` (`tsc -b`) + `pnpm lint` (incluye guardrail) + `docker compose up
--build -d` y comparación visual de las pantallas tocadas (Playwright MCP para
las top). Color/radius/sombra: cero cambio. Tipografía/spacing: micro-shifts.

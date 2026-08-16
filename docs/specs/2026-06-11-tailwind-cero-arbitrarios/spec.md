# Spec — Limpieza integral de Tailwind: cero arbitrary values

## Objetivo

Eliminar los ~1.200 *arbitrary values* de Tailwind (`text-[13px]`,
`bg-[oklch(...)]`, `rounded-[6px]`, `shadow-[0_..._oklch(...)]`, `gap-[2px]`,
`top-[8px]`...) repartidos en 100+ archivos del frontend, migrándolos a los
tokens/escala canónica del design system, y dejar un guardrail que impida que el
problema vuelva a crecer.

## Motivación

El frontend ya tiene una base de tokens muy buena (Tailwind v4 CSS-first,
colores OKLCH semánticos, `--radius-xs..xl`, fuentes, dark mode) y `DESIGN.md`
prohíbe hex/`style={{}}`/strings hardcodeados. Pero el JSX **no consume esa base
de forma consistente**: reinventa con arbitrary values cosas que ya existen como
token (`rounded-[6px]` teniendo `rounded-sm`, `shadow-[oklch...]` teniendo
`--shadow-*`, `text-[var(--ink-3)]` teniendo `text-ink-mute`). Es exactamente lo
que desaconsejan las skills `tailwind-css-patterns` / `tailwind-design-system`.

## Alcance

**Incluye:** todo `frontend/src/**` (pages, components, primitives), config de
tokens en `index.css`, guardrail de lint, `DESIGN.md`.

**Excluye:**
- `frontend/src/components/ui/*` (shadcn, regenerado por el CLI — no se edita a
  mano; el guardrail lo ignora).
- Los dos bloques de CSS crudo ya documentados como excepción en `DESIGN.md`
  (`.pipeline*`, `.docs-cta*`).
- Arbitrary values **legítimos** (dinámicos/responsivos): `calc()`,
  `min/max/clamp()`, unidades `vh/vw/svh/dvh/fr/ch`, grid templates, selectores
  de variante (`data-[..]:`, `[&_svg]:`).

## Decisiones (tomadas con el usuario)

1. **Tipografía → escala estándar de Tailwind.** Mapear cada `text-[Npx]` al step
   más cercano (`text-xs/sm/base/lg/...`), aceptando micro-shifts (13px→14px). La
   escala gana sobre el pixel-match.
2. **Limpiar todo ahora** (el rediseño v2 ya está en su mayor parte terminado).
3. **Guardrail sí** (lint que flaggee arbitrarios nuevos, con allowlist).
4. **Entrega incremental por tandas** (varios PRs chicos).

## Criterios de éxito

- `pnpm lint` corre el guardrail y, al cierre del esfuerzo, el baseline de
  arbitrarios es **0** (excluyendo lo legítimo, que el guardrail auto-permite).
- Cero cambio visual en color/radius/sombras (se mapea al valor equivalente).
  En tipografía/spacing, solo micro-shifts esperados y revisados.
- `DESIGN.md` documenta la tabla de mapeo canónico, la política de arbitrarios
  legítimos y el guardrail.
- `pnpm build` (`tsc -b`) verde en cada PR.

## No-objetivos

- No rediseñar nada (visual idéntico salvo micro-shifts tipográficos aceptados).
- No tocar `components/ui/*` ni la lógica de los componentes.
- No introducir nuevas dependencias (el guardrail es un script Node propio).

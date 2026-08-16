# Notas de implementación — 05 Admin

## Fase A · Nav cuadrado

**Decisión (A3):** se cuadró el nav **por override de className** sobre el
primitive compartido `Tabs` (`ui/tabs.tsx`, pill `rounded-full`), **sin** extraer
un componente dedicado. `tailwind-merge` pisa limpio `rounded-full`→`rounded-sm`,
`bg`/`border`/`p`/`shadow` y las variantes `data-[state=active]:*`, así que dos
constantes (`NAV_LIST`, `NAV_TRIGGER` en `Dashboard/index.tsx`) alcanzaron y son
DRY entre la barra de secciones y el selector de rango. No hizo falta
`AdminSectionNav`.

- Barra de secciones: fila plana sobre `border-b border-line`, chips
  `rounded-sm` mono-uppercase, activo `bg-ink text-bg` sin sombra (se subió de
  `bg-bg-sunk` a `bg-ink` a pedido del humano: el activo casi no se distinguía).
  Los 6 iconos lucide y el "● en vivo" intactos.
- Selector de rango `30d/90d` y toggle de Experimento (modo/método/estrategia/
  modelo): mismo estilo (las constantes viven en `Dashboard/shared.ts`).

## Fase E · Limpieza de alias legacy (parcial)

Tras migrar admin a v2, grep repo-wide de cada alias de `index.css` (`:root`):
**la mayoría sigue con consumidores fuera de admin** (`--paper`×29, `--ink`×15,
`--accent`×23, etc.) e incluso dentro de `index.css` (clases raw). Solo 4 alias
quedaron con **0 consumidores** y se removieron: `--warning`, `--accent-cool-ink`,
`--accent-cool-soft`, `--accent-cool-fog`.

**Diferido (no es un CO formal — es tidiness invisible):** la remoción total de la
capa de alias legacy requiere migrar primero las pantallas no-admin que aún la
consumen. Hacerlo cuando esas pantallas se rediseñen; los alias mapean a los
mismos valores v2, así que no hay bug, solo doble vocabulario.

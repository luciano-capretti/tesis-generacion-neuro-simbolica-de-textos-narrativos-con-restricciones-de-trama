# Notas de IMPLEMENT — Fase 1 (Home + Navbar)

## Decisiones tomadas

- **"Remover Documentación":** solo el bloque CTA del pie de la Home. El tab del
  navbar y la ruta `/documentacion` se mantienen. "Ver ejemplo" se repuntó al
  specimen (`#home-specimen`) en vez de eliminarse.
- **Post-its del specimen → Tailwind (elección del usuario):** se migró TODO el
  specimen, incluidos los post-its (clip-path, rotaciones). Tras el review, los
  **colores** de las notas viven como tokens themeados `--note-*` en `index.css` (no
  ~16 oklch en className); el dark sale solo del token (sin variant custom).
- **Navbar (diferido de la fase 0):** restilado acá; afecta todas las pantallas.

## Hallazgos (bugs pre-existentes corregidos de paso)

- `PreviewCard.GaugeTicks` armaba la clase sin espacios (`gauge__tickon`) → la
  rúbrica del specimen se veía **vacía**. Lo arregla la migración a `<Meter>`.
- El mismo bug en el sello (`specimen${...}` → `specimenspecimen--stamp`) dejaba la
  card **sin borde/fondo** con `stampOnMount`. Corregido al migrar a Tailwind.
- `PreviewCard` es **Home-only** (corrige un error de mi primer review que lo creyó
  compartido; Acceso usa su propio `acceso-specimen`).
- `.app-top` aparecía en `@media print` (ocultaba el navbar al imprimir). Como se
  retiró la clase, el header ahora usa `print:hidden`.

## Carry-over (fundación / fuera de scope de este PR)

- **CO-36** — el variant `dark:` de Tailwind está mal configurado (atado a `.dark`,
  que la app no usa; togglea `data-theme`). Repuntarlo a `data-theme` app-wide.
- **CO-37** — `text-ink-2` es no-op (~28 archivos; falta `--color-ink-2`). Corregido
  en `UserMenu`/`ThemeToggle` (→ `text-ink-soft`); barrido del resto pendiente.

## Correcciones del review (#132)

- `text-md` **no existía** (ni utility ni token) → no-op; el excerpt quedaba al tamaño
  heredado. Corregido a `text-base`.
- `text-[48px]` → `text-5xl` (exacto) y `text-[28px]` → `text-3xl` (coherencia anti-arbitrary).
- Post-its: ~16 oklch en className → tokens `--note-*` themeados; se removió el variant
  `theme-dark` (ya no hace falta).

## Micro-shifts esperados

- El **navbar** cambió en todas las pantallas (restyle token-driven): brand Fraunces,
  tabs mono con activa `bg-ink`. Sin cambio estructural ni de comportamiento.
- Tamaños del specimen/pipeline ajustados a clases de escala (título → `text-3xl`,
  score → `text-5xl`); el `text-[3.8em]` del drop cap queda arbitrary justificado (em relativo).

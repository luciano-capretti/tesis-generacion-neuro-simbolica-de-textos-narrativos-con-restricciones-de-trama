# Notas de IMPLEMENT — Fase 0 (fundación)

Hallazgos y decisiones tomadas durante la implementación.

## Decisiones de scope

- **Navbar (D1) se difiere al PR de Home (01-home).** El restyle del navbar se ve
  mejor en contexto y la Home es quien más lo ejercita; la fundación deja los
  primitives base listos. (Resuelve la pregunta abierta #4 del plan.)
- **El handoff manda editar `tailwind.config.js`, pero no existe:** el build es
  Tailwind v4 CSS-first (`@theme` en `index.css`). Toda la reconciliación de tokens
  se hizo dentro de `@theme`/`:root`/`html[data-theme="dark"]`.

## Reuso encontrado (más de lo que el handoff asumía)

- `primitives/`: ya existían **EmptyState, Spinner, Tag, Field, FormRow, Eyebrow,
  SectionHeader, PageShell**. `Tag` ("reemplaza al Badge shadcn") cubre los badges.
- El único primitive core nuevo fue **Meter** (el BEM `.gauge` no tenía equivalente).
- Estados: se restiló `EmptyState` y se agregaron `LoadingState` (reusa `Spinner`) y
  `ErrorState` (reusa la shell de `EmptyState.Root`), en vez de un `StateCard` nuevo.

## Tokens

- Se mantuvieron los nombres `--color-*` y el bridge shadcn (derivado de `--color-*`,
  se actualiza solo). Solo `--chart-1` hardcodeaba el acento viejo → realineado.
- Token nuevo `--color-warning` (light+dark) + alias `:root --warning`.

## Micro-shifts esperados en pantallas actuales (no se arreglan acá)

Como se restilaron primitives compartidos (campos, alert, tokens), las pantallas
actuales se ven distintas hasta su PR de migración. Esperado por diseño:

- **Campos:** focus ahora es borde ink + ring accent (antes ring-1); placeholder
  ink-faint italic. Afecta todo formulario.
- **Tokens:** paleta cálida más suave (ink más claro), acento terracota recalibrado
  (hue 42), dark más claro. Cambia el tono de toda la app.
- **EmptyState:** título pasó de Source Serif a Fraunces (display), como el handoff.

## Follow-ups menores (no bloquean la fundación)

- `Spinner` lg usa `border-[3px]` (arbitrary). No lo toqué para no mezclar scope;
  candidato a `border-2`/`border-4` cuando se itere sobre Spinner.

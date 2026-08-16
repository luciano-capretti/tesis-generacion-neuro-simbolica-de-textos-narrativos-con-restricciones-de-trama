# Notas de implementación: Rediseño v2 · Modo Libro

> Hallazgos y desvíos registrados durante IMPLEMENT. Spec: [`./spec.md`](./spec.md) · Plan: [`./plan.md`](./plan.md) · Tasks: [`./tasks.md`](./tasks.md).

## Bugs encontrados (más allá del handoff)

1. **`BlankLeaf` sin `forwardRef` era dropeado silenciosamente por react-pageflip.** La lib registra cada página clonando el hijo con un `ref`; un function component que no lo reenvía nunca llega a la colección. Resultado: el DOM tenía una página menos que el árbol React, el total quedaba impar y la contratapa se apareaba con "fin" en vez de caer sola. Es el motivo por el que todas las páginas del libro usan `forwardRef`.
2. **La paridad del filler estaba invertida.** Con `showCover`, la lib arma spreads `[0],[1,2],[3,4]…`: la última página cae sola **solo si el total es par**. El código viejo empujaba el blank para dejar el conteo previo par → total impar → cierre roto (compensado en parte por el bug 1). Regla nueva: blank **antes** de "fin" cuando las hojas son pares → total siempre par, "fin" siempre en página derecha, contratapa siempre sola.
3. **`onFlip` avisa tarde.** La lib emite `flip` recién cuando el spread asienta (`showSpread`), no al arrancar el giro. El deslizamiento del posicionador se sincroniza actualizando `current` **optimísticamente** en `flipNext/flipPrev` (los botones son nuestros, `useMouseEvents` off), con guard de animación via `onChangeState` y reconciliación en `onFlip`.

## Decisiones de sizing

- **El bookwrap calza exacto con el libro de la lib** usando container units del stage (`container-type: size`; `width: min(94cqw, 86cqh × 1.44)`). En `stretch`, react-pageflip ajusta a ambos ejes del bloque y centra el libro; con el wrap a aspecto 1.44 (spread 1440×1000) el libro lo llena por completo, así `translateX(±25%)` centra la mitad visible con precisión y la sombra de mesa puede medirse en % del libro real.
- **Budget de paginado 500→430 / 340→290** (`splitIntoPages.ts`): el head de página consume ~1.3 líneas y el interlineado subió a 1.78. Medido empíricamente: con 500 el texto invadía ~33px la banda del folio en viewports chicos (peor caso final: −5px sobre el inicio *transparente* del fade — ilegibilidad cero).

## Desvíos deliberados del prototipo (con porqué)

- **El autor va bajo la regla ❦, no en el pie de la tapa.** El prototipo mete `Modo · un cuento de X · modelo` en una fila a 8.5px; con el piso a11y de 12px (`text-xxs`) tres segmentos no entran en tapas angostas y el nombre quedaba truncado. Mismo motivo para el pie de la contratapa en dos filas.
- **`line-clamp-4` en el título de tapa**: los títulos degenerados (slug del run) ocupan 6+ líneas y expulsaban regla y autor de la banda media.
- **Sellos Lector + Juez** (el prototipo muestra solo Lector) — decisión cerrada en SPECIFY: no se pierde el promedio del LaaJ.
- **Sin píldora "poslabel"** — chrome de demo del handoff (decisión de SPECIFY).
- **Folio con numeración global** (la tapa es la página 1), consistente con el pager — el folio viejo ("III · XIV") numeraba solo las hojas de texto y no coincidía con el contador.
- **Canto de hojas y ribbon quedan dentro del overflow de la página** (el prototipo los saca 6px afuera): las hojas de react-pageflip necesitan `overflow: hidden` para clipear texto; el resultado visual es flush contra el borde.

## Verificación final (fase E)

- Secuencia `flip-v2-00..03` regenerada en los mismos 4 momentos que las capturas del bug (`flip-seq-00..03`): tapa centrada, giro con hojas conectadas, spread asentado. Capturas locales en `assets/screenshots/book-view/` (no commiteadas).
- Recorrido completo tapa→contratapa→tapa: 0 errores de consola (los 404 de chunks viejos post-rebuild son artefacto del flujo dev, desaparecen con reload).
- Selección→panel de regenerar y marks (`<mark>`) renderizadas sobre el papel nuevo ✓. Fallback mobile a `?v=preview` ✓. Estantería→tapa con view transition ✓. Dark mode: papel claro sobre escritorio oscuro (regla "el papel es papel") ✓.
- `tsc -b` limpio · 109 tests storybook · paridad i18n es↔en 0 desajustes.

# Spec: Rediseño v2 · Modo Libro (`/mis-generaciones/:id?v=book`)

> Fase SPECIFY del SDD. Handoff de referencia: [`audit/design_handoff_tesis/prototipos/11-Libro.html`](../../../audit/design_handoff_tesis/prototipos/11-Libro.html) ("Modo Libro, arreglado"). Plan: [`./plan.md`](./plan.md) · Tasks: [`./tasks.md`](./tasks.md).

## Objetivo

Llevar el modo libro del detalle de generación al diseño v2 del handoff, resolviendo de paso los dos problemas funcionales conocidos. El libro está construido sobre `react-pageflip` en `frontend/src/components/story-book/*` y se monta desde `frontend/src/pages/MisGeneraciones/Detail.tsx` cuando `?v=book`.

Tres fixes (los nombra el propio prototipo) + un re-skin:

1. **Apertura — libro cerrado y centrado.** Hoy el flipbook reserva el ancho del spread completo, así que la tapa queda a un costado con media hoja vacía al lado ("media hoja gris"). En v2 el libro cerrado en la tapa se ve **centrado** en el escenario.
2. **Giro — hoja despegada (bug documentado).** Las capturas `assets/screenshots/book-view/flip-seq-00..03.png` muestran que al girar de tapa a spread la hoja aparece **separada del bloque del libro** (`flip-seq-01-giro-hojas-separadas.png`). El prototipo lo resuelve **deslizando el libro** (translateX −25% → 0) en sincronía con el flip de 650ms: el bloque nunca salta de posición.
3. **Cierre — solo la contratapa.** Al llegar al final, el libro queda **cerrado mostrando únicamente la contratapa** (colofón con la rúbrica), centrada. Hoy queda descentrada con media hoja vacía. Desde ahí, `‹` reabre el libro; `›` queda deshabilitado.

Re-skin v2 (fidelidad al prototipo):

- **Escenario "escritorio"**: gradiente cálido radial + linear (variantes light/dark), borde, radius, `min-height: 560px`.
- **Pager flotante**: píldora top-center *dentro* del escenario — "Página *N* · de T" (número en display italic) + botones redondos ‹ › . Reemplaza la barra ancha que hoy va arriba del stage.
- **Sombra de mesa** debajo del libro que sigue su posición (se desplaza y angosta cuando el libro está cerrado en tapa o contratapa).
- **Páginas**: head mono uppercase (fragmento del título / numeral), papel con gradiente, **canto de hojas apiladas** en los bordes externos, **canal del lomo** hacia el binding, **cinta marcadora** en la primera página derecha, folio inferior centrado en arábigo display italic (hoy romanos "III · XIV"), drop cap ajustado.
- **Tapa**: regla ornamental `❦`, serial `№ … · MMXXVI`, pie en 3 partes (Modo · *un cuento de {autor}* · modelo).
- **Contratapa**: filas de rúbrica con hairline inferior, sellos circulares finos estilo prototipo, pie `N pág · M palabras / № serial / modelo`.

## Supuestos

1. **El deslizamiento sincronizado (fix 1/3) también resuelve el fix 2**: la hoja "despegada" es el salto de layout tapa→spread durante el giro. Si tras implementar el posicionador el gap persiste, se abre tarea de diagnóstico sobre settings de `react-pageflip` (no se cambia de librería sin consultar).
2. La lógica de paginado (`splitIntoPages.ts`, `PAGE_CHARS=500/340`) queda intacta; sólo se recalibra el budget si el nuevo cromado (head + folio) reduce el alto útil de la página.
3. El detalle (`Detail.tsx`) no cambia de estructura: sólo el contenedor del stage (~línea 1542) y, si hace falta, el alto reservado.
4. Decisiones ya cerradas con el humano:
   - Contratapa con **ambos sellos** (Lector + Juez cuando hay LaaJ) — el prototipo muestra uno solo pero no se pierde funcionalidad.
   - La píldora "poslabel" (hint de estado del prototipo) **no** se incluye: es chrome de demo.

## Stack

React 19 + Vite + TypeScript · Tailwind v4 CSS-first (tokens OKLCH en `frontend/src/index.css`, tema por `data-theme="dark"`) · `react-pageflip` (ya en uso) · react-i18next (es+en) · primitives propias (`Button`, etc.).

## Comandos

```bash
cd frontend && pnpm exec tsc -b --force          # typecheck (igual que el build docker)
cd frontend && pnpm exec vitest run --project=storybook
docker compose up --build -d                      # build + serve (verificación en vivo)
```

## Estructura del proyecto

```
frontend/src/components/story-book/
  StoryBook.tsx        orquestador: páginas + flipbook + pager  ← posicionador nuevo
  BookToolbar.tsx      pager (pasa a píldora flotante)
  BookLeaf.tsx         página de papel                          ← head, folio, ribbon
  BookCover.tsx        tapa                                     ← regla ❦, pie 3 partes
  BookBackCover.tsx    contratapa                               ← rúbrica + sellos
  HardcoverFrame.tsx   marco compartido tapa/contratapa
  BookFinPage.tsx      beat "fin" (sin cambios de fondo)
  splitIntoPages.ts    paginador puro (no se toca la lógica)
frontend/src/index.css            bloque STORYBOOK (stage, pseudo-elementos)
frontend/src/pages/MisGeneraciones/Detail.tsx     contenedor del stage
frontend/src/locales/{es,en}.json                 claves nuevas con paridad
```

## Estilo de código

Convenciones del repo: primitives en vez de elementos nativos (`Button` con `type="button"`), todo texto user-facing via `t()` (es+en), clases de escala Tailwind (piso a11y `text-xxs` = 12px, nunca `text-[Npx]` menor), comentarios sólo para el porqué. Lo que Tailwind no expresa (pseudo-elementos `::before/::after`, `::first-letter`) vive en el bloque STORYBOOK de `index.css`, como hasta ahora.

## Estrategia de testing

- Typecheck `tsc -b` + suite `vitest --project=storybook` (109 tests actuales siguen verdes).
- Smoke manual con Playwright sobre `http://localhost:8000/mis-generaciones/:id?v=book` (login local): regenerar la secuencia `flip-seq-*` en los mismos 4 momentos y comparar contra las capturas del bug; verificar dark mode, límites del pager y **selección de texto para marcar/regenerar** en book mode.
- Sin tests de backend: el cambio es 100% frontend.

## Límites

- **Siempre**: preservar la funcionalidad existente del book mode — selección de texto → marcas/regenerar (overrides `pointer-events` de `index.css` y handler de `Detail.tsx`), render de marks sobre el texto, `viewTransitionName: "book-jump"` desde la estantería, lazy load del chunk, fallback mobile → preview, claves i18n con paridad es↔en.
- **Preguntar primero**: cambiar de librería de flip, tocar la lógica de `splitIntoPages` más allá de recalibrar budgets, cualquier funcionalidad que el prototipo parezca eliminar.
- **Nunca**: commitear `assets/screenshots/` (admin/ ni book-view/), `text-[Npx]` debajo de 12px, `<button>` nativos, textos hardcodeados sin i18n.

## Criterios de éxito

1. En la tapa: libro cerrado **centrado**, sin media hoja vacía; sombra de mesa angosta bajo el libro; `‹` disabled.
2. Al avanzar desde la tapa: el libro **se desliza** al spread mientras la tapa gira — sin hoja despegada (verificado con secuencia de capturas).
3. En el spread: páginas con head, folio arábigo centrado, canto de hojas, canal de lomo, ribbon en la primera página derecha; la selección de texto y las marcas siguen funcionando.
4. Al final: contratapa **sola y centrada** con rúbrica + sellos (Lector, y Juez si hay LaaJ); `›` disabled; `‹` reabre.
5. Pager flotante dentro del escenario con el conteo correcto en los tres estados.
6. Dark mode coherente (escenario, papel, tapa).
7. `tsc -b` limpio, suite storybook verde, build docker OK, paridad i18n 0 mismatches.

## Preguntas abiertas

— (las dos decisiones de diseño se resolvieron en la planificación: ambos sellos sí, poslabel no).

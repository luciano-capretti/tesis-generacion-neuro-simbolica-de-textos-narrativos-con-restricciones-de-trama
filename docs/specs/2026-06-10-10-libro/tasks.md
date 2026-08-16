# Tasks: Rediseño v2 · Modo Libro

> Fase TASKS del SDD. Spec: [`./spec.md`](./spec.md) · Plan: [`./plan.md`](./plan.md). Cada fase (A–E) cierra con checkpoint: `tsc -b` limpio → commit + push → `docker compose up --build -d` + health 200 → reporte al humano de qué mirar.

## Fase A — Posicionador de tres estados (fixes funcionales)

- [ ] **A1. Markup nuevo en `StoryBook.tsx`: stage → bookwrap → book → flipbook**
  - Aceptación: existe `.storybook-bookwrap[data-pos]` (relative) con hijo `.storybook-book` que envuelve `HTMLFlipBook`; `pos` derivado de `current` (`0→cover`, `total-1→back`, resto `spread`); el flipbook sigue dimensionando con `size="stretch"` (sin libro colapsado a 0px ni overflow roto).
  - Verificar: `tsc -b` + libro visible y paginable en `?v=book` (los tres estados alcanzables con ‹ ›).
  - Files: `frontend/src/components/story-book/StoryBook.tsx`, `frontend/src/index.css` (regla `.storybook-stage > div` reescrita a las clases nuevas).

- [ ] **A2. CSS del posicionador + sombra de mesa**
  - Aceptación: en `cover` el libro se ve centrado (tapa sola, sin media hoja vacía); en `back`, contratapa sola centrada; transición `transform 650ms var(--ease-out)` anulada bajo `prefers-reduced-motion`; sombra elíptica bajo el libro que se desplaza ∓12% y angosta a 42% en cover/back (espeja `11-Libro.html:48-66`).
  - Verificar: inspección visual en los tres estados, light y dark.
  - Files: `frontend/src/index.css`.

- [ ] **A3. Pos optimista en `flipNext`/`flipPrev` + reconciliación en `onFlip`**
  - Aceptación: al avanzar desde la tapa, el slide arranca en el mismo tick que el giro (sin lag perceptible); `onFlip` reconcilia `current`; en los límites los botones quedan disabled (tapa: ‹, contratapa: ›) y `‹` desde la contratapa reabre el libro.
  - Verificar: recorrido completo ida y vuelta con teclado/botones; captura del momento medio del giro tapa→spread sin "hoja despegada".
  - Files: `frontend/src/components/story-book/StoryBook.tsx`, `frontend/src/components/story-book/BookToolbar.tsx` (props disabled).

- [ ] **A4. Checkpoint fase A** — commit + push + build + reporte (criterios de éxito 1, 2 y 4 en bruto, sin re-skin).

## Fase B — Escenario + pager flotante

- [ ] **B1. Stage "escritorio"**
  - Aceptación: `.storybook-stage` con gradiente del prototipo (radial cálido + linear, variantes light/dark de `11-Libro.html:14-30`), `border-radius: var(--radius-lg)`, borde `--line`, `min-height: 560px`, contenido centrado.
  - Verificar: contraste del curl del flip visible en light (motivo original del gradiente actual) y en dark.
  - Files: `frontend/src/index.css`.

- [ ] **B2. Pager → píldora flotante**
  - Aceptación: píldora absolute top-center dentro del stage (`bg-surface-raised`, borde, `rounded-full`, `shadow-sm`, z-10); label "Página *N* · de T" con número display italic; numeración por estado: tapa `1`, spread `N–N+1`, contratapa `total`; botones ‹ › primitive `Button` (`size="icon" shape="round"`, `type="button"`, aria-labels existentes).
  - Verificar: numeración correcta en los tres estados; foco visible; sin `<button>` nativos.
  - Files: `frontend/src/components/story-book/BookToolbar.tsx`, `frontend/src/components/story-book/StoryBook.tsx`.

- [ ] **B3. Contenedor del book mode en `Detail.tsx`**
  - Aceptación: el wrapper deja de duplicar marco (sin `border bg-bg-sunk` propios); conserva `h-[calc(100vh-288px)] min-h-[560px]` y `viewTransitionName: "book-jump"`; la transición spine→cover desde la estantería sigue funcionando.
  - Verificar: navegar desde `/mis-generaciones` clickeando un lomo → transición intacta.
  - Files: `frontend/src/pages/MisGeneraciones/Detail.tsx`.

- [ ] **B4. Checkpoint fase B** — commit + push + build + reporte.

## Fase C — Re-skin de páginas

- [ ] **C1. Lado de hoja + head de página**
  - Aceptación: `BookLeaf` recibe `side` (`i%2===0 → L`) y `headTitle`; expone `data-side`; head mono `text-xxs` uppercase — página L: título + `· {romano} ·`; página R: `· {romano} ·` + `Corrida {serial}` (clave i18n nueva `book.head.run`, es+en).
  - Verificar: `tsc -b`; heads correctos en un spread real.
  - Files: `frontend/src/components/story-book/BookLeaf.tsx`, `frontend/src/components/story-book/StoryBook.tsx`, `frontend/src/locales/es.json`, `frontend/src/locales/en.json`.

- [ ] **C2. Folio arábigo centrado**
  - Aceptación: folio inferior centrado, número arábigo display italic (reemplaza "III · XIV"); banda sólida + fade anti-overflow conservadas; `aria-label` de página intacto.
  - Verificar: visual + zoom alto (el folio no se pisa con texto).
  - Files: `frontend/src/components/story-book/BookLeaf.tsx`.

- [ ] **C3. Papel, cantos, canal de lomo, ribbon y drop cap**
  - Aceptación: gradiente de papel 135°, radius asimétrico por lado, `::after` canal del lomo y `::before` canto de hojas keyed por `data-side`; ribbon (`clip-path` del prototipo, `aria-hidden`) solo en la hoja índice 1 y solo si hay ≥2 hojas; drop cap ajustado a `11-Libro.html:133`.
  - Verificar: spread completo light/dark; selección de texto sigue funcionando sobre el nuevo papel (marcar un fragmento → burbuja aparece).
  - Files: `frontend/src/index.css`, `frontend/src/components/story-book/BookLeaf.tsx`.

- [ ] **C4. Recalibrar budget si hace falta**
  - Aceptación: con el head nuevo, el texto no roza la banda del folio en anchos 360–900px; si rozaba, `PAGE_CHARS`/`PAGE_CHARS_FIRST` bajados un escalón con comentario del porqué (única alteración permitida a `splitIntoPages`).
  - Verificar: cuento largo paginado en viewport angosto y ancho, zoom 100% y 125%.
  - Files: `frontend/src/components/story-book/splitIntoPages.ts` (solo constantes).

- [ ] **C5. Checkpoint fase C** — commit + push + build + reporte (criterio de éxito 3).

## Fase D — Tapa y contratapa

- [ ] **D1. Tapa**
  - Aceptación: regla ornamental `❦` centrada sobre hairline; pie en 3 partes `Modo N` · `un cuento de {autor}` (display italic) · `{modelo}`; "un cuento de" migrado a `t()` (es+en); serial `№ … · MMXXVI` conservado; `data-density="hard"` intacto.
  - Verificar: tapa con y sin autor; título largo (clamp + balance sin descenders cortados).
  - Files: `frontend/src/components/story-book/BookCover.tsx`, `frontend/src/components/story-book/HardcoverFrame.tsx`, `frontend/src/locales/{es,en}.json`.

- [ ] **D2. Contratapa**
  - Aceptación: filas de rúbrica estilo `backc__row` (label serif italic + score mono, hairline inferior); sellos circulares finos sin rotación — **Lector y Juez** (si hay LaaJ); pie `N pág · M palabras` / `№ serial` / `modelo`; estado "aún no evaluada" conservado.
  - Verificar: contratapa con evaluación completa, sin evaluación, y con/sin judgeAvg.
  - Files: `frontend/src/components/story-book/BookBackCover.tsx`.

- [ ] **D3. Checkpoint fase D** — commit + push + build + reporte (criterio de éxito 4 completo).

## Fase E — Smoke integral y cierre

- [ ] **E1. Secuencia flip regenerada (Playwright)**
  - Aceptación: capturas nuevas de los 4 momentos (tapa centrada / giro temprano / giro medio / spread asentado) sin hoja despegada ni media hoja vacía, comparables 1:1 contra `assets/screenshots/book-view/flip-seq-00..03.png`. Las capturas NO se commitean.
  - Verificar: revisión visual lado a lado.
  - Files: — (artefactos locales en `assets/screenshots/book-view/`).

- [ ] **E2. Smoke funcional completo**
  - Aceptación: criterios de éxito 1–7 del spec verificados — tres estados + límites del pager, selección→marca y selección→regenerar en book mode, marks renderizadas, dark mode, transición spine→cover, fallback mobile→preview, 0 errores de consola.
  - Verificar: `pnpm exec tsc -b --force` + `pnpm exec vitest run --project=storybook` + Playwright manual + script de paridad i18n (0 mismatches).
  - Files: —.

- [ ] **E3. `notas.md` + cierre**
  - Aceptación: hallazgos/desvíos documentados en `docs/specs/2026-06-10-10-libro/notas.md`; pasada `simplify` (reuso/calidad) sobre lo tocado; descripción del PR actualizada con el resumen de fases.
  - Verificar: review propia final del diff completo.
  - Files: `docs/specs/2026-06-10-10-libro/notas.md`.

# Plan: Rediseño v2 · Modo Libro

> Fase PLAN del SDD. Spec: [`./spec.md`](./spec.md) · Tasks: [`./tasks.md`](./tasks.md). Prototipo: `audit/design_handoff_tesis/prototipos/11-Libro.html`.

## Enfoque general

Se conserva `react-pageflip` como motor del giro de páginas (el prototipo mismo lo asume: su `win__tag` dice "react-pageflip"). Los tres estados del prototipo (`cover` / `spread` / `back`) se implementan **alrededor** del flipbook con un posicionador CSS que desliza el bloque del libro, sin tocar la mecánica interna de flip. Todo el re-skin es composición Tailwind en los sub-componentes + bloque STORYBOOK de `index.css` para lo que Tailwind no expresa (pseudo-elementos, `::first-letter`).

## Arquitectura de la solución

### 1. Posicionador de tres estados (fixes 1, 2 y 3)

Nuevo markup en `StoryBook.tsx`:

```
.storybook-stage                       ← escenario "escritorio" (gradiente, relative)
  <BookToolbar/>                       ← píldora flotante (absolute, top-center, z-10)
  .storybook-bookwrap[data-pos=…]      ← relative; ::after = sombra de mesa
    .storybook-book                    ← translateX según [data-pos] del padre
      <HTMLFlipBook/>                  ← sin cambios de props relevantes
```

- `pos` se deriva del estado `current`: `0 → "cover"`, `total-1 → "back"`, resto `"spread"`.
- CSS (espeja `11-Libro.html:59-66`):
  - `[data-pos="cover"] .storybook-book { transform: translateX(-25%) }` — la tapa (mitad derecha del spread) queda centrada.
  - `[data-pos="back"] .storybook-book { transform: translateX(25%) }` — la contratapa (mitad izquierda) queda centrada.
  - Transición `transform 650ms var(--ease-out)` (= `flippingTime`), anulada bajo `prefers-reduced-motion`.
- **Sombra de mesa** en `.storybook-bookwrap::after` (elipse blureada bajo el libro, `11-Libro.html:48-57`): en `cover`/`back` se desplaza ∓12% y angosta a 42%; transiciona junto con el libro. No viaja con el translate (vive en el wrapper, no en `.storybook-book`) — igual que el prototipo.
- **Sincronía del deslizamiento**: los botones del pager son nuestros (`useMouseEvents` ya está off), así que `flipNext/flipPrev` actualizan `pos` **optimísticamente** (calculando la página destino) en el mismo tick en que disparan el flip. Así el slide y el giro arrancan juntos aunque `onFlip` de la lib avise tarde. `onFlip` queda como reconciliación del estado real.
- Esto ataca el bug de `flip-seq-01` por construcción: el bloque ya no salta de "tapa sola" a "spread" — se desliza mientras la hoja gira. La verificación es visual (secuencia de capturas); si quedara gap residual, se abre diagnóstico de settings de la lib (supuesto 1 del spec).

**Riesgo de sizing**: `size="stretch"` de react-pageflip exige que su wrapper directo tenga box real. Hoy `.storybook-stage > div { flex:1 1 auto }` apunta al wrapper de la lib; con el nuevo nesting esa regla pasa a `.storybook-bookwrap` (flex item) y `.storybook-book` (h-full w-full). Se valida primero que nada en la fase A. El `contain: layout paint` del stage ya recorta los desbordes del translate (el prototipo usa `overflow:hidden` para lo mismo).

### 2. Escenario + pager (re-skin del marco)

- `.storybook-stage` (en `index.css:952`): reemplazar el gradiente actual por el "escritorio" del prototipo (`11-Libro.html:14-30`) — radial cálido arriba + linear hacia abajo, variantes light/dark, `border-radius: var(--radius-lg)`, borde `--line`, `min-height: 560px`, `display:grid; place-items:center` para centrar el bookwrap.
- `BookToolbar.tsx` → píldora flotante: `absolute top-5 left-1/2 -translate-x-1/2`, `bg-surface-raised border-line rounded-full shadow-sm`, label mono `text-xxs` uppercase con el número en display italic, botones ‹ › con primitive `Button` (`size="icon" shape="round"`, `type="button"`). Numeración estilo prototipo: tapa → `1`, spread → `N–N+1`, contratapa → `total`; reusa claves `bookToolbar.*` (el valor pasa como string interpolado).
- `Detail.tsx` (~1542): el contenedor del book mode deja de duplicar marco (hoy: `border bg-bg-sunk p-2`); el escenario lo aporta `StoryBook`. Se conservan `h-[calc(100vh-288px)] min-h-[560px]` y `viewTransitionName: "book-jump"`.

### 3. Páginas (`BookLeaf.tsx` + CSS)

- **Lado**: con `showCover`, la hoja `i` cae a la izquierda si `i % 2 === 0`, derecha si no. `BookLeaf` recibe `side: "L" | "R"` y lo expone como `data-side` para que el CSS oriente los pseudo-elementos.
- **page__head**: fila mono `text-xxs` uppercase arriba — página izquierda: fragmento del título + `· {romano} ·`; página derecha: `· {romano} ·` + `Corrida {serial}` (como `11-Libro.html:176,208`). El título llega por prop nueva (`headTitle`) desde `StoryBook`.
- **Folio**: centrado, **arábigo**, display italic (`11-Libro.html:134`) — reemplaza el "III · XIV" actual. Se conserva la banda sólida + fade anti-overflow (el comentario de `BookLeaf.tsx:52-62` explica por qué existe).
- **Papel**: gradiente 135° del prototipo (`11-Libro.html:111`), radius asimétrico por lado (`page.L`/`page.R`), **canal del lomo** (`::after`, gradiente hacia el binding) y **canto de hojas apiladas** (`::before`, repeating-linear-gradient en el borde externo) — todo en el bloque STORYBOOK de `index.css`, keyed por `data-side`.
- **Cinta marcadora**: elemento `aria-hidden` en la hoja índice 1 (primera página derecha), `clip-path` del prototipo (`11-Libro.html:136`). Si el cuento tiene una sola hoja, no se renderiza.
- **Drop cap**: ya existe; se ajusta line-height/padding/color al prototipo (`11-Libro.html:133`).
- **Budget**: el head agrega ~28px arriba → si el smoke muestra texto rozando el folio, bajar `PAGE_CHARS`/`PAGE_CHARS_FIRST` un escalón (única alteración permitida a `splitIntoPages`, supuesto 2 del spec).
- **Intocable**: `data-paragraph-offset` en cada `<p>` y las clases `storybook-leaf__p` (los handlers de selección de `Detail.tsx:523` dependen de ambos), y los overrides `pointer-events` de `index.css:912-929`.

### 4. Tapa y contratapa

- `BookCover.tsx`: regla ornamental con `❦` (elemento centrado sobre el hairline, `11-Libro.html:93-94`), serial `№ {serial} · MMXXVI` (ya existe), pie en 3 partes — `Modo N` · `un cuento de {autor}` (display italic) · `{modelo}` — el autor baja del cuerpo al pie como en el prototipo (`11-Libro.html:204`). El título mantiene `text-balance` y clamp.
- `BookBackCover.tsx`: filas de rúbrica estilo `backc__row` (`11-Libro.html:101-103`): label serif italic + score mono con hairline inferior `oklch(1 0 0 / .14)`. Sellos: estilo `backc__seal` (círculo borde fino 1.5px, sin rotación) — **se mantienen ambos** (Lector + Juez si hay LaaJ, decisión cerrada). Pie doble: `N pág · M palabras` / `№ serial` / `modelo`.
- `HardcoverFrame.tsx`: se mantiene como marco compartido (`data-density="hard"` intocable — sin él la lib dobla la tapa como página blanda). Ajustes menores de gradiente/radius para acercarse a `11-Libro.html:74-87` (radius asimétrico 4/14, lomo recto).

### 5. i18n

Claves nuevas (es+en, paridad verificada): `book.head.run` ("Corrida {{serial}}" / "Run {{serial}}") y las que surjan del pie de tapa si el texto "un cuento de" no está ya como clave (hoy está hardcodeado en `BookCover.tsx:79` — **se migra a `t()`**, regla de oro i18n). `bookToolbar.*` se reusa.

## Orden de implementación (checkpoints = commit + build + reporte)

| Fase | Contenido | Por qué este orden |
|---|---|---|
| **A** | Posicionador + sombra de mesa + numeración del pager (lógica) | Es el fix funcional y el mayor riesgo técnico (sizing de la lib); se valida antes de invertir en cosmética |
| **B** | Escenario escritorio + píldora flotante del pager + contenedor en `Detail.tsx` | El marco visual donde vive todo lo demás |
| **C** | Re-skin de páginas: head, folio, papel, cantos, lomo, ribbon, drop cap (+ recalibrar budget si hace falta) | La superficie más grande; depende del stage para juzgar contraste |
| **D** | Tapa + contratapa + migración i18n de "un cuento de" | Cierra la fidelidad al prototipo |
| **E** | Smoke integral: secuencia flip-seq nueva (Playwright), dark mode, selección/marcas, paridad i18n, `notas.md` | Verificación de criterios de éxito 1-7 del spec |

Cada fase termina con: `tsc -b` limpio → commit + push → `docker compose up --build -d` + health 200 → reporte de qué mirar en vivo.

## Riesgos y mitigaciones

1. **Sizing del flipbook con el nuevo nesting** (probabilidad media, impacto alto) → fase A lo valida primero; la regla `.storybook-stage > div` se reescribe apuntando a las clases nuevas.
2. **Slide desincronizado del giro** (media/medio) → pos optimista en `flipNext/flipPrev` + `onFlip` como reconciliación; mismas curvas y duración (650ms, `--ease-out`).
3. **Texto rozando el folio con el head nuevo** (media/bajo) → mitigación ya prevista: bajar `PAGE_CHARS` (mecanismo existente y comentado en el código).
4. **Gap residual en el giro de tapa** (baja/medio) → tarea de diagnóstico acotada sobre settings de react-pageflip; cambiar de enfoque requiere consulta (límite "preguntar primero").
5. **Regresión en selección de texto** (baja/alto) → no se tocan los hooks de selección ni los overrides de pointer-events; el smoke E la verifica explícitamente.

## Verificación

La del spec (criterios de éxito 1-7): `tsc -b --force`, `vitest --project=storybook`, build docker + health, smoke Playwright con capturas comparables a `flip-seq-00..03`, dark mode, selección/marcas, paridad i18n es↔en.

# Spec: Rediseño v2 — Pantalla 07 · Documentación

> Fase SPECIFY del flujo `spec-driven-development`. No avanzar a PLAN sin OK explícito del humano.

## Objetivo

Llevar la página `/documentacion` (`frontend/src/pages/Documentacion/`) de su estado **pre-v2**
(migrada al design system durante el refactor integral del FE, #41/#80/#93) al **handoff v2**
(`audit/design_handoff_tesis/pantallas/07-documentacion.md` + prototipo
`prototipos/07-Documentacion.html`).

La página ya tiene la osamenta editorial correcta (TOC sticky con scroll-spy vía `useActiveSection`,
`SectionHead` con romano grande, `Ornament` entre secciones, hero, breadcrumb, footer, i18n es+en).
Lo que falta son los **agregados de carácter** que el handoff define como las "mejoras vs build viejo"
— hoy varias secciones son tarjetas planas sin la visualización de datos que les da identidad.

### Alcance (qué construimos)

1. **Barra de progreso de lectura** (handoff #1) — barra fija arriba (3px, `--accent`) que crece de 0
   a 100% con el scroll de la página. Hoy **no existe**.
2. **Modos · mini-diagrama de barras** (handoff #4) — cada tarjeta de modo dibuja un micro-diagrama de
   barras (cómo reparte el texto entre AOIs). Hoy las tarjetas tienen solo una barra de color lateral.
3. **Rúbrica · gauges reales + anclas + "qué resta"** (handoff #5) — cada criterio muestra un gauge de
   10 segmentos con marca de pico, anclas textuales (`1 · …` → `10 · …`) y un ejemplo de "qué resta
   puntos". Hoy hay un gauge decorativo (`aria-hidden`) sin anclas ni ejemplo, y **con la rúbrica
   equivocada** (ver §Corrección de contenido).
4. **Arcos · curvas de tensión SVG** (handoff #7, "el agregado con más carácter") — cada arco dibuja su
   curva de tensión (path SVG sobre un eje) en el header de la tarjeta. Hoy son tarjetas con una barra
   de color arriba, **sin curva**.
5. **Caja de búsqueda (⌘K)** — el hero del prototipo muestra una caja "Buscar en la documentación… ⌘K".
   La búsqueda **ya existe**: es la `CommandPalette` global (`⌘K`/`Ctrl+K`) montada en `RootLayout`.
   Se agrega la caja en el hero y se **cablea para abrir esa paleta** (no es un buscador nuevo).

### Corrección de contenido (en alcance, respaldada por handoff + código)

La rúbrica documentada hoy en `doc.rubric.items` (`Coherencia · Uso de AOIs · Personajes · Estilo y
tono · Cierre`) **no es la rúbrica real** que aplica el juez ni el evaluador humano. La fuente de
verdad es `src/domains/evaluation/judge_dimensions.py`:

| # | Dimensión (código)        | Nombre humano                | Escala |
|---|---------------------------|------------------------------|--------|
| 1 | `sensicality`             | Sentido                      | 1–10   |
| 2 | `novelty`                 | Originalidad                 | 1–10   |
| 3 | `pragmaticality`          | Naturalidad                  | 1–10   |
| 4 | `desarrollo_personajes`   | Desarrollo de personajes     | 1–10   |
| 5 | `cierre_resolucion`       | Cierre / resolución          | 1–10   |

El handoff "Contenido real" pide exactamente estos nombres. Como los gauges/anclas **requieren** el
contenido correcto para tener sentido, corregimos `doc.rubric.items` a las 5 dimensiones reales, con
anclas tomadas de las anclas 1/10 del prompt del juez, y la escala **1–10** (no 0–10 como dibuja el
prototipo — `[SCORE_MIN, SCORE_MAX] = [1, 10]`, enteros, sin 0).

### No-objetivos

- No se rediseña ninguna otra pantalla ni se toca el shell (`AppLayout`, Navbar, Footer).
- No se construye un buscador nuevo: la caja del hero **reusa** la `CommandPalette` global existente.
  Para abrirla desde la página se agrega un mecanismo de trigger externo (context o evento; ver PLAN),
  mínimo y sin cambiar el comportamiento de `⌘K`.
- No se cambia el routing (`/documentacion` se mantiene; el handoff sugiere `/docs` pero la app ya usa
  `/documentacion` y hay enlaces internos).
- No se reescribe el contenido de Glosario/AOIs/Experimentos (ya alineados al DS); solo ajustes
  menores si el handoff lo pide (ej. ancla `¶` en `SectionHead`).

## Stack

- React 19 + TypeScript + Vite. Tailwind v4 **CSS-first** (`@theme`/`@theme inline`/`:root` en
  `frontend/src/index.css`, sin `tailwind.config.js`). shadcn `new-york` + CVA.
- react-i18next (locales `frontend/src/locales/{es,en}.json`). Theming vía `data-theme="dark"` en
  `<html>` (**no** `.dark`; el variant `dark:` está roto — CO-36).
- Storybook + Vitest (`@storybook/addon-vitest`) para los stories de componentes.
- Sin dependencias nuevas. Las curvas SVG y la barra de progreso se hacen con SVG/CSS nativos.

## Comandos

```bash
# Levantar (build + run) — al terminar, dejar la app corriendo
docker compose up --build -d
# Health del backend
curl http://localhost:8000/health     # esperar 200

# Type check (canónico del repo: tsc -b como el Docker, no --noEmit)
cd frontend && pnpm exec tsc -b --force

# Stories (deben seguir pasando)
cd frontend && pnpm exec vitest run --project=storybook
```

## Estructura del proyecto

```
frontend/src/pages/Documentacion/
  index.tsx                 Layout: TOC + hero + secciones + footer  (se le agrega <ReadingProgress/>)
  shared.ts                 IDs de sección, ROMANS, tipos            (se extienden tipos + datos de curvas/diagramas)
  parts/
    SectionHead.tsx         Encabezado de sección (+ ancla ¶ opcional)
    Ornament.tsx            Separador entre secciones
    Callout.tsx             Nota destacada
    GlossarySection.tsx     (sin cambios funcionales)
    ModesSection.tsx        + mini-diagrama de barras por modo
    RubricSection.tsx       + gauge real + anclas + "qué resta"; contenido corregido
    AoisSection.tsx         (sin cambios funcionales)
    ArcsSection.tsx         + curva de tensión SVG por arco
    ExperimentsSection.tsx  (sin cambios funcionales)
    ReadingProgress.tsx     NUEVO — barra de progreso de lectura (top, fixed)
frontend/src/locales/{es,en}.json   doc.rubric.* corregido + nuevos campos (anclas, "qué resta", diagramas)
frontend/src/index.css              tokens nuevos si hacen falta (colores de gauge/curva theme-aware)
```

Geometría de presentación (paths de curvas de arco, alturas de barras de modo) → **en código**
(`shared.ts`), keyed por id estable, porque no son contenido traducible. Texto (term/def/anclas/
ejemplos) → **i18n**.

## Estilo de código

- Solo **tokens** del design system, no `var()` arbitrario: `text-ink`, `bg-surface`, `border-line`,
  `text-accent-ink`, `bg-accent`, etc. (Excepción permitida: `shadow-[var(--shadow-md)]` porque
  `--shadow-*` vive en `:root` sin utilidad — igual que el resto de la página.)
- Colores theme-aware (gauge "on", curva): si un color necesita valor distinto en dark, se hace con
  custom property swapeada en `html[data-theme="dark"]` (patrón `--diff-*` ya usado), **nunca** `dark:`.
- Todo texto user-facing con `t()` (key en es+en). Solo `*.stories.tsx` puede hardcodear.
- Elementos decorativos (gauges, barras, curvas, axis) llevan `aria-hidden`; el dato real va en el
  texto adyacente legible.
- Comentarios solo donde el porqué no es obvio.

```tsx
// Curva de tensión: path normalizado a un viewBox 0 0 150 56, keyed por arco en shared.ts.
<div aria-hidden className="border-b border-line bg-bg-sunk px-4 pt-3">
  <svg viewBox="0 0 150 56" preserveAspectRatio="none" className="block h-14 w-full">
    <line x1="0" y1="48" x2="150" y2="48" className="stroke-line" strokeWidth={1} />
    <path d={arc.path} fill="none" className="stroke-accent" strokeWidth={2.2} strokeLinecap="round" />
  </svg>
</div>
```

## Estrategia de testing

- **Type check**: `pnpm exec tsc -b --force` limpio (canónico del repo, más estricto que `--noEmit`).
- **Stories**: `pnpm exec vitest run --project=storybook` — los 98 stories existentes siguen verdes.
  Si se crea `ReadingProgress` como componente reutilizable, agregar un story mínimo.
- **Smoke manual con Playwright** (override dev levantado): login local, navegar a `/documentacion`,
  verificar vía `getComputedStyle`/DOM que (a) la barra de progreso existe y su width crece al
  scrollear, (b) cada arco renderiza un `<path>` no vacío, (c) la rúbrica muestra las 5 dimensiones
  reales con anclas `1 · …`/`10 · …`, (d) los modos muestran barras. Screenshots light + dark.
- No hay tests unitarios de backend afectados (cambio 100% frontend salvo lectura de `judge_dimensions`
  como referencia de contenido).

## Límites

- **Siempre**: tokens del DS; `t()` para texto; `aria-hidden` en lo decorativo; `tsc -b` + stories
  verdes antes de commit; `docker compose up --build -d` al terminar (que el usuario lo vea en vivo);
  respetar `prefers-reduced-motion` en la barra de progreso (sin transición brusca) si aplica.
- **Preguntar primero**: corrección de contenido más allá de la rúbrica (ej. renumerar Modos 1–4 →
  0–4, ver Preguntas abiertas); agregar dependencias; mover la ruta a `/docs`.
- **Nunca**: usar el variant `dark:`; tocar otras pantallas; `down -v`/`DROP`/`TRUNCATE` de la DB;
  `<button>` nativo (usar primitive `Button` si hace falta interacción); agregar `Co-Authored-By`.

## Criterios de éxito

1. Al hacer scroll en `/documentacion`, una barra fija arriba crece de ~0% a ~100% (verificable: su
   `width` computado aumenta monotónicamente con `scrollTop`).
2. Cada tarjeta de **Modo** muestra un mini-diagrama de barras (`aria-hidden`) además del texto.
3. La sección **Rúbrica** documenta las **5 dimensiones reales** (Sentido, Originalidad, Naturalidad,
   Desarrollo de personajes, Cierre/resolución), cada una con gauge de 10 + marca de pico, anclas
   `1 · …` y `10 · …`, y una línea de "qué resta". Escala 1–10 (no 0).
4. Cada **Arco** (6) dibuja una curva de tensión SVG distinta sobre su eje, con labels inicio/final.
5. Light **y** dark se ven correctos en las 4 secciones tocadas (sin `dark:`; colores theme-aware vía
   custom props). El bug latente `dark:text-[…]` de `ModesSection` queda corregido.
6. `tsc -b --force` limpio; stories verdes; smoke Playwright OK; app levantada con `docker compose up
   --build -d` y `/health` → 200.
7. Sin `var()` arbitrario nuevo (salvo `shadow-[var(--shadow-md)]`); sin texto hardcodeado nuevo
   fuera de stories; es+en sincronizados.
8. La caja de búsqueda del hero abre la `CommandPalette` global (mismo panel que `⌘K`).

## Preguntas abiertas (resueltas — confirmadas por el humano 2026-06-09)

1. **Modos.** RESUELTO → se mantienen **con números** (sin nombres de autor) y con el contenido actual;
   solo se agrega el mini-diagrama de barras. La renumeración 1–4 → 0–4 no entra en este PR.
2. **Caja de búsqueda (⌘K).** RESUELTO → la búsqueda **existe** (`CommandPalette`); se agrega la caja en
   el hero y se cablea para abrir esa paleta.
3. **Anclas del gauge.** RESUELTO → se usa `1 · …` (escala real 1–10 de `judge_dimensions.py`).

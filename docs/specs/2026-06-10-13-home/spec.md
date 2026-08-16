# Spec: Rediseño v2 · Home "pliego editorial" (handoff 13-Home.html)

> Fase SPECIFY del SDD. Slug de rama: `feat/rediseno-v2/13-home`. Umbrella: `design/audit-home-requerimiento`.
> Artefactos hermanos: [`./plan.md`](./plan.md) · [`./tasks.md`](./tasks.md).

## Objetivo

Llevar la página de inicio (`/`, `frontend/src/pages/Home.tsx`) al handoff
`audit/design_handoff_tesis/prototipos/13-Home.html` ("Home v2 · pliego editorial").

La Home ya tiene una primera pasada v2 (hero + flow cards + specimen + stats + fillers +
pipeline). El handoff la reorganiza como **un solo pliego cosido**, con secciones rotuladas
por **folios `§01…§04`** y cuatro cambios de fondo respecto de lo actual:

1. **Hero asimétrico** con folio de sección, título con _highlight_ subrayado, **flow cards
   con CTA fundido** (la card seleccionada despliega una barra de acción inferior en vez de
   mostrar solo una flecha), enlace "ver ejemplo de salida" y **tira de atajos de teclado**.
2. **Specimen → "recorte fijado con cinta"**: la `PreviewCard` pasa a verse como un recorte
   con cinta adhesiva + sello, ligeramente rotado, con drop cap, rúbrica de barras
   segmentadas y **una sola marginalia prolija** (hoy son hasta 3 post-its).
3. **Bitácora (`§02`)**: reemplaza el bloque `HomeStats` por una **bitácora editorial** —
   grilla de KPIs con **sparkline** de las últimas corridas, _modo más usado_ con su conteo,
   racha, y un **sello circular de promedio** (Lector). Sigue siendo condicional: usuario sin
   cuentos no la ve.
4. **Biblioteca (`§03`)**: funde los dos `HomeFiller` (pila + estante) en **una sola escena**
   (lámpara + pila de lomos + estante) con un bloque de texto a la izquierda.

Más: pipeline (`§04`) con flechas manuscritas (ya existe, se reajusta el cromado) y un
**colofón** de cierre. Re-skin completo respetando tokens y primitives existentes.

**Usuario:** el autor logueado que entra al taller. Para uno nuevo (sin cuentos) el flujo
debe quedar limpio (hero → biblioteca → pipeline), sin huecos rotos.

**Éxito en una frase:** la Home renderiza el pliego del prototipo con datos reales, sin
perder ninguna funcionalidad actual (navegación de flujos, preload de ruta, stats reales,
links a generaciones, i18n es/en, dark mode, a11y).

## Supuestos

1. **El prototipo es la fuente visual, no de datos.** Los números del HTML (52 cuentos,
   41.914 palabras, "Riedl · 17", sparkline, "+6 esta semana", promedio 7.9/69 evals, lomos
   REQ-04x) son _mock_. La implementación usa los datos reales de `useMyStats()` y degrada con
   gracia lo que el backend no provee (ver Pregunta abierta #1).
2. **Se extiende el backend en este PR** (decisión B, ver Decisiones cerradas): se agregan a
   `MyStatsResponse` los campos que la bitácora necesita (serie de corridas para el sparkline,
   delta semanal, conteo del modo top), con su cobertura de tests.
3. La ruta y el routing no cambian: sigue siendo la página index (`/`) renderizada por
   `Home.tsx`. El layout/navbar exterior (ventana `.win`, `.appnav` del prototipo) ya lo
   provee el `AppShell`/`Navbar` existente — **no** se re-implementa acá.
4. Se reutilizan los componentes existentes (`FlowCard`, `PreviewCard`, `HomeStats`,
   `HomeFillers`, `DeskLamp`) re-skinneándolos; no se crean componentes nuevos salvo que el
   pliego lo exija (p. ej. `HomeBitacora`, `HomeLibrary`). No se borra ningún componente sin
   OK (regla del repo).
5. Las fuentes del prototipo (Fraunces/Source Serif/Geist) ya están mapeadas a los tokens
   `--font-display/-serif/-sans/-mono` del design system; no se importan webfonts nuevas.
6. La marginalia única y la cinta/sello del specimen son **decorativas** (`aria-hidden`), igual
   que hoy los post-its.

## Stack

- React 19 + Vite + TypeScript (strict). Tailwind v4 CSS-first (tokens en
  `frontend/src/index.css`, tema vía `data-theme="dark"`; **sin** `tailwind.config.js`).
- shadcn `new-york` + primitives propios (`@/components/ui/*`, `@/components/primitives`).
- react-i18next (es/en, paridad obligatoria). react-router-dom. TanStack Query (`useMyStats`).
- Storybook + Vitest (`--project=storybook`) para los componentes.

## Comandos

```bash
# Typecheck (build real, más estricto que tsc --noEmit)
cd frontend && pnpm exec tsc -b --force
# Tests de componentes
cd frontend && pnpm exec vitest run --project=storybook
# Levantar para ver en vivo
docker compose up --build -d        # + poll http://localhost:8000/health → 200
# i18n parity (debe dar 0 mismatches)
node frontend/scripts/i18n-parity.mjs   # o el flatten-diff usado en los PRs previos
```

## Estructura del proyecto

```
frontend/src/
  pages/Home.tsx                      # orquestador de la página (se reescribe el body)
  components/
    FlowCard.tsx                      # re-skin: CTA fundido al seleccionar + folio idx
    PreviewCard.tsx                   # re-skin: cinta + sello + rotación + marginalia única
    home/
      HomeStats.tsx → HomeBitacora    # bitácora con sparkline + sello promedio (condicional)
      HomeFillers.tsx → HomeLibrary   # escena única lámpara+pila+estante
      DeskLamp.tsx                    # se reusa / ajusta
  index.css                          # bloque HOME v2 (folio, hl, cinta, sello, escena, sparkline)
  locales/{es,en}.json               # claves home.* nuevas/ajustadas (paridad)
docs/specs/2026-06-10-13-home/        # este paquete SDD
audit/design_handoff_tesis/prototipos/13-Home.html   # handoff (entra al commit inicial)
```

## Estilo de código

Buenas clases de Tailwind (escala TW antes que `[Npx]` arbitrario), primitives en vez de
elementos nativos, `t()` en todo texto user-facing. Ejemplo del patrón folio de sección:

```tsx
function Folio({ n, children }: { n: string; children: ReactNode }) {
  return (
    <p className="mb-5 flex items-baseline gap-3 font-mono text-xxs tracking-[0.2em] text-ink-mute uppercase before:h-px before:w-7 before:self-center before:bg-accent">
      <b className="font-display text-base text-accent-ink not-italic tracking-normal normal-case [font-style:italic]">
        {n}
      </b>
      {children}
    </p>
  );
}
```

Convenciones del repo que aplican: nunca `<button>` nativo (usar `Button`), `type="button"`
al migrar, comentarios solo cuando el _porqué_ no es obvio, `text-xxs` (=12px) es el piso de
a11y (nunca `text-[10px]` sobre texto legible salvo labels mono decorativos como ya hace el
proyecto), CSS complejo (cinta, sello, sparkline, escena) vive en el bloque HOME de
`index.css` cuando no se expresa como utility.

## Estrategia de testing

- **Storybook + Vitest** para `FlowCard` (estado selected con CTA fundido), `PreviewCard`
  (con marginalia única + cinta), `HomeBitacora` (loading / con datos / sin sparkline) y
  `HomeLibrary`. Mantener verdes los stories existentes (no romper snapshots de otros).
- **Typecheck** `tsc -b --force` limpio (exit 0).
- **i18n parity** es↔en = 0 mismatches.
- **Smoke Playwright** en `/` logueado: ver hero, seleccionar flujo (CTA fundido aparece y
  navega), specimen con sello/cinta, bitácora con datos reales, biblioteca, pipeline, dark
  mode, responsive ≤1000px (hero a 1 col, biblioteca a 1 col, pipeline sin flechas), y que
  un usuario sin cuentos NO vea la bitácora.

## Límites

- **Siempre:** preservar funcionalidad existente (navegación de flujos + `state.flow`,
  `preloadRoute("/requerimiento")` en hover/focus, condición de render de stats, links a
  `/mis-generaciones`, `viewTransitionName` si aplica, lazy/preload). i18n es/en con paridad.
  `tsc -b` limpio + stories verdes antes de cada commit. Buenas clases TW. `Button` primitive.
- **Preguntar primero:** cualquier cambio de backend / nuevos campos en `MyStatsResponse`
  (sparkline, delta semanal, conteo del modo top) — ver Pregunta abierta #1. Borrar
  componentes que queden sin consumer (`HomeFillers`, `HomeStats` viejos). Tocar el
  `AppShell`/Navbar exterior.
- **Nunca:** romper el empty-state (usuario sin cuentos). Inventar datos en el frontend para
  rellenar el sparkline/seal. Hardcodear texto sin `t()`. Bajar de 12px en texto legible.
  Mergear sin OK. Commitear `assets/screenshots/`.

## Criterios de éxito

1. `/` renderiza las 4 secciones del pliego (`§01` hero, `§02` bitácora, `§03` biblioteca,
   `§04` pipeline) + colofón, fiel al prototipo en light y dark.
2. Flow cards: la seleccionada despliega la **barra CTA fundida**; click/Enter/Espacio
   selecciona y navega a `/requerimiento` con `state.flow`; el resto muestra la flecha
   animada. Radiogroup a11y intacto.
3. Specimen re-skinneado (cinta + sello + rotación + drop cap + rúbrica de barras + **una**
   marginalia) sin perder los datos reales del preview (criterios, promedio).
4. Bitácora condicional: con datos reales muestra cuentos/palabras/modo+racha + sello de
   promedio; degrada con gracia los campos que el backend no provee; con 0 cuentos no aparece.
5. Biblioteca: una sola escena (lámpara + pila + estante) con su bloque de texto y links a
   `/mis-generaciones`. Sin los dos fillers separados.
6. Pipeline `§04` con flechas, colofón de cierre.
7. `tsc -b --force` exit 0 · stories Vitest verdes · i18n parity 0 · smoke Playwright OK.
8. Empty-state (usuario nuevo) limpio, sin huecos.

## Decisiones cerradas (gate SPECIFY)

1. **Datos de la Bitácora → opción B (extender backend en este PR).** Se agregan a
   `MyStatsResponse` los campos para: sparkline de las últimas corridas, delta semanal
   (`+N esta semana`) y conteo del modo más usado (`top_mode` + su count). Incluye los tests
   del repo (`tests/unit/admin/` o `stories/` según dónde viva el cálculo) y el regen de tipos
   del frontend (`api.gen.ts`).
2. **`HomeStats` y `HomeFillers` viejos → se borran** (y sus `*.stories.tsx`) una vez que
   `HomeBitacora`/`HomeLibrary` los reemplazan y no quedan consumers. `DeskLamp` se reusa.
3. **Tira de atajos de teclado del hero → se omite.** Los atajos (`⌘K`/`⌘⏎`/`?`) no existen
   como funcionalidad real; no se anuncia algo que no funciona. Se omite del render.

## Preguntas abiertas

_Ninguna pendiente — las tres del gate SPECIFY quedaron resueltas arriba._
```
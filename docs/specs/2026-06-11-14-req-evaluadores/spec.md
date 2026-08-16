# Spec: Rediseño v2 · Requerimiento y Evaluadores (fichas de modo + dial de temperatura)

## Objetivo

Llevar las pantallas **Requerimiento** (`/requerimiento`) y **Evaluadores** (`/evaluadores`) al
handoff v2 (`audit/design_handoff_tesis/prototipos/14-RequerimientoV2.html` y
`15-EvaluadoresV2.html`). Ambos prototipos comparten la misma familia (aside con folio vivo,
recibo flotante, drawer-specimen, fases de generación, personajes con rasgos, AOIs como fichas)
— casi toda esa familia **ya está implementada** en el código actual. El delta real, "pequeñito"
y compartido, son dos piezas:

1. **Modos como fichas** (radiogroup de tarjetas `Modo N · nombre · tagline`) en vez de:
   - Requerimiento §01: hoy un `SelectDropdown`.
   - Evaluadores §01: hoy un `SegmentedToggle` de 2 segmentos.
2. **Temperatura como dial con polos** (`determinista ↔ creativo`) en Requerimiento §01, en vez
   del `<input type="number">` actual.

**Criterio de éxito de alto nivel:** en ambas pantallas el selector de modo se ve y opera como
las fichas del prototipo (5 fichas en Req, 2 en Ev), y la temperatura en Req es un slider con
polos rotulados y valor en vivo. Sin regresiones funcionales (validación, hidratación de
defaults, payload de generación, restore desde Evaluación, i18n es/en, a11y).

### User stories

- Como autor del taller, **elijo el modo tocando una ficha** que muestra el número de modo, el
  nombre del autor (Hinton, Schank…) y una tagline corta, en vez de abrir un dropdown.
- Como autor, **ajusto la temperatura con un dial** cuyos extremos dicen "determinista" y
  "creativo" y veo el valor numérico en vivo.
- Como evaluador (vista simple), **elijo entre Riedl y Propp con dos fichas** equivalentes.

## Supuestos

1. El handoff `reqv2.css` **no está en el repo** (los HTML lo referencian pero no existe). Se
   traduce la **estructura/intención** del prototipo al design system v2 ya existente
   (tokens de `frontend/src/index.css`, primitives, buenas clases de Tailwind), sin pixel-match
   contra un CSS ausente. Se confirma con el usuario que esto es aceptable.
2. Nombre y tagline de cada ficha se derivan de la key i18n existente `req.modeNames.${id}`
   ("Nombre · Tagline" en es+en) por split en "·" — patrón ya usado en Home (`Home`/`HomeBitacora`).
   No se duplica contenido en nuevas keys.
3. El texto descriptivo largo del modo (modeHelpText / `req.modeDesc.*` / `mode0Caption`…) se
   **mantiene debajo de las fichas** tal como hoy; las fichas no cambian esa lógica.
4. El componente de fichas es **uno solo, compartido** por ambas pantallas (`ModeCards`), igual
   que ya se comparten `FormAside`, `FormShell`, `CharacterBlock`, etc.
5. El resto del prototipo (personajes con rasgos, AOIs de 2 líneas, preset stepper, recibo,
   drawer, fases) **ya matchea** y queda fuera de scope salvo nits menores de re-skin que
   aparezcan al validar en vivo.

## Stack

- Frontend: React 19 + Vite + TypeScript (strict), Tailwind v4 CSS-first (tokens en
  `frontend/src/index.css`, sin `tailwind.config.js`, sin variante `dark:`), shadcn `new-york`,
  react-i18next (es+en con paridad), react-hook-form + Zod, TanStack Query.
- Sin cambios de backend: el payload, los endpoints y los schemas no se tocan.

## Comandos

```bash
# Typecheck estricto (build, no solo tsc --noEmit)
cd frontend && pnpm exec tsc -b --force

# Stories / tests de componentes
cd frontend && pnpm exec vitest run --project=storybook

# i18n parity (es ↔ en, 0 mismatches) — script de flatten-diff del repo
# Levantar + servir para verificación visual
docker compose up --build -d   # luego health: http://localhost:8000/api/health → 200
```

## Estructura del proyecto

```
frontend/src/
  components/
    ModeCards.tsx           (NUEVO) fichas radiogroup de modo, compartido Req/Ev
    ModeCards.stories.tsx   (NUEVO) story del componente
    TemperatureDial.tsx     (NUEVO) slider con polos + valor en vivo (Req)
    TemperatureDial.stories.tsx (NUEVO)
    index.ts                (re-export de los nuevos componentes)
  pages/
    Requerimiento/parts/ConfigStep.tsx   modo → ModeCards; temperatura → TemperatureDial
    Evaluadores/parts/ModoStep.tsx       modo → ModeCards (2 fichas)
  locales/{es,en}.json      keys nuevas (eyebrow de ficha; polos del dial si hace falta)
docs/specs/2026-06-11-14-req-evaluadores/{spec,plan,tasks}.md
audit/design_handoff_tesis/prototipos/14-RequerimientoV2.html  (se commitea)
audit/design_handoff_tesis/prototipos/15-EvaluadoresV2.html    (se commitea)
```

## Estilo de código

- Nunca `<button>` nativo estilado: usar el primitive `Button` (`ui/button.tsx`) con variantes
  cva. Para la ficha-radio (que es un control compuesto), seguir el patrón ya usado en el repo
  (`FlowCard`: `div role="radio" aria-checked tabIndex` con teclado Enter/Space) — coherente con
  los radiogroups existentes (`AoisStep` usa `<button aria-pressed>`; las fichas de modo son
  selección única → `role="radio"`).
- Clases de escala Tailwind (`text-sm`, `text-xs`, `gap-3`) sobre arbitrarios en px; tokens del
  DS (`text-ink`, `border-line`, `bg-accent-soft`, `font-display`, `font-mono`).
- Comentarios solo cuando el porqué no es obvio.
- Todo texto user-facing con `t()` y key en es+en (solo `*.stories.tsx` puede hardcodear).
- a11y: `role="radiogroup"` + `role="radio"` + `aria-checked`, navegación por teclado,
  `prefers-reduced-motion` respetado en transiciones.

```tsx
// Forma esperada del componente compartido (boceto, no final)
<ModeCards
  value={mode}
  onChange={field.onChange}
  options={modeCardOptions}   // [{ id, eyebrow: "Modo 0", name: "Hinton", tagline: "Generación directa" }]
  ariaLabel={t("req.fields.mode")}
  className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"  // Req: 5; Ev pasa 2 columnas
/>
```

## Estrategia de testing

- `*.stories.tsx` para `ModeCards` y `TemperatureDial` (selección, estado checked, reduced
  motion), corridas con `vitest run --project=storybook`.
- Typecheck `tsc -b --force` limpio.
- i18n parity es↔en sin mismatches.
- Verificación manual (Playwright MCP, login local) en ambas pantallas: seleccionar cada modo,
  ver que el aside vivo / recibo / drawer reflejan el modo; mover el dial y ver el valor; dark
  mode; que generar siga armando el payload correcto. Sin tests de backend (no se toca).

## Límites

- **Siempre:** `tsc -b` limpio + stories verdes + i18n parity antes de commitear; primitive
  `Button`/patrones del DS; `t()` en es+en; buenas clases de Tailwind; preservar validación,
  hidratación de defaults, payload, restore desde Evaluación y comportamiento del flujo.
- **Preguntar primero:** cualquier cambio de scope más allá de fichas-de-modo + dial (p. ej.
  rehacer aside/drawer/fases que ya matchean); agregar dependencias; tocar backend/schemas.
- **Nunca:** romper el contrato del payload de generación; borrar componentes UI en uso
  (`SelectDropdown`/`SegmentedToggle` siguen usándose en otros lados); commitear
  `assets/screenshots/`; trailer `Co-Authored-By`.

## Criterios de éxito

1. Requerimiento §01: el modo se elige con **5 fichas** (`Modo 0..4` · nombre · tagline),
   selección única, `aria-checked`, teclado; la descripción larga del modo sigue debajo.
2. Requerimiento §01: la temperatura es un **dial/slider** `[0,2] step 0.1` con polos
   "determinista"/"creativo" y valor en vivo; el valor sigue persistiendo en el form
   (`temperature`) y viajando en el payload igual que hoy.
3. Evaluadores §01: el modo se elige con **2 fichas** (Riedl / Propp), mismo componente.
4. Sin regresiones: validaciones por modo, hidratación de defaults del backend, `activeStepKeys`
   por modo (0,1 vs 3,4), restore desde Evaluación, payload de generación, recibo/drawer/fases.
5. `tsc -b --force` limpio, stories verdes, i18n es↔en con 0 mismatches, dark mode OK, a11y OK.
6. Ambos HTML v2 commiteados junto al paquete SDD; PR creada con descripción.

## Preguntas abiertas (resueltas)

1. ✅ Traducir la estructura del prototipo al DS v2 existente (sin el `reqv2.css` ausente),
   priorizando tokens/escala de Tailwind del repo. **OK del usuario.**
2. ✅ Ficha-radio con el layout que quede **lo más fiel posible al HTML**. Se usa el patrón
   `div role="radio" aria-checked tabIndex` (no es `<button>` nativo → cumple la regla del repo) y
   se reproduce el layout `.mode` del prototipo (eyebrow `Modo N` + nombre display + tagline).
3. ✅ Scope = solo fichas-de-modo + dial de temperatura; el resto queda como está salvo nits
   menores al validar en vivo. **OK del usuario.**

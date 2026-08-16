# Frontend Design System

Documentación viva del DS del frontend. Última actualización: auditoría de diseño (2026-06-08).

## TL;DR

- **Stack visual**: Tailwind v4 (CSS-first) + shadcn `new-york` + tokens OKLCH + fuentes Fraunces/Geist.
- **Composición**: React 19 (sin `forwardRef`, `use()` en vez de `useContext()`), CVA para variants, compound components con shared context, `cn()` helper.
- **Reglas de oro**: cero hex hardcoded, cero `style={{}}` inline, cero strings hardcoded (todo via i18n), cero arbitrary values (`text-[13px]`) cuando hay token/escala, variantes explícitas > booleans, children > render-props.
- **Dos capas de estilo**: (1) Tailwind utilities + primitives para la mayoría de la UI; (2) una capa de **CSS global** en `index.css` (~181 selectores) para la dirección de arte editorial y algunos layouts de página. La capa (2) **no es deuda accidental** pero sí es grande y poco obvia — está inventariada en [Capa de CSS global](#capa-de-css-global-indexcss). Antes de crear una clase global nueva, leé esa sección.

## Tokens

Definidos en `frontend/src/index.css` dentro de `@theme`. Todo en OKLCH para uniformidad perceptual.

### Colores semánticos

| Token | Uso |
|---|---|
| `bg`, `paper`, `card` | Superficies (página, sección, card elevada) |
| `ink`, `ink-mute` | Texto principal y secundario |
| `accent`, `accent-soft`, `accent-fog`, `accent-ink` | Acento warm (Fraunces/highlight) |
| `accent-cool`, `accent-cool-soft` | Acento cool secundario |
| `mark` | Highlight tipo marker (notas, selección de texto) |
| `success`, `danger`, `warning` | Estados semánticos |
| `line`, `border` | Bordes y separadores |
| `muted`, `muted-foreground` | Surfaces pasivas |

**Opacity modifiers** (Tailwind v4): usar `bg-success/10`, `text-danger/80`, etc. Nunca crear tokens "soft" duplicados — siempre opacity modifier sobre el token base.

**Dark mode**: activado via `data-theme="dark"` en `<html>` (no `.dark`). Los tokens redeclaran sus valores en el bloque `[data-theme="dark"]`.

### Tipografía

| Token | Familia | Uso |
|---|---|---|
| `font-display` | Fraunces (serif editorial) | Títulos H1-H2, hero |
| `font-serif` | Source Serif 4 | Body editorial (cuentos) |
| `font-sans` | Geist | UI default |
| `font-mono` | Geist Mono | Código, IDs, métricas |

### Radius / shadow / tracking / spacing / motion

- **Radius**: tokens editoriales en `@theme` → `rounded-xs` (3px), `rounded-sm`
  (6px), `rounded-md` (10px), `rounded-lg` (14px), `rounded-xl` (20px).
- **Shadow**: tokens del DS en `@theme` → `shadow-sm`, `shadow-md`, `shadow-lg`
  (oklch layered, con override en dark). `--shadow-inset` y `--shadow-focus-*`
  quedan como CSS vars en `:root` (se usan en CSS crudo, no como utility).
- **Tracking**: además de la escala default (`tracking-tight`..`tracking-widest`),
  dos tokens para labels en mayúsculas: `tracking-caps` (0.14em) y
  `tracking-eyebrow` (0.2em).
- **Tipografía**: escala estándar de Tailwind (`text-xs`..`text-6xl`) + el token
  `text-xxs` con piso a11y **12px** (nunca bajar). La escala gana sobre el
  pixel-match.
- **Motion**: `--ease-out`, `--ease-spring`, `--dur-fast/base/slow` en `:root`.
- **Spacing**: escala estándar de Tailwind (`p-4`, `gap-2`, `top-2`...). Sin
  tokens custom.

> Los valores OKLCH (light + dark) se reconciliaron con el handoff del rediseño
> v2 (fase 0, 2026-06-08).

## Cero arbitrary values (`text-[13px]`, `bg-[oklch(...)]`)

**No** usar arbitrary values (clases con corchetes) cuando exista un token o un
step de escala equivalente. Es la regla que más se violaba; un guardrail la
vigila (ver abajo). Tabla de migración canónica:

| Arbitrario | Canónico |
|---|---|
| `text-[12px]` / `[12.5–13px]` / `[16px]` / `[18px]` / `[20–22px]` | `text-xs` / `text-sm` / `text-base` / `text-lg` / `text-xl` |
| `text-[9–11px]` | `text-xxs` (o `text-xs`) |
| `leading-[1.6]` / `[0.98]` | `leading-relaxed` / `leading-none` (step más cercano) |
| `tracking-[0.14em]` / `[0.2em]` (uppercase) | `tracking-caps` / `tracking-eyebrow` |
| `text-[var(--ink-3)]` / `[var(--ink-2)]` | `text-ink-mute` / `text-ink-soft` |
| `bg-[var(--card)]` / `bg-[var(--card)]/95` | `bg-card` / `bg-card/95` |
| `bg-[oklch(...)]` / `text-[oklch(...)]` literal | token semántico en `@theme` + opacity modifier (`bg-danger/10`, `bg-black/15`) |
| `rounded-[3px]` / `[6px]` / `[10px]` / `[14px]` / `[20px]` | `rounded-xs` / `sm` / `md` / `lg` / `xl` |
| `shadow-[0_..._oklch(...)]` | `shadow-sm` / `shadow-md` / `shadow-lg` |
| `gap-[2px]` / `py-[3px]` / `top-[8px]` | escala 4px: `gap-0.5` / `py-1` / `top-2` |
| `w-[Npx]` / `h-[Npx]` (size/spacing) | paso **entero** de escala más cercano (`size-3`, `w-12`), no cuarto-de-paso `2.75`/`3.25`; usar `size-*` cuando `h == w` |

### Arbitrarios legítimos (permitidos)

Solo cuando el valor es **genuinamente dinámico/responsivo** y no hay token:
`calc()`, `min()`/`max()`/`clamp()`, unidades de viewport/contenedor
(`vh/vw/svh/dvh/fr/ch`), grid templates (`grid-cols-[1fr_auto]`), selectores de
variante (`data-[state=open]:`, `[&_svg]:size-4`). El guardrail los ignora
automáticamente.

### Guardrail

`scripts/lint-tailwind-arbitrary.mjs` (corre en `pnpm lint`, Node puro sin
`pnpm install`) falla si aparece un arbitrary value **nuevo** fuera del baseline.

**Allowlist por categoría** (no se flaggean nunca — no son migrables a token/escala):
valores dinámicos (`calc/min/max/clamp`, `vh/vw/ch/fr`), selectores de variante
(`data-[..]:`, `[&_..]`), arbitrary properties sin utility (`[transform:..]`,
`[writing-mode:..]`, `[field-sizing:..]`, `[text-shadow:..]`, `[filter:..]`,
`[mask:..]`, `[-webkit-..]` — **`color`/`background`/`font-style` NO**, esos sí
tienen utility: `text-*`/`bg-*`/`italic`),
motion sin group-utility (`transition-[..]`, `animate-[..]`, `duration-[var(--dur-*)]`,
`zoom-/slide-`), `grid-cols/rows-[..]`, `columns-[..]`, `content-[..]`, `z-[N]`,
`deg/%/em` puros y `oklch(from …)`. Objetos/arrays JS y `*.stories.tsx` también
se ignoran.

El **baseline** (`scripts/tailwind-arbitrary-baseline.json`) pinea por
`(archivo, token)` los **legítimos irreducibles** que quedan (sombras bespoke
1-off, colores oklch de un solo uso, hairlines `1–1.5px`, odd-px puntuales);
`components/ui/*` (shadcn) está excluido. **El objetivo NO es baseline = 0**, sino
frenar todo arbitrario *nuevo* migrable: tokenizar las ~50 sombras/colores 1-off o
snapear odd-px a quarter-steps sería over-engineering. Se achica con
`pnpm lint:tw:update` cuando una migración real reduce el irreducible.

## Primitives propias (`components/primitives/`)

| Primitive | Tipo | Cuándo usarla |
|---|---|---|
| `Field` (compound) | Form | Todo input con label + description + error. Cablea aria-* solo. |
| `FormRow` | Layout | Agrupar 1-3 fields en grid responsive. |
| `SectionHeader` (compound) | Layout | Title + description + actions a la derecha de una sección. |
| `PageShell` | Layout | Wrapper de página con max-width, padding, slots de header/breadcrumbs. |
| `EmptyState` (compound) | Feedback | Lista/sección vacía con icon + title + description + CTA. |
| `LoadingState` | Feedback | Estado de carga (shell de EmptyState + `Spinner` + fases). |
| `ErrorState` | Feedback | Estado de error (ícono triangular danger + title + description + acciones). |
| `Tag` | Display | Badge con tone semántico (info/success/warning/danger/neutral/**solid**) + `shape="pill"`. Reemplaza al Badge shadcn. |
| `ConfirmDialog` + `useConfirm` | Feedback | Confirmación imperativa singleton (montada en `AppProviders`). |
| `UnsavedChangesGuard` + `useUnsavedChanges` | Navigation | Bloquear navegación con cambios pendientes (usa `useBlocker` + `useConfirm`). |

### Primitives shadcn instaladas

Bajo `components/ui/`. **No editar a mano** — el CLI las regenera. Si necesitás extender, hacelo en `components/primitives/` componiendo sobre la primitive shadcn.

`alert`, `alert-dialog`, `accordion`, `avatar`, `badge`, `breadcrumb`, `button`, `calendar`, `card`, `carousel`, `chart`, `checkbox`, `command`, `context-menu`, `dialog`, `drawer`, `dropdown-menu`, `form`, `hover-card`, `input`, `label`, `pagination`, `popover`, `progress`, `radio-group`, `scroll-area`, `select`, `separator`, `sheet`, `sidebar`, `skeleton`, `switch`, `table`, `tabs`, `textarea`, `toggle`, `toggle-group`, `tooltip`.

**Adiciones editoriales hand-authored** (no las regenera el CLI): `meter` (segmentos de rúbrica/atributos, reemplaza el BEM `.gauge`), `chip` (pill toggle interactivo sobre Radix Toggle). Además `input` pasó a CVA con variantes `box` (default) y `line` (sin caja, borde inferior); `alert` sumó variants `info`/`warning`.

## Convenciones (no negociables)

### 1. Variantes explícitas > booleans

```tsx
// MAL
<Tag isSuccess isPrimary />

// BIEN
<Tag tone="success" />
```

Skill: [`vercel-composition-patterns/architecture-avoid-boolean-props`].

### 2. CVA para variants

Consistente con `components/ui/*` de shadcn. No mezclar con `tailwind-variants`. Exportar `xxxVariants` solo si hace falta consumirlo afuera (ej: `buttonVariants` para asChild).

### 3. Compound components con context

Cuando un componente tiene 3+ subcomponentes que comparten estado/meta (Field, EmptyState, SectionHeader, ConfirmDialog), usar `createContext<T | null>(null)` + `use(Context)` y un guard que tira si se monta fuera del Root.

Interfaz del context: `{ state, actions, meta }` (skill `state-context-interface`).

### 4. Children > render-props

```tsx
// MAL
<Section renderHeader={() => <h1>Hola</h1>} renderActions={() => <Button/>} />

// BIEN
<SectionHeader.Root>
  <SectionHeader.Title>Hola</SectionHeader.Title>
  <SectionHeader.Actions><Button/></SectionHeader.Actions>
</SectionHeader.Root>
```

### 5. React 19 nativo

- `ref` es un prop normal — nada de `forwardRef`.
- `use(Context)` en vez de `useContext(Context)`.
- `cloneElement` solo para componentes utility (Field.Control inyectando aria-*).

### 6. Cero hardcoding

- Colores: siempre token (`bg-accent`, `text-danger/80`). Nunca hex ni `oklch()` inline.
- Texto: siempre `t("namespace.key")`. Nunca string hardcoded en JSX.
- Estilos: nunca `style={{...}}` (excepto gradients dinámicos basados en props, con comentario justificando).
- Clases: siempre `cn(...)`; nunca template string crudo.

### 7. Comentarios

Separadores box-drawing (`// ──` banner MAYÚS, `// ── Etiqueta ──` divisor a col 80), JSDoc para exports/props no obvias, comentarios WHY-only, `{/* etiqueta breve */}` en JSX.

## Cuándo crear primitive vs componente page-specific

| Crear primitive en `components/primitives/` | Crear page-specific en `pages/X/parts/` |
|---|---|
| Va a usarse en 2+ páginas/contextos | Solo lo usa una página |
| API genérica (no tiene lógica de dominio) | Acopla con lógica de la feature |
| Tiene story Storybook | Sin story (se prueba en E2E de la page) |
| Está documentado acá | Vive con la page |

Cuando dudes, empezá page-specific. Promovés a primitive cuando aparece el segundo consumer.

## Capa de CSS global (`index.css`)

`frontend/src/index.css` tiene **~3.6k líneas y ~181 selectores top-level**. No todo es "excepción puntual": una parte sustancial de la identidad del producto vive acá, fuera de utilities/primitives. Esta sección es el inventario honesto de qué hay y por qué. **Los rangos de línea son aproximados** (se corren con cada edición) — usá el nombre de clase para grepear.

La capa se divide en tres buckets. El bucket A es foundation legítima. Los buckets B y C son los que conviene mirar con criterio antes de tocar o ampliar.

### A. Foundation / utilities globales (correcto que sean globales)

| Bloque | Líneas | Qué es |
|---|---|---|
| `:root`, `html[data-theme="dark"]` | ~144, ~243 | Tokens shadcn (light) y overrides de dark. **Fuente de verdad de los tokens.** |
| `.theme-transitioning`, `::view-transition-*` | ~291–316 | Cross-fade del theme swap (inhibido por `prefers-reduced-motion`). |
| `html,body`, `body::before`, reset `*` | ~317–414 | Base typográfica, textura de papel, focus reset. |
| `@media print`, `@media (prefers-reduced-motion)` | varios | Print styles + kill-switch de animaciones. |
| `.skip-link` | ~348 | A11y: salto al contenido. |
| `.tnum` | ~483 | Utility de `font-variant-numeric: tabular-nums`. |
| `.skeleton` + `skeleton-shimmer` | ~499 | Loading skeleton + keyframe. |
| `.app-overlay-enter`, `.app-modal-enter`, `appFadeIn`/`appModalIn` | ~769–800 | Utilities de entrada para overlays/modales. |
| `.story-paragraph`, `.bg-auth-overlay` | ~725, ~492 | Helpers chicos de tipografía/overlay. |

### B. Dirección de arte editorial (deliberado — CSS justificado)

Layouts con `::before`/`::after`, SVG inline, posicionamiento fino, keyframes a medida. Migrar a utilities perdería legibilidad y no aporta. **Mantener como CSS global con prefijo BEM.**

| Familia | Líneas | Consumer | Por qué CSS |
|---|---|---|---|
| `.app-mark*` (+ `appmark-sway/write/ink`) | ~529–635 | Logo (quill animado) | SVG + 3 keyframes coordinados. |
| `.specimen*` | ~825–1027 | `Home` "Ejemplo de salida" | Card editorial: drop-cap (`::first-letter`), stamp, layout fino. |
| `.instrument*`, `.gauge*` | ~801–1104 | `Home` rúbrica / scorecard | Meters segmentados (pills) + filas de criterio. |
| `.pipeline*` | ~1105–1206 | `Home` "Cómo funciona" | SVG arrows inline + posición absoluta entre steps. |
| `.docs-cta*` | ~1207–1274 | `Home` CTA docs | Hover micro-interaction con `::before` + transform. |
| `.home-filler*` | ~2630–2719 | `Home` fillers | Layout editorial de las dos columnas filler. |
| `.desk-lamp*`, `.book-pile*`, `.book-pile-scene`, `.shelf-mini*` | ~2720–3035 | `Home` ilustraciones | Escenas decorativas (lámpara, pila/estante de libros). |
| `.note-stack`, `.note-card*` | ~3088–3431 | Subrayados (`Evaluación`) + Home | Sticky-notes tipo papel (rotación, tape, colores, dark overrides). |
| `.storybook-*`, `.html-flipbook*` (+ `stamp-in`) | ~2290–2454 | Vista lectura / flipbook | Tapa de libro 3D, lomos, animación de sello. |

### C. UI de página estructurada (candidatos a promover a primitives)

Esto **no** es arte editorial: es UI de formulario/página con estados (`[aria-pressed]`, `[data-state]`). Funciona, pero es lo que más ganaría migrando a primitives + utilities (testeable, reusable, consistente con el resto del DS). Tratar como **deuda dirigida**, no como patrón a imitar.

| Familia | Líneas | Consumer | Nota |
|---|---|---|---|
| `.app-nav*`, `.app-top*` | ~636–724 | `layout/Navbar` + header | Chrome de navegación. |
| `.req-layout/-aside/-main/-foot/-head`, `.req-steps*`, `.aside-progress`, `.order-stamp` | ~1275–1464, ~2111–2228 | `Requerimiento` (`FormAside`, shell) | Grid + sidebar + footer del form. La sidebar es `display:none` < 1024px. |
| `.rsection`, `.rfield`, `.strat-grid/-card*` | ~1487–1654 | `Requerimiento` secciones | Wrappers de sección y selector de estrategia. |
| `.pc-*` (`-card/-head/-handle/-name/-role/-star/-del/-attrs/-attr`) | ~1655–1862 | `CharactersStep` | Cards de personaje + meters de atributos. El nombre es un `input` que no parece editable. |
| `.aoi-grid`, `.aoi-card*` | ~1863–1918 | `AoisStep` | Grilla de ejes (toggle buttons). |
| `.preview-*`, `.stat-strip` | ~1919–2110 | `PreviewPanel` | Resumen "Vista del pedido". |
| `.ext-chip*` | ~2229–2269 | Chips de export/extras | Toggle chips. |
| `.mygen-*` | ~717–755 | `MisGeneraciones` | Lista/card de biblioteca. |
| `.acceso-*` | ~3036–3087 | `Acceso` (login) | Shell + panel izquierdo. |
| `.cmdk-*` | ~2538–2629 | `CommandPalette` | Overlay + input del command palette. |
| `.user-heatmap*` | ~3558+ | Admin | Heatmap de actividad (+ dark overrides). |

### Regla de decisión

- **Antes de crear una clase global nueva:** ¿es arte editorial (bucket B) o UI estructurada (bucket C)? Si es C, preferí primitive/utilities salvo que haya una razón fuerte.
- **Bucket B**: si un bloque que vivía solo en una página gana un segundo consumer, promovelo a CSS Module co-ubicado o a primitive.
- **Bucket C**: cualquier PR que toque una de estas familias es una oportunidad de migrar **esa** familia a primitive (incrementalmente, no big-bang). No ampliar estas familias con clases nuevas si se puede resolver con un primitive existente.

## Skills consultadas

- [`vercel-composition-patterns`] — boolean-props, compound components, context interface, children-over-render-props, React 19 refs/use().
- [`tailwind-design-system`] — CSS-first config, OKLCH tokens, opacity modifiers, CVA patterns.
- [`tailwind-css-patterns`] — responsive grids, accessibility (focus-visible rings, aria-*), reusable layout patterns.
- [`vercel-react-best-practices`] — composición default en todo PR de FE.

## Cómo navegar el DS

- **Storybook**: `pnpm storybook` (puerto 6006). Cubre cada primitive shadcn + cada primitive propia. Es el catálogo visual canónico.
- **Tokens**: `frontend/src/index.css` (`@theme` block).
- **Composición ejemplos**: este doc + stories.

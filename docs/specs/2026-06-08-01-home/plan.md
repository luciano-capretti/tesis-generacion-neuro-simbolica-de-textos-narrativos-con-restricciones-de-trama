# Plan: Rediseño v2 · Fase 1 — Home + Navbar

> Plan técnico para `./spec.md`. Consume la fundación del #131 (tokens + `Meter`/
> `Chip`/estados + campos). Referencia: `audit/design_handoff_tesis/pantallas/01-home.md`,
> `06-componentes.md` §Navbar, `prototipos/01-Home.html`.

## Inventario verificado (grep) — qué se toca y qué BEM es retirable

| Área | Componente(s) | BEM actual | ¿Exclusivo? | Acción |
|---|---|---|---|---|
| Navbar (shell, **todas las pantallas**) | `layout/Header.tsx`, `Navbar.tsx`, `Brand.tsx`, `UserMenu.tsx` | `app-top*`, `app-nav*` | Sí (solo el navbar los usa) | Restilar a Tailwind → **retirar BEM** |
| Toggle de tema | `components/ThemeToggle.tsx` (+ `ThemeContext`) | — | — | **Reusar**; verificar look ◐ |
| Specimen | `components/PreviewCard.tsx` (**solo lo usa `Home.tsx`**) | `specimen*`, `instrument*`, `gauge*` | Sí (PreviewCard Home-only) | Rúbrica → `<Meter>`, resto → Tailwind → **retirar BEM** |
| Flow-picker | `components/FlowCard.tsx` | (revisar en impl) | Home-only | Restilar |
| Stats personales | `components/home/HomeStats.tsx` | Tailwind (con arbitrary) | Home-only | 4 cards → tira `divide-x`; ocultar racha si 0; arbitrary→escala |
| Pipeline | `Home.tsx` (`PipelineArrowHorizontal` inline) | `pipeline*` | Home-only | → Tailwind → **retirar BEM** |
| Docs CTA (pie) | `Home.tsx` | `docs-cta*` | Home-only | **Eliminar** (componente + BEM + i18n) |
| Decoraciones | `home/HomeFillers.tsx`, `DeskLamp.tsx` | (propio) | Home-only | **Preservar** (token/clip) |

**Hallazgo (bug pre-existente):** `PreviewCard.GaugeTicks` arma la clase sin espacios
(`` `gauge__tick${filled?"on":""}` `` → `"gauge__tickon"`), así que `.gauge__tick.on`
**nunca matchea** y la rúbrica del specimen se ve vacía. La migración a `<Meter>` lo
**corrige de raíz** (no hay que arreglar el BEM que se va a borrar).

**Acceso NO se toca:** usa su propia clase `acceso-specimen` + paleta `acceso-*`
(otro componente, no `PreviewCard`).

## Componentes y orden de implementación

Los componentes son mayormente independientes. La **retirada de BEM de `index.css`
va al final** (cuando ningún componente usa ya esas clases). El navbar es lo más
sensible (afecta todas las pantallas) → unidad propia con smoke cross-page.

```
1. PreviewCard → Meter + Tailwind           (Home-local; base del specimen)
2. Home.tsx                                  (hero, flow-picker, pipeline, sacar docs-cta, repuntar "Ver ejemplo")
3. FlowCard                                  (restyle card radio)
4. HomeStats                                 (4 cards → tira divide-x; racha condicional; arbitrary→escala)
5. Navbar shell (Header/Navbar/Brand/UserMenu + ThemeToggle)   ← afecta todo
6. i18n: quitar keys home.docsCta.* (es+en)
7. index.css: retirar BEM exclusivo ya sin consumidor
8. Decoraciones: ajuste de token/clip si hace falta
9. Stories de verificación + smoke (Home + 1–2 pantallas) + notas.md
```

### Paso 1 — `PreviewCard` (specimen)
- Reemplazar `GaugeTicks` por `<Meter value={c.value} max={max} size="sm" label={...} />`
  (track lleno `ink`, pico `accent` — ya lo hace el primitive).
- Migrar `specimen*`/`instrument*` a Tailwind/tokens (`bg-surface`, `border-ink`,
  título Fraunces, excerpt Source Serif con drop cap terracota, score/foot mono).
- Mantener la API de props (no cambia el call-site de Home). Las `specimen-note*`
  (notas manuscritas) son decoración → preservar look con tokens.
- **Checkpoint:** specimen renderiza con Meters en claro/oscuro; drop cap OK.

### Paso 2 — `Home.tsx`
- **Sacar el bloque `docs-cta`** (el `<Link className="docs-cta">…</Link>` final).
- **Repuntar "Ver ejemplo"**: de `/documentacion` al specimen (scroll suave al
  `<aside>` del specimen, ej. `href="#home-specimen"` + `id` en el aside, o handler
  de scroll). Mantener como `Button variant="ghost"` secundario.
- **Pipeline**: migrar `pipeline*` BEM a Tailwind (números romanos/ordinales Fraunces
  italic, separador `↝`/flecha manuscrita preservada). `PipelineArrowHorizontal` se
  mantiene (usa `currentColor`); solo cambia el contenedor.
- Limpiar arbitrary con escala equivalente; **mantener** los legítimos (hero
  `text-[clamp(...)]`, `max-w-[14ch]`, `tracking-[-0.028em]`, `leading-[0.92]`).
- Verificar flow-picker `role="radiogroup"`/`aria-checked` (ya está) y el CTA primario.

### Paso 3 — `FlowCard`
- Leer e implementar el look del handoff: card radio, activa = borde `ink` + barra
  lateral `accent` (3px → `border-l-4`) + "Empezar →" embebido. `aria-checked`.

### Paso 4 — `HomeStats` (stats **personales**, no la banda general del prototipo)
- Fusionar las 4 cards (`Kpi`) en una **tira editorial** `divide-x divide-line`
  (número Fraunces `text-2xl` + label mono `text-xxs` uppercase), sin cajas.
- **Ocultar la racha cuando es 0** (hoy se muestra siempre): drop del KPI streak si
  `current_streak === 0`.
- Arbitrary→escala: `text-[10px]`/`text-[11px]` → `text-xxs` (**violan el piso 12px**),
  `rounded-[10px]`→`rounded-md`, `text-[12px]`→`text-xs`. Mantener `text-[clamp(...)]`.

### Paso 5 — Navbar shell (sensible: afecta TODAS las pantallas)
- `Header.tsx`: grid `auto 1fr auto`; limpiar arbitrary (`bg-[var(--paper)]/92`,
  `shadow-[…]`, `border-[var(--ink)]`) a tokens/escala donde haya equivalente.
- `Navbar.tsx`: tabs mono uppercase, activa = fondo `ink` + `aria-current` (ya setea
  `aria-current`); migrar `app-nav` a Tailwind. Menú mobile (stacked) preservado.
- `Brand.tsx`: logo SVG + "Taller *de cuentos*" Fraunces (em accent).
- `UserMenu.tsx`: avatar + `ThemeToggle` (reuso). Verificar que `ThemeToggle` matchee
  el look ◐ del prototipo; ajustar solo estilo si difiere (no la lógica/persistencia).
- **Checkpoint:** smoke de Home + 1–2 pantallas más (ej. `/requerimiento`, `/admin`)
  en claro/oscuro — el navbar no las rompe.

### Paso 6 — i18n
- Quitar `home.docsCta.*` de `locales/es.json` y `en.json`. No tocar otras keys.

### Paso 7 — Retirar BEM de `index.css`
Una vez que ningún componente los usa, borrar los bloques (rangos aprox., confirmar
en impl): `app-nav` (~644–673), `app-top*` (~675–712), `gauge*` (~801–819),
`instrument*` (~820–832), `specimen*` (~833–1011 + `specimen--stamp` ~2458),
`pipeline*` (~1113–1213), `docs-cta*` (~1215–1280).
- **Verificar con grep** que cada clase quedó sin referencias antes de borrar.

### Paso 8 — Decoraciones
- `HomeFillers`/`DeskLamp`: solo ajuste de token/clipping si el rediseño lo pide
  (el handoff defiende la ilustración; el fix es de clipping tras el navbar, no
  rediseño). `prefers-reduced-motion` respetado.

### Paso 9 — Stories + verificación
- Stories: `Navbar` (claro/oscuro, tab activa, menú mobile), `FlowCard`
  (selec/no), `PreviewCard` (con Meters), `HomeStats` (con/sin racha) vs `01-Home.html`.
- `pnpm build` limpio + 17+ story tests verdes + smoke de Home y 1–2 pantallas.

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Navbar compartido rompe otras pantallas | Unidad propia (Paso 5) + smoke explícito de 2 pantallas no-Home; restyle token-driven sin cambiar estructura del shell |
| Borrar un BEM que sí use otra pantalla | Antes de cada borrado (Paso 7), `grep` de la clase en todo `src/`; si aparece fuera de lo migrado, NO borrar y documentar |
| "Ver ejemplo" → scroll: a11y del anchor | Usar `<a href="#id">` o handler con foco gestionado; respetar `prefers-reduced-motion` en el scroll |
| Romper el menú mobile / sticky scroll del Header | Preservar la lógica (`useIsScrolled`, `menuOpen`); solo migrar clases |
| Migrar PreviewCard altera el call-site | Mantener la interfaz `PreviewCardProps` intacta |

## Paralelizable vs secuencial

- **Secuencial:** Paso 7 (retirar BEM) después de 1–5; Paso 9 (verificación) al final.
- **Paralelo:** Pasos 1–5 son archivos independientes; i18n (6) junto con el Paso 2.

## Checkpoints de verificación

1. Tras Paso 1: specimen con Meters OK (claro/oscuro).
2. Tras Paso 5: smoke Home + 2 pantallas (navbar no rompe nada).
3. Tras Paso 7: `grep` confirma 0 referencias a los BEM borrados; `pnpm build` limpio.
4. Final: paridad razonable vs `01-Home.html` en ambos temas; story tests verdes.

## Fuera de alcance

- Requerimiento y demás pantallas (sus PRs).
- `acceso-specimen` y la paleta `acceso-*` (es de Acceso, no se toca).
- El tab "Documentación" del navbar y la ruta `/documentacion` (se mantienen).
- Modificar primitives de la fundación (si algo queda corto, se pregunta antes).
- Backend.

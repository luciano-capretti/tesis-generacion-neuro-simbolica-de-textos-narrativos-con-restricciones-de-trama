# Spec: Rediseño v2 · Fase 0 — Fundación (tokens + sistema base)

> Primer PR del stack `feat/rediseno-v2`. Establece la base que **todas** las
> pantallas siguientes consumen. No rediseña ninguna pantalla.
> Handoff de referencia: `audit/design_handoff_tesis/` (`design-tokens.md`,
> `pantallas/06-componentes.md`, `prototipos/tokens.css`, `prototipos/06-Componentes.html`).

## Objetivo

Llevar el sistema visual del handoff (claude design, Fase 2) al codebase real
como **capa de fundación reutilizable**, sin tocar todavía las pantallas. Al
terminar, cualquier PR de pantalla siguiente puede construirse consumiendo
tokens y primitives ya alineados con los prototipos, en claro **y** oscuro.

Concretamente, este PR:

1. **Reconcilia los design tokens** de `index.css` con los valores del handoff
   (color OKLCH, escala tipográfica, espaciado 4/8, radios, sombras, motion),
   manteniendo la **estructura y los nombres de token actuales** (`--color-*`,
   `@theme` de Tailwind v4) y el mecanismo de theming vigente (`data-theme="dark"`
   en `<html>`, clave `localStorage['tesis:theme']`).
2. **Reconcilia / completa los primitives compartidos** (`components/ui/`) para
   que matcheen `06-componentes.md`: Button, campos (Input/Textarea/Select),
   Chip, Meter, Badge, Alert, estados vacío/loading/error y Navbar.
3. **Documenta** el resultado en `DESIGN.md` y deja Stories de Storybook que
   sirvan de verificación visual contra `06-Componentes.html`.

**No** migra el BEM de ninguna pantalla (eso es trabajo de cada PR de pantalla).
Las páginas siguen renderizando con sus clases globales actuales hasta su propio PR.

### Usuario / éxito

El "usuario" de esta fase es el propio desarrollo: las pantallas siguientes deben
poder usar `<Meter>`, `<Chip>`, `<Button variant="accent">`, etc. sin volver a
pelear tokens ni recrear componentes. Éxito = paridad visual de los primitives
con el HTML de referencia en ambos temas, sin regresión en las pantallas actuales.

## Supuestos

1. **Alcance = SOLO tokens + sistema base.** Ninguna pantalla se rediseña en este PR.
2. **Se mantienen los nombres de token actuales del build** (`--color-bg`,
   `--color-ink`, `--color-accent`, …) y el `@theme` de Tailwind v4. Del handoff
   se adoptan los **valores**, no su naming (`--paper`/`--ink` son nombres internos
   de la referencia). Esto evita renombrar consumidores y el bridge de shadcn.
3. **Los valores OKLCH del handoff son la fuente de verdad** para light y dark
   (incluye fixes de mi `INFORME.md`: `--text-xxs` 10.5→12, acento recalibrado en
   dark, ink-mute con más contraste). Se conserva `--accent-cool` y las paletas
   fijas existentes (`--color-acceso-*`) que el handoff no contempla.
4. **`localStorage['tesis:theme']` se mantiene** (el handoff propone `tdc-theme`;
   no se migra para no resetear la preferencia de usuarios existentes). El atributo
   `data-theme="dark"` ya coincide con el handoff.
5. **Reuso máximo de primitives existentes** (`button.tsx`, `input.tsx`,
   `textarea.tsx`, `select.tsx`, `alert.tsx`, `card.tsx`, `slider.tsx`,
   `progress.tsx`, `badge.tsx`…): se **restilan**, no se duplican. Solo se crean
   primitives nuevos para lo que hoy es exclusivamente BEM y no tiene equivalente:
   **Meter** (hoy `.gauge`) y **Chip** (hoy `.chip`), más los **estados**
   (Empty/Loading/Error) si no existen ya como componente.
6. **Las pantallas migran su propio BEM en su PR.** Los ~181 selectores globales
   de `index.css` se vacían pantalla por pantalla; `index.css` recién queda
   "limpio" al final del stack. En esta fase los selectores globales **no se tocan**
   salvo los puramente de tokens.
7. El backend casi seguro **no se toca** en esta fase. Si algo lo requiriera
   (improbable), se aplica buenas prácticas del repo y se levanta como pregunta.

## Stack

- **Frontend:** React 19 + Vite + TypeScript, Tailwind **v4 (CSS-first, `@theme`)**,
  shadcn `new-york`, CVA para variantes, compound components. Tokens OKLCH.
- **Fuentes:** Fraunces (display) · Source Serif 4 (lectura) · Geist (UI) ·
  Geist Mono (datos/labels). Ya cargadas en el build.
- **Theming:** `data-theme="dark"` en `<html>`, persistido en `localStorage['tesis:theme']`.
- **Storybook** para verificación visual de primitives.
- Backend (si llegara a tocarse): Python FastAPI + SQLAlchemy + PostgreSQL bajo `src/`.

## Comandos

```bash
# Levantar todo (desde la raíz)
docker compose up --build

# Typecheck FE (el que usa el Docker; más estricto que --noEmit)
cd frontend && pnpm build          # corre tsc -b + vite build
# o, sin build completo:
cd frontend && npx tsc -b

# Storybook (verificación visual de primitives)
cd frontend && pnpm storybook

# Lint/format backend (solo si se tocó .py)
docker compose exec web ruff check . && docker compose exec web ruff format .
```

## Estructura del proyecto

```
frontend/src/
  index.css                 ← @theme + tokens (light) + overrides dark. SE EDITA (tokens).
  components/ui/            ← primitives shadcn/CVA. SE RESTILAN + se agregan Meter/Chip.
    button.tsx  input.tsx  textarea.tsx  select.tsx  alert.tsx  card.tsx
    badge.tsx  slider.tsx  progress.tsx  ...
    meter.tsx               ← NUEVO (hoy BEM .gauge)
    chip.tsx                ← NUEVO (hoy BEM .chip) — evaluar reuso de toggle/toggle-group
    (empty-state / loading-state / error-state)  ← NUEVO si no existe equivalente
    *.stories.tsx           ← Stories de verificación
  DESIGN.md                 ← se actualiza con la nueva fundación
docs/specs/2026-06-08-00-fundacion/   ← spec.md + plan.md + tasks.md (este paquete)
audit/design_handoff_tesis/           ← referencia (NO se importa desde código)
```

## Estilo de código

- **Primitives:** patrón CVA + `cn()`, igual que `button.tsx`. Variantes solо "look"
  (color/tipografía/sombra/hover); la geometría puntual va por `className` en el uso.
- **Tailwind v4:** clases de utilidad sobre tokens (`bg-surface`, `text-ink-soft`,
  `border-line`); **clases de escala** (`text-sm`, no `text-[13px]`). Nada de
  arbitrary values cuando hay token/escala.
- **a11y desde el primer draft:** `:focus-visible` (ring 2px accent + offset),
  hit targets ≥44px, contraste AA, `prefers-reduced-motion` respetado.
- **i18n:** todo texto user-facing con `t()` (es+en); solo las `*.stories.tsx`
  pueden hardcodear.
- **Botón nativo prohibido:** siempre el primitive `Button` (`type="button"` explícito).
- Comentarios solo cuando el *porqué* no es obvio.

Ejemplo (forma de un primitive nuevo, estilo del repo):

```tsx
const meterVariants = cva("flex items-center gap-[2px]", {
  variants: { size: { sm: "h-2", md: "h-3" } },
  defaultVariants: { size: "md" },
});

// segmento vacío = line · lleno = ink · pico (último lleno) = accent + más alto
```

## Estrategia de testing

- **Verificación visual:** Storybook por primitive (default · hover · focus ·
  disabled · loading · error), comparado contra `06-Componentes.html` en **claro y
  oscuro**. Es la verificación principal de esta fase (es trabajo de UI).
- **Typecheck/build:** `pnpm build` (= `tsc -b` + vite) limpio antes de commit.
- **Sin regresión de pantallas:** abrir un par de pantallas reales (Home,
  Requerimiento, Evaluación) en claro/oscuro y confirmar que no rompió nada — como
  los primitives cambian de estilo, puede haber micro-shifts; se documentan, no se
  arreglan acá (cada pantalla se rehace en su PR).
- Tests unitarios de FE no aplican a tokens/estilos. Si un primitive nuevo tiene
  lógica (ej. Meter clickeable que setea valor), se cubre con una Story interactiva.
- Backend: sin cambios → sin tests nuevos.

## Límites

- **Siempre:** reusar primitives existentes antes de crear; tokens/escala TW (no
  arbitrary values); a11y y dark mode en cada primitive; `pnpm build` limpio antes
  de commit; texto user-facing con `t()`.
- **Preguntar primero:** renombrar tokens existentes; tocar selectores globales de
  `index.css` que no sean de tokens; agregar dependencias; cualquier cambio de backend;
  borrar un componente UI ya implementado.
- **Nunca:** romper el dark mode; introducir `<button>` nativo; bajar `--text-xxs`
  de 12px; tocar la DB; rediseñar una pantalla en este PR; co-author trailer en commits.

## Criterios de éxito

1. `index.css` tiene los tokens (light + dark) con los **valores del handoff**,
   manteniendo nombres `--color-*` y el `@theme` de Tailwind v4; `--text-xxs` = 12px.
2. Existe un primitive para cada ítem de `06-componentes.md`: Button, Input/Textarea/
   Select (incl. variante "línea"), Chip, Meter, Badge, Alert, Empty/Loading/Error,
   Navbar — todos reusando lo existente cuando lo hay.
3. Cada primitive tiene Story que matchea su contraparte de `06-Componentes.html`
   en **claro y oscuro** (revisión visual lado a lado).
4. Todos los primitives pasan a11y básica: `:focus-visible` visible, hit target
   ≥44px donde aplica, contraste AA en ambos temas, `prefers-reduced-motion`.
5. `cd frontend && pnpm build` pasa limpio (tsc -b + vite).
6. Las pantallas actuales siguen funcionando (sin pantalla blanca ni crash); los
   micro-shifts visuales por el restyle de primitives quedan anotados en `notas.md`.
7. `DESIGN.md` actualizado describiendo la fundación y el inventario de primitives.

## Preguntas abiertas

1. **Naming de tokens:** el spec asume mantener `--color-bg`/`--color-ink` y solo
   actualizar valores (mínima invasión, máximo reuso). ¿OK, o preferís adoptar el
   naming del handoff (`--paper`/`--ink`) aunque implique tocar el bridge shadcn y
   todos los consumidores? **(recomiendo mantener los actuales)**.
2. **Chip:** ¿lo construimos sobre el primitive `Toggle`/`ToggleGroup` existente
   (reuso) o como primitive `Chip` propio? Se resuelve en PLAN según cómo lo usan
   hoy los `.chip` del BEM.
3. **Estados Empty/Loading/Error:** verificar en PLAN si ya existe un componente
   reutilizable; si existe, se restila; si no, se crea.
4. **Alcance de "Navbar" en esta fase:** ¿restilamos el `app-nav` actual como
   primitive compartido ahora, o lo dejamos para el PR de Home (que es quien más lo
   ejercita)? Tentativa: dejar el primitive listo acá, integrarlo en cada pantalla
   en su PR.

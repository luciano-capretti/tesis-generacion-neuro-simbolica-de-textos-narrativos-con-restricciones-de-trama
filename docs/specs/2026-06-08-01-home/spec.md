# Spec: Rediseño v2 · Fase 1 — Home + Navbar

> Segundo PR del stack `feat/rediseno-v2`. Rama `feat/rediseno-v2/01-home`, sale
> del umbrella `design/audit-home-requerimiento` y mergea de vuelta ahí (no a `main`).
> Consume la **fundación** del PR #131 (tokens reconciliados + primitives
> `Meter`/`Chip`/`LoadingState`/`ErrorState` + campos editoriales).
> Handoff de referencia: `audit/design_handoff_tesis/` (`pantallas/01-home.md`,
> `pantallas/06-componentes.md` §Navbar, `prototipos/01-Home.html`).

## Objetivo

Rediseñar la pantalla **Home** (`/`) y el **Navbar compartido** (diferido
explícitamente de la fase 0) al sistema visual del handoff, migrando su CSS BEM
global a Tailwind/primitives tokenizados y **vaciando de `index.css` los
selectores exclusivos de Home/Navbar**.

Al terminar, la Home renderiza con primitives de la fundación (el specimen usa
`<Meter>` para la rúbrica, los botones/tags/tokens ya alineados), el Navbar queda
restilado para todo el stack, y `index.css` pierde los bloques BEM `app-nav`/
`app-top`/`specimen*`/`pipeline*`/`docs-cta*` (los que no comparten pantallas aún
sin migrar).

### Usuario / éxito

El usuario es quien entra a `/`: ve el hero con el flow-picker, un cuento de
ejemplo con su rúbrica evaluada, la tira de stats y el pipeline "cómo funciona".
Éxito = paridad visual con `01-Home.html` en claro **y** oscuro, sin regresión
funcional (flows navegan, theme toggle persiste, stats condicionales), con el
Navbar compartido restilado y el BEM de Home retirado de `index.css`.

### Cambio de contenido pedido

- **Remover el CTA a Documentación del pie de la Home** (bloque `docs-cta` + su BEM
  + keys i18n `home.docsCta.*`). **Alcance acotado:** solo ese bloque de la Home; el
  tab "Documentación" del navbar y la ruta `/documentacion` **se mantienen**.
- **El botón secundario "Ver ejemplo" del hero se repunta al specimen/cuento de
  ejemplo** (hoy apunta a `/documentacion`), conservando el dual-CTA que pide el
  handoff. No se elimina.
- **El resto del contenido de la Home se mantiene igual** (hero, flow-picker,
  specimen, stats, pipeline, fillers/desk-lamp decorativos).

## Supuestos

1. **Alcance = Home (`/`) + Navbar compartido.** Requerimiento queda para el PR 02.
2. **Se consume la fundación del #131 sin volver a tocarla:** tokens, `Meter`,
   `Chip`, estados, campos. Si algo de la fundación quedara corto para la Home, se
   levanta como pregunta antes de modificar un primitive compartido.
3. **Decoraciones propias se preservan** (`HomeFillers` A/B, `DeskLamp`, flechas
   manuscritas del pipeline `PipelineArrowHorizontal`): mismo contenido, solo se
   ajustan tokens/clipping si hace falta (el handoff defiende la ilustración como
   firma; el fix es de clipping, no rediseño).
4. **El specimen (PreviewCard) migra su rúbrica al primitive `Meter`** (track lleno
   `ink`, pico `accent`), reemplazando el `GaugeTicks` BEM actual. **`PreviewCard` es
   Home-only** (único render: `Home.tsx`); migrarlo no afecta otras pantallas. El BEM
   `specimen*`/`instrument*`/`gauge*` (sus únicos consumidores) queda sin uso → se
   retira en este PR. (Acceso usa su propio `acceso-specimen`, otra clase, no se toca.)
5. **Stats:** una sola tira editorial con `divide-x` de `--line` (número Fraunces
   `text-2xl` + label mono uppercase `text-xxs`), sin cajas; la racha se muestra
   solo si > 0 (el componente `HomeStats` ya es condicional para users nuevos).
6. **Navbar** (`layout/Navbar.tsx` + `Header`/`Brand`/`UserMenu`): grid
   `auto 1fr auto` — brand (logo SVG + "Taller *de cuentos*" Fraunces) · tabs mono
   uppercase centradas (activa = fondo `ink`, `aria-current`) · derecha toggle de
   tema + avatar. Se **reusa** el toggle del navbar (`@/components/ThemeToggle`,
   dentro de `UserMenu.tsx`, + `ThemeContext`), no se crea uno nuevo. Persistencia
   en `localStorage['tesis:theme']` intacta.
7. **Migrar+borrar BEM:** se vacían de `index.css` los selectores **exclusivos** de
   Home/Navbar. Los selectores que comparten pantallas aún no migradas (Requerimiento,
   Evaluación, etc.) **no se tocan**; si un bloque resulta compartido, se restila el
   componente pero el selector global queda hasta el PR de esa pantalla (se documenta).
8. **i18n:** todo texto user-facing con `t()` (es+en). Se eliminan solo las keys de
   la sección Documentación removida; el resto se mantiene.
9. **Backend sin cambios.**

## Stack

- **Frontend:** React 19 + Vite + TypeScript, Tailwind **v4 (CSS-first, `@theme`)**,
  shadcn `new-york`, CVA, compound components, tokens OKLCH.
- **Routing:** `react-router-dom` (`Link`, `useNavigate`, `useLocation`).
- **i18n:** `react-i18next` (`t()`, `<Trans>`); locales en `src/locales/{es,en}.json`.
- **Fuentes:** Fraunces (display) · Source Serif 4 (lectura) · Geist (UI) · Geist Mono.
- **Theming:** `data-theme="dark"` en `<html>`, persistido en `localStorage['tesis:theme']`.
- **Storybook** para verificación visual de Navbar y componentes de Home.

## Comandos

```bash
# Levantar todo (desde la raíz) — rebuildea la imagen del frontend
docker compose up --build

# Typecheck/build FE (el que usa el Docker; más estricto que --noEmit)
cd frontend && pnpm build          # corre tsc -b + vite build

# Storybook (verificación visual)
cd frontend && pnpm storybook
```

## Estructura del proyecto

```
frontend/src/
  pages/Home.tsx                       ← orquesta la Home. SE EDITA (BEM → primitives, sacar docs CTA).
  components/
    FlowCard.tsx                       ← card radio del flow-picker. SE RESTILA.
    PreviewCard.tsx                    ← specimen card; rúbrica → <Meter>. SE EDITA.
    home/
      HomeStats.tsx                    ← tira de stats editorial. SE RESTILA/verifica.
      HomeFillers.tsx · DeskLamp.tsx   ← decoraciones. SE PRESERVAN (ajuste de token/clip).
    layout/
      Navbar.tsx · Header.tsx          ← navbar compartido. SE RESTILA (BEM app-nav/app-top → Tailwind).
      Brand.tsx · UserMenu.tsx         ← brand + avatar/menu. SE RESTILA.
    ui/animated-theme-toggler.tsx      ← toggle de tema. SE REUSA (no se crea otro).
  index.css                            ← SE EDITA: vaciar BEM exclusivo de Home/Navbar.
  locales/{es,en}.json                 ← SE EDITA: quitar keys home.docsCta.*.
docs/specs/2026-06-08-01-home/         ← spec.md + plan.md + tasks.md (este paquete).
audit/design_handoff_tesis/            ← referencia (NO se importa desde código).
```

## Estilo de código

- **Primitives/componentes:** patrón CVA + `cn()` igual que la fundación. Variantes
  solo "look"; la geometría puntual por `className` en el uso.
- **Tailwind v4:** clases de utilidad sobre tokens (`bg-surface`, `text-ink-soft`,
  `border-line`, `divide-line`) y **clases de escala** (`text-2xl`, no `text-[1.35rem]`;
  `border-l-4`, no `border-l-[3px]`). Nada de arbitrary values cuando hay token/escala.
- **Botón nativo prohibido:** siempre el primitive `Button` (`type="button"` explícito
  fuera de `<form>`).
- **a11y desde el primer draft:** `role="radiogroup"`/`aria-checked` en el flow-picker,
  `aria-current` en tabs del navbar, `:focus-visible` visible, contraste AA en ambos
  temas, `prefers-reduced-motion` en animaciones de las decoraciones.
- **i18n:** todo texto user-facing con `t()`/`<Trans>`; solo las `*.stories.tsx`
  pueden hardcodear.
- Comentarios solo cuando el *porqué* no es obvio.

Ejemplo (tira de stats, estilo del repo):

```tsx
<dl className="flex divide-x divide-line">
  {stats.map((s) => (
    <div key={s.label} className="flex flex-col px-6 first:pl-0">
      <dd className="font-display text-2xl text-ink">{s.value}</dd>
      <dt className="font-mono text-xxs uppercase tracking-wide text-ink-mute">{s.label}</dt>
    </div>
  ))}
</dl>
```

## Estrategia de testing

- **Verificación visual:** Storybook del Navbar (claro+oscuro, tab activa, menú
  mobile) y de los componentes de Home con estado (FlowCard seleccionado/no,
  PreviewCard con Meters, HomeStats con/sin racha), comparado contra `01-Home.html`.
- **Typecheck/build:** `cd frontend && pnpm build` (= `tsc -b` + vite) limpio antes de commit.
- **Sin regresión funcional:** smoke manual (Playwright) de la Home en claro/oscuro:
  flows navegan a `/requerimiento`, theme toggle alterna y persiste, stats se ocultan
  para user nuevo, no hay overflow/pantalla blanca. Como el Navbar es compartido,
  smoke rápido de 1–2 pantallas más para confirmar que el restyle no las rompió.
- **Tests existentes:** correr los que toquen (`ThemeContext.test.tsx`, cualquier test
  de Home/Navbar) y mantenerlos verdes; ajustar si un cambio estructural lo amerita.
- Backend: sin cambios → sin tests nuevos.

## Límites

- **Siempre:** reusar primitives de la fundación antes de crear; tokens/escala TW (no
  arbitrary values); a11y y dark mode en cada cambio; `pnpm build` limpio antes de
  commit; texto user-facing con `t()`; preservar el contenido existente de la Home
  (salvo la sección Documentación que se remueve).
- **Preguntar primero:** modificar un primitive compartido de la fundación; tocar
  selectores BEM de `index.css` que también usen pantallas no migradas; agregar
  dependencias; cualquier cambio de backend; quitar contenido de la Home más allá de
  la sección Documentación.
- **Nunca:** romper el dark mode ni la persistencia de tema; introducir `<button>`
  nativo; bajar `--text-xxs` de 12px; tocar la DB; rediseñar otra pantalla en este PR;
  trailer `Co-Authored-By` en commits.

## Criterios de éxito

1. La Home (`/`) renderiza con la estética del handoff en claro **y** oscuro, con
   paridad visual razonable contra `01-Home.html`.
2. El specimen card usa el primitive `Meter` para la rúbrica (lleno `ink`, pico `accent`).
3. La tira de stats es una sola banda editorial con `divide-x`; la racha solo aparece > 0.
4. El **Navbar compartido** queda restilado (grid `auto 1fr auto`, tabs `aria-current`,
   toggle de tema reusado + avatar) y funciona en todas las pantallas sin romperlas.
5. La sección CTA a Documentación está removida (componente + BEM `docs-cta` + keys i18n);
   el resto del contenido de la Home intacto.
6. Los selectores BEM **exclusivos** de Home/Navbar (`app-nav`, `app-top`, `specimen*`,
   `instrument*`, `gauge*`, `pipeline*`, `docs-cta*`) están retirados de `index.css`
   (únicos consumidores: la Home, el `PreviewCard` Home-only y los componentes del
   navbar). Si en PLAN apareciera un selector compartido, ese queda documentado.
7. Decoraciones (`HomeFillers`, `DeskLamp`, flechas del pipeline) preservadas, solo con
   ajuste de token/clipping; respetan `prefers-reduced-motion`.
8. a11y básica: `role="radiogroup"`/`aria-checked` en flows, `aria-current` en tabs,
   `:focus-visible`, contraste AA en ambos temas.
9. `cd frontend && pnpm build` limpio (tsc -b + vite); smoke de Home + 1–2 pantallas OK.
10. Micro-shifts del Navbar compartido sobre otras pantallas documentados en `notas.md`.

## Preguntas abiertas

1. ~~Link "Ver ejemplo" del hero~~ **Resuelto:** se mantiene como link secundario,
   **repuntado al specimen/cuento de ejemplo** (no a `/documentacion`).
2. ~~BEM compartido~~ **Resuelto** (grep): `PreviewCard` es Home-only (único render en
   `Home.tsx`); `specimen*`/`instrument*`/`gauge*` (sus únicos consumidores), `pipeline*`,
   `docs-cta*`, y `app-nav`/`app-top` (solo el navbar) son **retirables en este PR**.
   Acceso usa su propio `acceso-specimen` (otra clase, no se toca).
3. **Estilo del toggle de tema en el navbar:** ¿el `ThemeToggle` actual ya matchea el
   look (◐) del handoff, o se ajusta? Se resuelve mirando el prototipo en PLAN.

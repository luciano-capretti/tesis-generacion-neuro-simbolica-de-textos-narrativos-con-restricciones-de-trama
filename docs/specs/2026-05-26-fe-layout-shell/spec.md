# Spec: Componentización del layout del frontend (Header / Navbar / Footer / Shell)

## Objetivo

Refactor estructural del "chrome" (cromo) del frontend autenticado para que el
layout esté **bien componentizado e identificado**: un `Header`, un `Navbar`, un
`UserMenu` y un `Footer` como piezas claras, compuestas por un **layout shell**
único, en vez del estado actual donde:

- `AppTop.tsx` es un monolito de ~243 líneas que mezcla header + navbar +
  menú de usuario + theme toggle + menú mobile + lógica de scroll + config de nav.
- El footer real es `Colophon.tsx`, con nombre que no comunica que es el footer.
- El patrón `<PageShell><AppTop/>…</PageShell>` está **copiado a mano en las 8
  páginas autenticadas** (y repetido por cada estado loading/error/loaded dentro
  de varias de ellas → ~25 sitios de montaje del shell).

No es un rediseño: el resultado es **visualmente equivalente** al actual (se
permite *polish* menor de spacing/tokens/a11y si aparece). El footer reusa el
markup del `Colophon` actual (se lo componentiza y renombra); su spacing vertical
se afinó levemente durante IMPLEMENT a pedido del usuario (pt-6 pb-8 → pt-5, sin
pb-*), dentro del *polish* menor permitido.

### User stories / criterios de aceptación (alto nivel)

1. Como dev, abro `components/layout/` y veo `Header`, `Navbar`, `UserMenu`,
   `Footer` y `AppLayout` como archivos separados con responsabilidad única.
2. Las páginas autenticadas **no montan más** `PageShell`+`AppTop` a mano: el
   shell se monta una sola vez vía **layout route** de React Router; cada página
   retorna solo su contenido.
3. La UI renderizada es indistinguible de la actual (mismo header sticky, mismo
   nav, mismo dropdown de usuario, mismo footer/colofón, mismas transiciones de
   scroll).
4. No se rompe ninguna ruta, ni el menú mobile, ni el guard de auth/admin, ni el
   preload de rutas, ni los `useBlocker` de MisGeneraciones/Evaluacion.

## Stack

- React 18 + TypeScript + Vite (SPA en `frontend/`).
- React Router v6 **data router** (`createBrowserRouter` / `RouterProvider`) —
  necesario para `useBlocker`. El refactor del shell se apoya en **layout routes**
  (rutas con `element` y `children` que renderizan `<Outlet/>`).
- Tailwind (tokens editoriales: `--ink`, `--paper`, `border-line`, etc.) +
  algunas clases globales en `index.css` (`.app-top`, `.app-nav`,
  `.app-top__brand`, `.app-nav--stacked`).
- i18n con `react-i18next` (`t()`), keys en `frontend/src/locales/{es,en}.json`.
- Radix (`DropdownMenu`) para el menú de usuario; `lucide-react` para íconos.

## Comandos

```bash
# Type check (gate principal de este refactor — no hay backend tocado)
cd frontend && npx tsc --noEmit

# Dev / build
docker compose up            # levanta todo
cd frontend && npm run build # build de prod (verifica que compila)

# Verificación visual: levantar la app y comparar páginas autenticadas
# (/dashboard, /requerimiento, /evaluadores, /evaluacion, /mis-generaciones,
#  /documentacion, /admin*) contra el estado actual.
```

## Estructura del proyecto (propuesta — se detalla en PLAN)

```
frontend/src/
  components/
    layout/                  # NUEVO — hogar del chrome del shell
      AppLayout.tsx          # layout route: PageShell + Header + <Outlet/> + Footer
      Header.tsx             # <header> sticky: grid + scroll + compone Brand/Navbar/UserMenu
      Brand.tsx              # logo (AppMark) + título + toggle mobile
      Navbar.tsx             # <nav> con los NavItem
      UserMenu.tsx           # ThemeToggle + dropdown de usuario / login-registro
      Footer.tsx             # ex-Colophon (markup reusado, spacing afinado)
      useNavItems.ts         # config de nav + homeTo (extraído de AppTop)
      useIsScrolled.ts       # hook de scroll (extraído de AppTop)
      index.ts               # barrel
    AppTop.tsx               # SE ELIMINA (su contenido se reparte arriba)
    Colophon.tsx             # SE ELIMINA / migra a layout/Footer.tsx
    primitives/PageShell/    # se mantiene como contenedor de ancho (ver Límites)
  App.tsx                    # rutas: nest de las autenticadas bajo <AppLayout/>
```

## Estilo de código

- Componentes funcionales, props tipadas con `interface`. `cn()` desde `@/lib/cn`.
- Comentarios solo cuando el **porqué** no es obvio (ej: por qué el header cancela
  el padding de PageShell). No describir lo que el código ya dice.
- Texto user-facing siempre con `t()` (keys en `es`+`en`).
- Botones: primitive `Button` (nunca `<button>` nativo); `type="button"` explícito.
- Preservar los nombres de clase CSS globales (`app-top`, `app-nav`, etc.) al
  partir el monolito, para que los estilos de `index.css` sigan aplicando.

Ejemplo del estilo objetivo (composición del shell):

```tsx
// components/layout/AppLayout.tsx
export function AppLayout() {
  return (
    <PageShell>
      <Header />
      <Outlet />
    </PageShell>
  );
}
```

## Estrategia de testing

- **Gate primario**: `npx tsc --noEmit` limpio.
- **Build**: `npm run build` sin errores.
- **Verificación manual/visual** (la red de seguridad real de un refactor visual):
  recorrer cada ruta autenticada y confirmar header/nav/footer idénticos, menú
  mobile, dropdown de usuario, scroll sticky, y los flujos con `useBlocker`.
- No hay suite de unit tests de FE en el repo; no se agrega una en este PR (fuera
  de alcance). Los e2e Playwright existentes que naveguen el chrome deben seguir
  pasando (no se corren en este entorno; se anota como carry-over si aplica).

## Límites

- **Siempre:**
  - Mantener la UI visualmente equivalente (refactor, no rediseño).
  - Preservar accesibilidad existente (skip-link, `aria-current`, `aria-label`,
    `aria-expanded/controls` del menú mobile, `role="contentinfo"` del footer).
  - Conservar preload de rutas (`preloadRoute`) y la lógica `homeTo`
    (`/` anónimo vs `/dashboard` logueado).
  - `tsc --noEmit` limpio antes de cada commit.
- **Preguntar primero:**
  - Tocar `EvaluatorApp` (`/`) o `Acceso` (`/login`,`/registro`) — son chrome
    público distinto; en principio **fuera de alcance**.
  - Eliminar los props muertos de `PageShell` (`narrow`, `hideColophon`,
    `breadcrumbs`) — hoy tienen 0 consumidores; proponer en PLAN, no asumir.
  - Renombrar keys i18n (`colophon.*` → `footer.*`).
- **Nunca:**
  - Rediseñar el header/footer ni cambiar la paleta.
  - Romper rutas, guards de auth/admin, o `useBlocker`.
  - Borrar componentes UI implementados sin OK (regla del repo).
  - Tocar backend, DB, o specs de otros features.

## Criterios de éxito

1. `frontend/src/components/layout/` existe con `AppLayout`, `Header`, `Navbar`,
   `UserMenu`, `Footer` (+ hooks) como archivos de responsabilidad única.
2. `AppTop.tsx` y `Colophon.tsx` ya no existen (su funcionalidad migró).
3. Las 8 páginas autenticadas **no contienen** `<PageShell>` ni `<AppTop/>`;
   retornan solo su contenido. El shell se monta una vez en la layout route.
4. `npx tsc --noEmit` y `npm run build` pasan limpios.
5. Recorrido visual de todas las rutas autenticadas: idéntico al baseline
   (header sticky + scroll, navbar, dropdown usuario, menú mobile, footer).
6. Sin cambios en EvaluatorApp/Acceso salvo OK explícito.

## Preguntas abiertas

1. **Props muertos de `PageShell`** (`narrow`/`hideColophon`/`breadcrumbs`): ¿los
   removemos en este PR (cleanup) o los dejamos? (0 consumidores hoy.)
2. **Nombre/keys del footer**: ¿renombramos `colophon.*` → `footer.*` en i18n, o
   mantenemos las keys para no tocar locales? (El componente sí pasa a `Footer`.)
3. **PageShell vs AppLayout — dueño del footer**: hoy `PageShell` renderiza el
   footer. ¿Movemos el footer a `AppLayout` y dejamos `PageShell` como puro
   contenedor de ancho, o `AppLayout` delega el footer a `PageShell`? (Se decide
   en PLAN; afecta si `PageShell` queda como primitive "tonto".)

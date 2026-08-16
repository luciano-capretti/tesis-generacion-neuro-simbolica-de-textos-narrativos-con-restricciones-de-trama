# Plan: Componentización del layout del frontend

> Implementación de [`./spec.md`](./spec.md). Refactor estructural del chrome
> autenticado, visualmente equivalente.

## Resolución de las preguntas abiertas del spec

1. **Props muertos de `PageShell`** → **se remueven** (`narrow`, `hideColophon`,
   `breadcrumbs`): 0 consumidores hoy. (Pendiente de OK final del usuario; el
   plan asume que sí.)
2. **i18n del footer** → **se renombra** `colophon.name` → `footer.name` en
   `es.json` y `en.json`.
3. **Dueño del footer / rol de `PageShell`** → **Diseño A** (ver abajo).

### Diseño A (elegido): `PageShell` queda como contenedor estructural con slots

Hoy `PageShell` mete `{children}` dentro de `<main>`, y las páginas pasan
`<AppTop/>` + contenido como children → **el `<header>` queda renderizado DENTRO
de `<main>`** (smell de a11y preexistente). El refactor lo corrige.

`PageShell` pasa a exponer slots `header` y `footer` que se renderizan **fuera**
de `<main>` pero dentro del contenedor de ancho:

```tsx
// primitives/PageShell/PageShell.tsx  (v2)
interface PageShellProps {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
}
function PageShell({ header, children, footer }: PageShellProps) {
  return (
    <div className="mx-auto flex min-h-screen flex-col bg-bg w-full max-w-[1920px] px-4 py-8 sm:px-6 sm:py-10 lg:px-10 xl:px-14 2xl:px-20">
      <a href="#main-content" className="skip-link">{t("common.skipToContent")}</a>
      {header}
      <main id="main-content" tabIndex={-1} className="flex-1">{children}</main>
      {footer}
    </div>
  );
}
```

```tsx
// components/layout/AppLayout.tsx
function AppLayout() {
  return (
    <PageShell header={<Header />} footer={<Footer />}>
      <Outlet />
    </PageShell>
  );
}
```

**Por qué A y no "AppLayout inline + borrar PageShell":** mantiene `PageShell`
como el único dueño del ancho máximo + padding responsive + skip-link (primitive
reusable), y deja `AppLayout` como una composición fina. Corrige el nesting
`<header>`-dentro-de-`<main>` sin cambiar el visual (el header sigue dentro del
contenedor padded, sus negative-margins cancelan el mismo `px/py`).

> Alternativa **B** (descartada salvo que el usuario prefiera): `AppLayout`
> inlinea el contenedor y se borra `PageShell`. Una capa menos, pero se pierde el
> primitive de contenedor y se borra un primitive exportado.

## Mapa de componentes (descomposición de `AppTop`)

`AppTop.tsx` (243 líneas) se reparte en `components/layout/`:

| Nuevo archivo | Qué se lleva de AppTop | Clases CSS a preservar |
|---|---|---|
| `Header.tsx` | El `<header>` sticky, lógica de scroll (vía hook), grid `app-top`, compone Brand+Navbar+UserMenu | `app-top` |
| `Brand.tsx` | Link al logo (`AppMark`) + título "Taller de Cuentos" + botón hamburguesa mobile | `app-top__brand` |
| `Navbar.tsx` | El `<nav id="app-main-nav">` + `.map` de NavItems + `aria-current` + `preloadRoute` | `app-nav`, `app-nav--stacked` |
| `UserMenu.tsx` | `ThemeToggle` + dropdown de usuario (Radix) / links login-registro | `app-top__actions` |
| `useNavItems.ts` | `defaultNav`, `homeTo` (`/` vs `/dashboard`), mapeo de items | — |
| `useIsScrolled.ts` | El hook `useSyncExternalStore` de scroll | — |
| `Footer.tsx` | Ex-`Colophon` (markup reusado + `yearToRoman`; spacing afinado en IMPLEMENT) | `role="contentinfo"` |
| `AppLayout.tsx` | Layout route: `<PageShell header footer><Outlet/></PageShell>` | — |
| `index.ts` | Barrel de `components/layout/` | — |

**Estado compartido Header↔Navbar↔Brand:** el `menuOpen` (toggle mobile) vive en
`Header` y se pasa por props a `Brand` (botón + `aria-expanded`) y `Navbar`
(clase `--stacked` + cierre on-click). El `scrolled` vive en `Header` (hook) y se
pasa a `Brand` (tamaño del `AppMark` y fuente). El cierre de menú on-navigation
(`useEffect` sobre `pathname`) queda en `Header`.

## Cambios en el routing (`App.tsx`)

Insertar `AppLayout` como **layout route** entre `RequireAuth` y las páginas
(incluye el subtree de `RequireAdmin`):

```
{ element: <RequireAuth/>, children: [
  { element: <AppLayout/>, children: [          // ← NUEVO
    { path: "/dashboard", element: <Home/> },
    { path: "/mis-generaciones/:id", lazy: ... },
    { path: "/requerimiento", lazy: ... },
    { path: "/evaluadores", lazy: ... },
    { path: "/evaluacion", lazy: ... },
    { path: "/documentacion", lazy: ... },
    { element: <RequireAdmin/>, children: [ ...admin... ] },
  ]},
]}
```

`/` (EvaluatorApp) y `/login`,`/registro` (Acceso) quedan **fuera** de
`AppLayout` (chrome público distinto, fuera de alcance).

## Cambios en las páginas (8 archivos)

Cada página pierde el wrapper. De:

```tsx
return (<PageShell><AppTop/> …contenido… </PageShell>);
```

a:

```tsx
return (<>…contenido…</>);
```

En páginas con múltiples branches (loading/error/loaded) **cada branch** suelta su
`PageShell`+`AppTop` y retorna solo el contenido. Beneficio colateral: el shell ya
no se re-monta entre estados (sin flicker del header).

Páginas afectadas (con sus sitios de montaje del shell):
`Home` (1), `Requerimiento/index` (3), `Evaluadores/index` (3), `Evaluacion` (4),
`MisGeneraciones/index` (1), `MisGeneraciones/Detail` (3), `Documentacion/index`
(1), `admin/Dashboard/index` (1), `admin/UserDetail` (1), `admin/StoryDetail` (3).

Y se borran los imports `AppTop`/`PageShell` ya sin uso en cada una.

## Barrel y limpieza de imports

- `components/index.ts`: quitar `export { Colophon }`, `export { AppTop }`.
  Mantener `export { PageShell }` (sigue usándose vía AppLayout) y agregar
  re-export de `layout` si conviene.
- Borrar `components/AppTop.tsx` y `components/Colophon.tsx`.
- Buscar y limpiar cualquier otro import de `AppTop`/`Colophon`.

## Orden de implementación

Secuencial, cada paso compila antes de seguir:

1. **Hooks + Footer** (sin dependencias): `useIsScrolled`, `useNavItems`, `Footer`.
2. **Sub-componentes**: `Brand`, `Navbar`, `UserMenu` (consumen hooks).
3. **`Header`**: compone Brand+Navbar+UserMenu, dueño de `menuOpen`/`scrolled`.
4. **`PageShell` v2**: slots `header`/`footer`, remover props muertos.
5. **`AppLayout`** + barrel `layout/index.ts`.
6. **Routing**: insertar `AppLayout` en `App.tsx`.
7. **Migrar las 8 páginas**: sacar wrappers (de a una, compilando).
8. **Borrar** `AppTop.tsx` + `Colophon.tsx`, limpiar barrel e imports.
9. **i18n**: renombrar `colophon.*` → `footer.*` en `es`/`en`.
10. **Verificación final**: `tsc` + `build` + recorrido visual.

> El `Header` se puede construir como copia fiel de `AppTop` y recién después
> migrar el routing — así en cualquier punto intermedio la app sigue andando con
> el `AppTop` viejo hasta el switch del paso 6/7.

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Romper el full-bleed del header (negative margins cancelan el padding de PageShell) | El header sigue siendo hijo directo del contenedor padded; mismos `-mx/-mt`. Verificar visualmente en scroll=0 y scrolled. |
| Perder estilos globales al partir el monolito | Preservar nombres de clase (`app-top`, `app-nav`, `app-top__brand`, `app-nav--stacked`). |
| Romper `useBlocker` / `UnsavedChangesGuard` | Viven en las páginas, no en el shell; el layout route no los toca. Probar flujos de MisGeneraciones/Evaluacion. |
| Romper guard de admin | `AppLayout` envuelve también el subtree de `RequireAdmin`; `RequireAdmin` sigue con su `<Outlet/>`. |
| Menú mobile (estado compartido) | `menuOpen` centralizado en `Header`, props a Brand/Navbar; verificar abrir/cerrar y cierre on-navigate. |
| Cambiar semántica al sacar `<header>` de `<main>` | Es una mejora a11y intencional; verificar que el skip-link y `aria-current` sigan ok. |

## Verificación

- **Checkpoint por paso**: `cd frontend && npx tsc --noEmit` limpio.
- **Final**: `npm run build` ok + recorrido visual de TODAS las rutas
  autenticadas (`/dashboard`, `/requerimiento`, `/evaluadores`, `/evaluacion`,
  `/mis-generaciones`, `/mis-generaciones/:id`, `/documentacion`, `/admin`,
  `/admin/users/:id`, `/admin/stories/:id`, `/admin/pairs`) comparando contra el
  baseline: header sticky + transición de scroll, navbar + `aria-current`, menú
  mobile, dropdown de usuario (admin/logout), footer.
- **Público intacto**: `/`, `/login`, `/registro` sin cambios.

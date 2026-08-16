# Tasks: Componentización del layout del frontend

> Derivado de [`./plan.md`](./plan.md). Orden por dependencia. Cada task compila
> (`cd frontend && npx tsc --noEmit`) antes de pasar a la siguiente. El `Header`
> se construye como copia fiel de `AppTop` y el switch de routing recién ocurre en
> T6/T7, así la app anda en todo punto intermedio.

---

- [x] **T1: Extraer hooks y `Footer` a `components/layout/`**
  - Crear `components/layout/useIsScrolled.ts` (mover el `useSyncExternalStore` de
    `AppTop`), `components/layout/useNavItems.ts` (mover `defaultNav` + `homeTo` +
    el `useMemo` que mapea `/`→`homeTo`; devuelve `NavItem[]`), y
    `components/layout/Footer.tsx` (copia exacta del markup de `Colophon`, incluida
    `yearToRoman`; usa key i18n `footer.name` — ver T9).
  - Acceptance: los 3 archivos existen y exportan lo esperado; `Footer` renderiza
    el mismo markup que `Colophon` (mismo `role`, clases, estructura).
  - Verify: `cd frontend && npx tsc --noEmit` limpio.
  - Files: `components/layout/useIsScrolled.ts`, `components/layout/useNavItems.ts`,
    `components/layout/Footer.tsx`.

- [x] **T2: Sub-componentes `Brand`, `Navbar`, `UserMenu`**
  - `components/layout/Brand.tsx`: link logo (`AppMark`) + título + botón
    hamburguesa. Props: `scrolled`, `menuOpen`, `onToggleMenu`, `homeTo`. Preserva
    clase `app-top__brand` y los `aria-expanded`/`aria-controls`/`aria-label`.
  - `components/layout/Navbar.tsx`: `<nav id="app-main-nav">` + `.map` de items +
    `aria-current` + `preloadRoute` + cierre on-click. Props: `nav: NavItem[]`,
    `menuOpen`, `onNavigate`. Preserva clases `app-nav`/`app-nav--stacked`.
  - `components/layout/UserMenu.tsx`: `ThemeToggle` + dropdown Radix (label/admin/
    logout) o links login-registro. Sin props (consume `useAuth`/`useNavigate`
    internamente). Preserva clase `app-top__actions` y todos los `aria-*`.
  - Acceptance: cada sub-componente renderiza su fragmento idéntico al de `AppTop`.
  - Verify: `npx tsc --noEmit` limpio.
  - Files: `components/layout/Brand.tsx`, `Navbar.tsx`, `UserMenu.tsx`.

- [x] **T3: `Header` que compone los sub-componentes**
  - `components/layout/Header.tsx`: el `<header className="app-top ...">` con la
    lógica de scroll (`useIsScrolled`), nav (`useNavItems`), estado `menuOpen` +
    `useEffect` de cierre on-`pathname`. Renderiza `<Brand/> <Navbar/> <UserMenu/>`
    pasando props. Acepta `nav?: NavItem[]` opcional (paridad con `AppTop`).
  - Acceptance: `Header` produce el MISMO DOM que `AppTop` (mismas clases, mismo
    orden, mismas transiciones de scroll). `AppTop` sigue existiendo intacto.
  - Verify: `npx tsc --noEmit` limpio. (Opcional: montar `Header` en una página de
    prueba y comparar visualmente contra `AppTop`.)
  - Files: `components/layout/Header.tsx`.

- [x] **T4: `PageShell` v2 (slots header/footer, sin props muertos)**
  - Reescribir `primitives/PageShell/PageShell.tsx`: props `{ children, header?,
    footer? }`; render `<div container> skip-link {header} <main>{children}</main>
    {footer} </div>`. Remover `narrow`, `hideColophon`, `breadcrumbs` (0 consumers).
    El contenedor conserva exactamente las clases del modo default actual
    (`w-full max-w-[1920px] px-4 py-8 sm:px-6 sm:py-10 lg:px-10 xl:px-14 2xl:px-20`).
  - Acceptance: `PageShell` ya no renderiza `Colophon`; expone slots; tipos ok.
  - Verify: `npx tsc --noEmit` — esperar errores SOLO en las 8 páginas que aún
    pasan children-as-header (se arreglan en T7). Confirmar que no hay otros
    consumidores rotos de los props removidos.
  - Files: `primitives/PageShell/PageShell.tsx`.

- [x] **T5: `AppLayout` + barrel `layout/index.ts`**
  - `components/layout/AppLayout.tsx`: `<PageShell header={<Header/>}
    footer={<Footer/>}><Outlet/></PageShell>`.
  - `components/layout/index.ts`: barrel que exporta `AppLayout`, `Header`,
    `Navbar`, `Brand`, `UserMenu`, `Footer` (+ hooks si conviene).
  - Acceptance: `AppLayout` importable; compila.
  - Verify: `npx tsc --noEmit` (mismos errores pendientes de páginas que en T4).
  - Files: `components/layout/AppLayout.tsx`, `components/layout/index.ts`.

- [x] **T6: Insertar `AppLayout` como layout route en `App.tsx`**
  - Envolver los children de `RequireAuth` con `{ element: <AppLayout/>, children:
    [...] }` (incluye el subtree de `RequireAdmin`). `/`, `/login`, `/registro`
    quedan fuera.
  - Acceptance: las rutas autenticadas resuelven bajo `AppLayout`; el shell se
    monta una vez.
  - Verify: `npx tsc --noEmit`. En este punto el header aparece DUPLICADO en runtime
    (AppLayout + el `<AppTop/>` que las páginas todavía montan) → se resuelve en T7.
  - Files: `App.tsx`.

- [x] **T7: Migrar las 8 páginas (sacar `PageShell`+`AppTop`)**
  - En cada página, cada branch de retorno suelta `<PageShell>` y `<AppTop/>` y
    retorna solo el contenido (`<>…</>`). Quitar imports de `AppTop`/`PageShell`.
  - Subdividir por archivo para mantener ≤5 archivos por tanda:
    - **T7a**: `Home`, `Documentacion/index`, `MisGeneraciones/index`.
    - **T7b**: `Requerimiento/index`, `Evaluadores/index`, `Evaluacion`.
    - **T7c**: `MisGeneraciones/Detail`, `admin/Dashboard/index`,
      `admin/UserDetail`, `admin/StoryDetail`.
  - Acceptance: ninguna página contiene `<PageShell>` ni `<AppTop/>`; el header
    aparece una sola vez en runtime; contenido y estados intactos.
  - Verify: `npx tsc --noEmit` limpio tras cada subtanda; recorrido visual de las
    rutas tocadas.
  - Files: las 10 páginas (en 3 subtandas).

- [x] **T8: Borrar `AppTop` y `Colophon`, limpiar barrel/imports**
  - Borrar `components/AppTop.tsx` y `components/Colophon.tsx`. En
    `components/index.ts` quitar sus exports; mantener `PageShell`; re-exportar
    `layout` si conviene. Grep final de `AppTop`/`Colophon` → 0 referencias.
  - Acceptance: archivos borrados, sin imports colgados.
  - Verify: `npx tsc --noEmit` limpio; `grep -r "AppTop\|Colophon" frontend/src` = 0.
  - Files: `components/AppTop.tsx` (del), `components/Colophon.tsx` (del),
    `components/index.ts`.

- [x] **T9: Renombrar i18n `colophon.*` → `footer.*`**
  - En `locales/es.json` y `locales/en.json` renombrar el objeto `colophon` →
    `footer` (`footer.name`). Actualizar la referencia en `Footer.tsx`.
  - Acceptance: `t("footer.name")` resuelve en ambos idiomas; no queda `colophon`.
  - Verify: `npx tsc --noEmit`; `grep -r "colophon" frontend/src` = 0.
  - Files: `locales/es.json`, `locales/en.json`, `components/layout/Footer.tsx`.

- [~] **T10: Verificación final + build** (automático ✓, visual pendiente del usuario)
  - `cd frontend && npx tsc --noEmit` limpio + `npm run build` ok.
  - Recorrido visual de TODAS las rutas autenticadas vs baseline (header sticky +
    transición de scroll, navbar + `aria-current`, menú mobile abrir/cerrar +
    cierre on-navigate, dropdown usuario admin/logout, footer). Público (`/`,
    `/login`, `/registro`) sin cambios. Probar `useBlocker` en
    MisGeneraciones/Evaluacion.
  - Acceptance: todos los criterios de éxito del spec cumplidos.
  - Verify: build verde + checklist visual ok.
  - Files: — (solo verificación).

---

## Cierre

- Un solo commit final con spec + plan + tasks + código (convención SDD del repo).
- Conventional Commit `refactor(frontend): ...`, sin `Co-Authored-By`, author
  `Luciano Capretti <lucho.capretti@gmail.com>`.
- `git push` + abrir PR contra `main` con descripción referenciando este spec.

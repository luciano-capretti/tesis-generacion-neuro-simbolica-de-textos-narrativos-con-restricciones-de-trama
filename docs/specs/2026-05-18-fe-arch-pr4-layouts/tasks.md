# Tasks — PR FE-4: Layouts compartidos + Acceso/Home refactor + a11y baseline

> Ejecución del [plan](./plan.md). Cada bloque corresponde a un commit; las sub-tareas son los pasos dentro del commit.

## Commit 1 — `docs(specs): SPECIFY+PLAN+TASKS del PR FE-4`

- [ ] Crear `docs/specs/2026-05-18-fe-arch-pr4-layouts/spec.md`
- [ ] Crear `docs/specs/2026-05-18-fe-arch-pr4-layouts/plan.md`
- [ ] Crear `docs/specs/2026-05-18-fe-arch-pr4-layouts/tasks.md` (este archivo)
- [ ] Push y abrir PR (draft) contra `refactor/fe-architecture`

## Commit 2 — `feat(fe): mock HTML del PR FE-4`

- [ ] Crear `assets/mocks/04-acceso-refined.html` — split-screen autocontenido con tokens OKLCH inline, fuentes Google Fonts, login form con label + input + button + descripción de "Iniciar sesión".
- [ ] Crear `assets/mocks/04-home-auth-refined.html` — HeroSection + grid de 3 FlowCard usando los tokens del DS.
- [ ] Actualizar `assets/mocks/README.md` con las 2 entradas nuevas (filas 04).
- [ ] Verificar abriendo cada archivo en browser.

## Commit 3 — `feat(fe): HeroSection compound + Storybook story`

- [ ] Crear `frontend/src/components/primitives/HeroSection/HeroSection.tsx`:
  - `HeroSectionRoot` con CVA `tone: "warm" | "cool"` (default `warm`).
  - `HeroSectionEyebrow` (`font-mono uppercase text-xs tracking-widest`).
  - `HeroSectionTitle` (`font-display` con clamp para responsive).
  - `HeroSectionLead` (`font-serif text-lg`).
  - `HeroSectionActions` (flex gap horizontal).
- [ ] Crear `frontend/src/components/primitives/HeroSection/index.ts` ensamblando el compound `HeroSection = { Root, Eyebrow, ... }`.
- [ ] Exportar desde `components/primitives/index.ts`.
- [ ] Crear `HeroSection.stories.tsx` con 3 stories: `Warm`, `Cool`, `WithoutActions`.

## Commit 4 — `feat(fe): BreadcrumbsAuto desde useMatches()`

- [ ] Crear `frontend/src/components/navigation/BreadcrumbsAuto.tsx`:
  - `useMatches()` filter con type guard sobre `handle.breadcrumb`.
  - Renderiza shadcn `<Breadcrumb>` + items; último item como `<BreadcrumbPage>` (current).
  - Si `crumbs.length < 2`, retorna `null`.
- [ ] Crear `frontend/src/components/navigation/index.ts` con re-export.
- [ ] Crear `BreadcrumbsAuto.stories.tsx` con MemoryRouter + 3 niveles mockeados (Admin > Usuarios > Detalle).
- [ ] Definir tipo `RouteHandle` en `frontend/src/types/ui.ts` (`{ breadcrumb?: string }`) para reusar.

## Commit 5 — `feat(fe): components/layout/{AppShell,AuthShell,AdminShell}`

- [ ] Crear `frontend/src/components/layout/AppShell.tsx`:
  - Composición: `<AppTop />` + `<BreadcrumbsAuto />` (dentro de `<PageShell breadcrumbs={<BreadcrumbsAuto/>}>`) + `<Outlet />` + `<Colophon />`.
  - Usa `min-h-screen flex flex-col` con `main` flex-1.
- [ ] Crear `frontend/src/components/layout/AuthShell.tsx`:
  - Reemplazo de `components/AuthShell.tsx` viejo.
  - `bg-gradient-to-br from-accent-fog via-bg to-accent-cool-fog/40` (sin gradient inline).
  - Split-screen `lg:grid-cols-[1fr_minmax(0,28rem)]`.
  - Aside: `AuthShellSpecimen` (sub-componente local con el cuento de muestra extraído de Acceso). Hidden en `<lg`, block en `>=lg`.
  - Main: `<Outlet />` centered.
- [ ] Crear `AuthShellSpecimen` sub-componente (privado al archivo) — copy del cuento corto + cita, todo via i18n (`t("acceso.specimen.*")`).
- [ ] Crear `frontend/src/components/layout/AdminShell.tsx`:
  - shadcn `<SidebarProvider>` + `<Sidebar>` con nav admin mockeado (Overview, Usuarios, Pares, Auditoría, Settings) + `<SidebarInset>` con `<Outlet />`.
  - **No se conecta a routes en este PR** — solo se exporta + story.
- [ ] Crear `frontend/src/components/layout/{AppShell,AuthShell,AdminShell}.stories.tsx` (uno por shell, contenido mock representativo).
- [ ] Crear `frontend/src/components/layout/index.ts` barrel.
- [ ] Actualizar `frontend/src/App.tsx`:
  - Mover `/login` y `/registro` a subtree con `element: <AuthShell />`.
  - Mover routes autenticadas (`/dashboard`, `/mis-generaciones`, `/requerimiento`, etc.) a subtree con `element: <AppShell />`.
  - Mantener `RequireAuth` + `RequireAdmin` como wrappers internos.
  - Agregar `handle: { breadcrumb: ... }` a las routes principales (Dashboard, Mis generaciones, Requerimiento, etc.).
- [ ] **Borrar** `frontend/src/components/RootLayout.tsx` + remover del barrel `components/index.ts`.
- [ ] **Borrar** `frontend/src/components/AuthShell.tsx` viejo + remover del barrel.
- [ ] Smoke manual: `/`, `/login`, `/registro`, `/dashboard`, `/mis-generaciones`, `/admin` — todas renderizan con el shell correcto.

## Commit 6 — `refactor(fe): Acceso a RHF + Zod + AuthShell`

- [ ] Crear `frontend/src/schemas/auth.ts`:
  - `loginSchema` (email + password con min 8).
  - `registerSchema = loginSchema.extend({ confirmPassword }).refine(passwords match)`.
  - Tipos exportados: `LoginInput`, `RegisterInput`.
- [ ] Verificar que existen `useLogin` y `useRegister` en `frontend/src/api/mutations/auth.ts`; si faltan, agregarlas con la signature: `(opts?: { onSuccess?: (data) => void; onError?: (err) => void }) => MutationResult`.
- [ ] Reescribir `frontend/src/pages/Acceso.tsx`:
  - Recibe prop `mode: "login" | "register"` (pasado desde router).
  - Componente principal renderiza `<LoginForm />` o `<RegisterForm />`.
  - `LoginForm` y `RegisterForm` definidos en el mismo archivo (<80 LOC cada uno).
  - Cero `useState` por field; toda validación via RHF + Zod.
  - Submit: `useLogin`/`useRegister` con `onSuccess: () => navigate(from, { replace: true })`.
  - `from` viene de `location.state?.from ?? "/dashboard"`.
  - Cero `style={{}}`, cero `oklch()` hardcoded.
- [ ] Actualizar `frontend/src/components/RequireAuth.tsx` para pasar `state={{ from: location.pathname }}` al redirect a `/login`.
- [ ] Actualizar `App.tsx` para pasar `mode` a Acceso:
  - `{ path: "/login", element: <Acceso mode="login" /> }`
  - `{ path: "/registro", element: <Acceso mode="register" /> }`
- [ ] Agregar keys i18n a `frontend/src/locales/es.json` + `en.json`:
  - `acceso.title`, `acceso.lead`, `acceso.email`, `acceso.password`, `acceso.confirmPassword`, `acceso.submitLogin`, `acceso.submitRegister`, `acceso.toggleToRegister`, `acceso.toggleToLogin`, `acceso.errors.{emailInvalid,passwordTooShort,passwordsDontMatch,invalidCredentials,emailTaken}`, `acceso.specimen.*` (copy del cuento de muestra).
- [ ] Verificar Acceso.tsx < 200 LOC con `wc -l`.

## Commit 7 — `refactor(fe): Home a AppShell + HeroSection`

- [ ] Reescribir `frontend/src/pages/Home.tsx`:
  - Solo orquesta; el shell viene del router (AppShell wrap).
  - Hero con `<HeroSection>` (tone `warm`).
  - Grid de `FlowCard` usando `<FormRow cols={3}>` o `<div className="grid grid-cols-1 md:grid-cols-3 gap-6">`.
  - Cero `style={{}}` inline.
- [ ] Agregar keys i18n: `home.hero.{eyebrow,title,lead,actions}`, `home.flows.{requerimiento,evaluacion,documentacion}.{title,description}`.
- [ ] Verificar Home.tsx < 180 LOC.

## Commit 8 — `chore(fe): subir jsx-a11y críticas a error + fixes`

- [ ] Auditar `pnpm lint` actual: listar qué reglas a11y disparan warnings y en qué archivos.
- [ ] Editar `frontend/eslint.config.js`: subir a `error` solo las reglas que pasan ya:
  - `jsx-a11y/alt-text`
  - `jsx-a11y/anchor-has-content`
  - `jsx-a11y/anchor-is-valid`
  - `jsx-a11y/button-has-type` (si aplica)
  - `jsx-a11y/label-has-associated-control`
  - `jsx-a11y/role-has-required-aria-props`
- [ ] Para reglas que rompen lint en archivos fuera de scope: dejar en `warn` con comment + agregar entry a `docs/process/carry-over.md` para el PR de esa page.
- [ ] Correr `pnpm lint` y corregir hits en archivos tocados por PR FE-4 (Acceso, Home, AuthShell, AppShell, AdminShell, HeroSection, BreadcrumbsAuto).

## Commit 9 — `test(fe): unit schemas/auth + integration Acceso/Home + E2E auth`

- [ ] Unit `frontend/src/schemas/auth.test.ts`:
  - login: email válido + password >= 8 → success.
  - login: email inválido → error en path `email`.
  - login: password corta → error en path `password`.
  - register: passwords match → success.
  - register: mismatch → error en path `confirmPassword`.
- [ ] Integration `frontend/src/pages/Acceso.test.tsx`:
  - render LoginForm + submit con MSW handler 200 → navigate("/dashboard").
  - render LoginForm + MSW handler 401 → error visible.
  - render LoginForm + email inválido + submit → no llama mutation, error visible.
  - render RegisterForm + passwords mismatch → error en confirmPassword.
- [ ] Integration `frontend/src/pages/Home.test.tsx`:
  - render con AuthContext mock + queries de `useMe` → renderiza HeroSection con copy esperado.
- [ ] E2E `tests/e2e/specs/auth.spec.ts` (Playwright):
  - login con user fixture → llega a `/dashboard`.
  - register de user nuevo → llega a `/dashboard`.
  - logout → redirect a `/login`.
  - acceder a `/dashboard` sin sesión → redirect a `/login`, después de login va a `/dashboard` (preserva `from`).
- [ ] Verificar `pnpm test --run` y `pnpm test:e2e auth` ambos verdes.

## Verificación final antes del PR

- [ ] `pnpm typecheck` 0 errores
- [ ] `pnpm lint` 0 errores
- [ ] `pnpm test --run` todos verdes
- [ ] `pnpm build` limpio
- [ ] `pnpm storybook` — stories nuevas (HeroSection, BreadcrumbsAuto, AppShell, AuthShell, AdminShell) sin axe-core violations
- [ ] `docker compose up --build` + smoke manual: `/login`, `/registro`, `/dashboard`, redirect post-login con `from`, `/admin` sigue funcionando
- [ ] `assets/mocks/04-*.html` abren en browser y matchean el output real
- [ ] PR description con before/after screenshots de Acceso + Home
- [ ] Carry-overs nuevos (si aparecen) escritos en `docs/process/carry-over.md`
- [ ] Esperar OK explícito antes de mergear

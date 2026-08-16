# Plan — PR FE-4: Layouts compartidos + Acceso/Home refactor + a11y baseline

> Implementación del [spec](./spec.md) en 8 commits incrementales.

## Estructura final

```
frontend/src/
├── components/
│   ├── layout/                    [NUEVO] Shells de página
│   │   ├── AppShell.tsx           AppTop + main + Colophon, slot breadcrumbs
│   │   ├── AppShell.stories.tsx
│   │   ├── AuthShell.tsx          refactor del actual (sin gradient inline)
│   │   ├── AuthShell.stories.tsx
│   │   ├── AdminShell.tsx         shadcn Sidebar + inset content (sin consumers)
│   │   ├── AdminShell.stories.tsx
│   │   └── index.ts
│   ├── navigation/                [NUEVO] Helpers de navegación
│   │   ├── BreadcrumbsAuto.tsx    derivado de useMatches() + handle.breadcrumb
│   │   ├── BreadcrumbsAuto.stories.tsx
│   │   └── index.ts
│   ├── primitives/
│   │   └── HeroSection/           [NUEVO] Compound
│   │       ├── HeroSection.tsx    Root + Eyebrow + Title + Lead + Actions
│   │       ├── HeroSection.stories.tsx
│   │       └── index.ts
│   ├── AuthShell.tsx              [BORRAR] migrado a layout/AuthShell
│   ├── RootLayout.tsx             [BORRAR] reemplazado por AppShell
│   └── ...
├── pages/
│   ├── Acceso.tsx                 [REFACTOR] 539 → <200 LOC
│   └── Home.tsx                   [REFACTOR] 284 → <180 LOC
├── schemas/
│   └── auth.ts                    [NUEVO] loginSchema + registerSchema (Zod)
├── App.tsx                        ajustar router para usar AppShell/AuthShell por subtree
└── ...

frontend/eslint.config.js          subir reglas jsx-a11y críticas a "error"
assets/mocks/
├── 04-acceso-refined.html         [NUEVO]
└── 04-home-auth-refined.html      [NUEVO]
tests/e2e/specs/auth.spec.ts       [NUEVO] login + registro + logout E2E
```

## Decisiones técnicas

### 1. Shells por subtree del router, no por página

`createBrowserRouter` tiene un `element` por route node. Lo aprovechamos para que el shell esté **una vez por subtree** y las páginas hijas queden limpias (no importan el shell):

```tsx
const router = createBrowserRouter([
  {
    errorElement: <RouteErrorBoundary />,
    children: [
      // Public evaluator landing — su propio layout en el componente
      { path: "/", element: <EvaluatorApp /> },
      // Auth subtree
      {
        element: <AuthShell />,
        children: [
          { path: "/login", element: <Acceso mode="login" /> },
          { path: "/registro", element: <Acceso mode="register" /> },
        ],
      },
      // Authenticated subtree
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: "/dashboard", element: <Home />, handle: { breadcrumb: "Dashboard" } },
              // ...lazy pages...
              { element: <RequireAdmin />, children: [/* admin routes */] },
            ],
          },
        ],
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
```

AdminShell se monta como `element:` en el subtree de admin **en este PR no lo activamos** (las páginas admin siguen renderizando dentro de AppShell hasta PR FE-8). Solo dejamos el componente disponible + story.

### 2. `AuthShell` con tokens DS (sin gradient inline)

Reemplazo del `radial-gradient(... oklch(0.92 0.04 38 / 0.35) ...)` que vive hoy como `style={{ background: bgRadial }}`:

```tsx
<div className="min-h-screen bg-gradient-to-br from-accent-fog via-bg to-accent-cool-fog/40">
  <div className="grid min-h-screen lg:grid-cols-[1fr_minmax(0,_28rem)] xl:grid-cols-[1fr_32rem]">
    <aside className="hidden bg-ink text-paper lg:block">{/* specimen visual */}</aside>
    <main className="flex items-center justify-center p-6 sm:p-10">
      <Outlet />
    </main>
  </div>
</div>
```

El "specimen" del aside (el cuento de muestra que hoy vive embebido en Acceso) se extrae como sub-componente de AuthShell: `AuthShellSpecimen` queda como detalle interno del shell.

### 3. `BreadcrumbsAuto` con `useMatches()` + `handle.breadcrumb`

Pattern estándar de react-router-dom v7:

```tsx
// Route declaration:
{ path: "/dashboard", element: <Home />, handle: { breadcrumb: "Dashboard" } }

// Component:
export function BreadcrumbsAuto() {
  const matches = useMatches();
  const crumbs = matches
    .filter((m): m is Match<{ breadcrumb: string }> =>
      typeof m.handle === "object" && m.handle !== null && "breadcrumb" in m.handle)
    .map((m) => ({ href: m.pathname, label: m.handle.breadcrumb }));

  if (crumbs.length < 2) return null;
  // render shadcn <Breadcrumb> con los crumbs ...
}
```

Type guard con narrowing en `filter` para mantener strict TS. El `BreadcrumbsAuto` se monta dentro de `AppShell` automáticamente (no en cada page).

### 4. Refactor de `Acceso` — un solo componente, dos modos

Acceso hoy maneja `/login` y `/registro` con la misma página + flag interno. Mantenemos eso pero recibido como prop tipada:

```tsx
type AccesoProps = { mode: "login" | "register" };

export default function Acceso({ mode }: AccesoProps) {
  return mode === "login" ? <LoginForm /> : <RegisterForm />;
}
```

`LoginForm` y `RegisterForm` viven en el mismo archivo (Acceso.tsx) — son chicos (<80 LOC cada uno) y solo se usan acá. RHF + Zod resolver:

```tsx
const loginSchema = z.object({
  email: z.string().email(t("acceso.errors.emailInvalid")),
  password: z.string().min(8, t("acceso.errors.passwordTooShort")),
});

function LoginForm() {
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const login = useLogin(); // mutation de api/mutations/auth.ts (ya existe post-PR-2)
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => login.mutate(data))}>
        <FormField control={form.control} name="email" render={({ field }) => (
          <FormItem>
            <FormLabel>{t("acceso.email")}</FormLabel>
            <FormControl><Input type="email" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        {/* ...password... */}
        <Button type="submit" disabled={login.isPending}>{t("acceso.submitLogin")}</Button>
      </form>
    </Form>
  );
}
```

Cero `useState` por field; el form state lo maneja RHF.

### 5. Redirect post-login: preservar la ruta original

Hoy Acceso hace `navigate("/dashboard")` hardcoded. El refactor preserva el redirect target via `location.state.from`:

```tsx
const navigate = useNavigate();
const location = useLocation();
const from = (location.state as { from?: string } | null)?.from ?? "/dashboard";
const login = useLogin({ onSuccess: () => navigate(from, { replace: true }) });
```

`RequireAuth` se ajusta para pasar `state={{ from: location.pathname }}` al redirect a `/login`.

### 6. `HeroSection` compound

```tsx
<HeroSection.Root tone="warm">
  <HeroSection.Eyebrow>Tesis · UNI</HeroSection.Eyebrow>
  <HeroSection.Title>Generador de cuentos asistido por LLM</HeroSection.Title>
  <HeroSection.Lead>...</HeroSection.Lead>
  <HeroSection.Actions>
    <Button asChild><Link to="/requerimiento">Crear un cuento</Link></Button>
  </HeroSection.Actions>
</HeroSection.Root>
```

`tone` aplica via CVA al Root: `warm` = `bg-gradient-to-br from-accent-fog to-paper`; `cool` = `from-accent-cool-fog to-paper`. Sin context interno (slots independientes), pero sí compound naming para el API.

### 7. A11y baseline

Auditar `eslint.config.js` actual; subir a `error` solo las reglas que **pasan ya** en el repo (para no romper lint en archivos fuera de scope):

```js
rules: {
  "jsx-a11y/alt-text": "error",
  "jsx-a11y/anchor-has-content": "error",
  "jsx-a11y/button-has-name": "error",
  "jsx-a11y/label-has-associated-control": "error",
  "jsx-a11y/role-has-required-aria-props": "error",
  // resto sigue en warn por ahora
}
```

Si alguna regla rompe en pages fuera de scope (MisGeneraciones, EvaluatorApp, Admin, etc.), dejarla en `warn` con TODO comment + entry en carry-over para el PR que toque esa page.

## Plan de commits

| # | Commit | Toca | Tamaño |
|---|---|---|---|
| 1 | `docs(specs): SPECIFY+PLAN+TASKS del PR FE-4` | `docs/specs/2026-05-18-fe-arch-pr4-layouts/*` | ~600 líneas |
| 2 | `feat(fe): mock HTML del PR FE-4 (acceso + home refined)` | `assets/mocks/04-*.html` + README | ~400 líneas |
| 3 | `feat(fe): HeroSection compound + Storybook story` | `components/primitives/HeroSection/*` | ~200 |
| 4 | `feat(fe): BreadcrumbsAuto desde useMatches()` | `components/navigation/BreadcrumbsAuto.*` | ~150 |
| 5 | `feat(fe): components/layout/{AppShell,AuthShell,AdminShell}` | `components/layout/*` + borrar `RootLayout`, `AuthShell` viejos | ~500 |
| 6 | `refactor(fe): Acceso a RHF + Zod + AuthShell` | `pages/Acceso.tsx`, `schemas/auth.ts`, i18n keys | ~400 (–540, +200) |
| 7 | `refactor(fe): Home a AppShell + HeroSection` | `pages/Home.tsx`, i18n keys | ~250 (–290, +180) |
| 8 | `chore(fe): subir jsx-a11y críticas a error + fixes` | `eslint.config.js` + fixes puntuales en archivos tocados | ~100 |
| 9 | `test(fe): unit schemas/auth + integration Acceso/Home + E2E auth` | `schemas/auth.test.ts`, `pages/*.test.tsx`, `tests/e2e/specs/auth.spec.ts` | ~400 |

Total estimado: **~3000 líneas modificadas** (sigue dentro del cap "no >1500 LOC de diff" del plan padre si descontamos borrados y mocks/specs).

## Verificación pre-PR

- `pnpm typecheck` → 0 errores
- `pnpm lint` → 0 errores (con jsx-a11y críticas en error)
- `pnpm test --run` → todos los tests verdes (esperamos ~60-65 total)
- `pnpm build` → bundle limpio
- `pnpm storybook` → stories nuevas pasan axe-core
- Smoke manual: `/login`, `/registro`, `/dashboard`, `/`, redirect post-login
- E2E `auth.spec.ts` verde con docker compose levantado

## Preguntas / decisiones a confirmar

1. **¿Mantener `Acceso` con prop `mode`?** Alternativa: dos componentes separados (`LoginPage`, `RegisterPage`). Mi sugerencia: prop interno porque comparten 80% del shell visual.
2. **¿Borrar `RootLayout.tsx` en este PR o dejar deprecated?** Mi sugerencia: borrar — solo tiene 2 consumers (App.tsx) que migran a AppShell.
3. **¿`BreadcrumbsAuto` se monta siempre en AppShell o solo si hay >= 2 crumbs?** Mi sugerencia: solo si >= 2 crumbs (dashboard solo es 1 crumb, no aporta).
4. **AdminShell**: ¿activarlo en routes admin en este PR o esperar a FE-8?** Mi sugerencia: esperar a FE-8 (las páginas admin tienen layout inline propio; mezclar shells con páginas sin migrar va a dejar inconsistencias visibles).

## Riesgos

| Riesgo | Mitigación |
|---|---|
| `useLogin`/`useRegister` mutations no existen aún en `api/mutations/auth.ts` | Verificar antes del commit 6; si faltan, agregarlas como parte del refactor de Acceso. |
| El `RequireAuth` con `state.from` rompe E2E del PR-2 | Re-correr smoke + tests existentes después del commit 5. |
| Tokens del DS no rinden visualmente como el radial-gradient actual | Mock HTML antes del refactor; comparación lado a lado. |
| `useMatches()` no devuelve handles del subtree esperado | Story de BreadcrumbsAuto con MemoryRouter + nested matches mockeados antes del integration. |

# Spec — PR FE-4: Layouts compartidos + Acceso/Home refactor + a11y baseline

> **Rama**: `refactor/fe-arch-pr4-layouts` (sale de `refactor/fe-architecture` post-merge de PR FE-3)
> **Fecha**: 2026-05-18
> **Origen**: paso 4 del plan en `docs/specs/.../como-veras-estoy-trabajando-groovy-meerkat.md`

## Por qué

PR FE-3 dejó los **primitives** (Field, Tag, EmptyState, ConfirmDialog, etc.) y los **wrappers de shadcn** instalados, con tokens cableados y fuentes cargando bien en Storybook. Lo que sigue es **cablear esos primitives en layouts compartidos** y demostrarlos refactorizando las dos páginas más simples del FE: `Acceso` (login + registro) y `Home` (landing autenticada).

Estado actual a atacar:

- **`Acceso.tsx` — 539 LOC**: usa validación manual con 8+ `useState` por field, tiene **45+ ocurrencias** de `oklch()` hardcoded y `style={{}}` inline (incluye un gradiente radial monstruoso en línea 11), copy hardcoded en español, sin `react-hook-form` ni Zod. Es el peor offender del PR FE-1 audit.
- **`Home.tsx` — 284 LOC**: 9 ocurrencias de `style={{}}` inline, layout custom de hero con gradientes inline en vez de tokens del DS.
- **`AuthShell.tsx` — 62 LOC**: usa `radial-gradient` con `oklch()` hardcoded como `style={{ background: bgRadial }}` desde Acceso, en vez de Tailwind `bg-gradient-*` con tokens.
- **`RootLayout.tsx` — 15 LOC**: ya existe pero no compone `AppTop`+content+`Colophon` ni expone slot de breadcrumbs.
- **`AppTop.tsx` — 240 LOC**: nav superior con styling custom; en PR FE-4 lo dejamos como está (refactor a `<NavigationMenu>` de shadcn queda para PR FE-5).

A nivel **a11y**: el plugin `eslint-plugin-jsx-a11y` está instalado en PR FE-1 pero las reglas críticas (`alt-text`, `button-has-name`, `label`, `anchor-has-content`) están en `warn`, no en `error`. Hay que subirlas a `error` y corregir los hits que aparezcan.

## Qué entrega este PR

### 1. Layouts en `components/layout/`

Mover/crear bajo `frontend/src/components/layout/`:

- **`AppShell`** — wrapper de páginas autenticadas. Compone `AppTop` + `<main>` + `Colophon` con grid responsive. Sustituye el uso disperso de `RootLayout` (que se borra).
- **`AuthShell`** (refactor) — wrapper de páginas públicas de auth (login/registro). Reemplaza el `radial-gradient` inline por `bg-gradient-to-br from-accent-fog via-bg to-accent-cool-fog/40` (tokens del DS). Mantiene el split-screen visual pero usa primitives.
- **`AdminShell`** — wrapper para `/admin/*`. Compone shadcn `<Sidebar>` + content. NO migra páginas admin todavía (eso es PR FE-8); solo deja el shell listo y stories en Storybook para validar.

`RootLayout.tsx` se borra; sus 2 consumers actuales migran a `AppShell`.

### 2. Slot de breadcrumbs en `PageShell`

`PageShell` ya tiene el slot `breadcrumbs` (agregado en PR FE-3). Falta:

- **`BreadcrumbsAuto`** en `components/navigation/` — deriva el breadcrumb del route tree de react-router-dom v7 (mira `useMatches()`). Cada route puede declarar `handle: { breadcrumb: string }`. Si falta el handle, no renderiza el item.
- Wire-up del slot en `AppShell` (y `AdminShell` cuando se use).

### 3. Hero reusable

**`HeroSection`** en `components/primitives/`:

- Compound: `HeroSection.Root` + `Eyebrow` + `Title` + `Lead` + `Actions`.
- Tokens DS (no inline gradients). Variants via CVA: `tone="warm"` (terracota) / `tone="cool"` (verde-mar).
- Se usa en `Home`, `EvaluatorApp` landing (futuro), `Documentacion` (futuro).

### 4. Refactor `pages/Acceso.tsx`

Objetivo: **< 200 LOC** (hoy: 539).

- Usa `AuthShell` (sin gradient inline, todo via tokens).
- Form con `react-hook-form` + `zodResolver`, schemas en `frontend/src/schemas/auth.ts`:
  - `loginSchema = z.object({ email: z.string().email(), password: z.string().min(8) })`
  - `registerSchema = loginSchema.extend({ confirmPassword: z.string() }).refine(...)`
- Usa primitives `Field` + `FormRow` + componentes shadcn `Form`, `Input`, `Button`.
- Cero `oklch()` hardcoded, cero `style={{}}` inline, cero `useState` por field.
- Copy via i18n (`t("acceso.title")`, etc.). Se agregan keys nuevas en `es.json`/`en.json` para todos los strings que aparecen hardcoded hoy.

### 5. Refactor `pages/Home.tsx`

Objetivo: **< 180 LOC** (hoy: 284).

- Usa `AppShell`.
- Hero con `HeroSection` (en lugar del custom de hoy).
- Grid de `FlowCard` (componente ya existente) wrappeado en `<FormRow cols={3}>` o equivalente.
- Cero `style={{}}` inline.
- Copy via i18n.

### 6. A11y baseline

- Subir reglas críticas de `eslint-plugin-jsx-a11y` a `error`:
  - `alt-text`, `button-has-name`, `label-has-associated-control`, `anchor-has-content`, `role-has-required-aria-props`.
- Correr `pnpm lint` y corregir los hits en archivos tocados por este PR (Acceso, Home, AuthShell, RootLayout migrations, AppTop si aparece).
- **No** corregir hits en archivos no tocados — esos quedan como carry-over para sus PRs respectivos (PR FE-5+).

### 7. Tests + Storybook

- Stories en `components/layout/*.stories.tsx`: `AppShell`, `AuthShell`, `AdminShell` con contenido mock representativo.
- Story de `HeroSection` con ambos tones.
- Story de `BreadcrumbsAuto` con MemoryRouter + matches mockeados.
- Unit: `schemas/auth.test.ts` (validation cases: email inválido, password corta, mismatch confirmPassword).
- Integration: `pages/Acceso.test.tsx` con MSW (login happy path, error 401, validation errors). `pages/Home.test.tsx` (render con AuthContext + queries de me).
- E2E: `tests/e2e/specs/auth.spec.ts` cubriendo login + registro + logout end-to-end.

### 8. Mock HTML

`assets/mocks/04-acceso-refined.html` y `04-home-auth-refined.html` — autocontenidos con tokens inline, para review visual antes del implement.

## Criterios de aceptación

- [ ] `Acceso.tsx` < 200 LOC, cero `oklch()` hardcoded, cero `style={{}}`, cero `useState` por field.
- [ ] `Home.tsx` < 180 LOC, cero `style={{}}`.
- [ ] Login y registro funcionan end-to-end con react-hook-form + Zod; validation visible vía `<FormMessage>`.
- [ ] `AppShell`, `AuthShell`, `AdminShell` montados en `components/layout/`; `RootLayout.tsx` borrado.
- [ ] `HeroSection` compound disponible y usado en Home.
- [ ] `BreadcrumbsAuto` funcionando (derivando del route tree).
- [ ] `eslint-plugin-jsx-a11y` con reglas críticas en `error`; `pnpm lint` pasa con 0 errores en archivos tocados.
- [ ] Cero strings hardcoded en JSX nuevo: todo via `t()`.
- [ ] Storybook stories de los 4 nuevos componentes (AppShell, AuthShell, AdminShell, HeroSection, BreadcrumbsAuto) pasan visualmente.
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test --run`, `pnpm build` → 0 errores.
- [ ] E2E `auth.spec.ts` verde en docker compose levantado.
- [ ] Mock HTML 04 abre en browser y refleja el resultado final.

## Fuera de scope

- Refactor de `AppTop` a `<NavigationMenu>` de shadcn — queda para PR FE-5.
- Refactor de páginas admin a `AdminShell` — el shell se crea acá pero las páginas migran en PR FE-8.
- Refactor de `EvaluatorApp` y `Documentacion` para usar `HeroSection` — queda para sus PRs respectivos (FE-5 y FE-8).
- Migración del resto de páginas a primitives (`Field`, `FormRow`) — queda para FE-5/6/7/8.
- Resolver `CO-12` (Calendar layout) y `CO-13` (ElementRef deprecation) — siguen en carry-over.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| El radial-gradient de `Acceso` se ve distinto con tokens DS | Mock HTML antes del implement para validar visualmente; comparar before/after en el PR. |
| `useBlocker` o navigation guards rompen al cambiar el layout | E2E `auth.spec.ts` cubre login+logout que ejercitan navegación; suspensiones de Suspense también. |
| `BreadcrumbsAuto` con react-router-dom v7 puede tener gotchas con `useMatches` | Story con MemoryRouter + 2-3 niveles de routes; ajustar shape del `handle` si hace falta. |
| Subir reglas a11y a error rompe lint en archivos fuera del scope | Solo subir reglas que pasan en el repo actual; auditar antes de hacer el bump. |
| Refactor de Acceso pierde algún edge case (email pendiente de verificación, redirect post-login a la ruta original) | Tests integration que cubran esos casos antes de mergear; comparar contra la versión actual. |

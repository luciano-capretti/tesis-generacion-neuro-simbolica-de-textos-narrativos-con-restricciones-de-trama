# Spec: Refactor integral del frontend

**Rama:** `refactor/fe-architecture` (sale de `refactor/db-restructure`)
**Origen:** pedido explícito del usuario (chat 2026-05-17) — auditoría completa + refactor arquitectónico del FE.
**Estado:** SPECIFY (pendiente OK humano antes de avanzar a PLAN).

## Objetivo

Dejar la arquitectura del frontend a la altura del design system ya construido. Hoy hay un stack moderno (React 19, Vite 7, Tailwind v4, shadcn/ui `new-york` con 25 componentes, tokens oklch con bridge a shadcn, fuentes Fraunces/Geist) pero la organización de aplicación quedó atrás: 5 mega-páginas (>900 LOC) concentran el 72% del código mezclando presentación, estado, fetching y dominio; cada llamada API se hace con `fetchJson` directo en `useEffect` (race conditions, sin caché, sin retry); los tipos del backend están copiados a mano en `lib/api.ts` (1221 LOC, 100+ interfaces) y se desincronizan silenciosamente; no hay tests reales (Storybook + Vitest + Playwright instalados sin uso); hay duplicación crítica entre `Evaluacion.tsx` y `MisGeneraciones.tsx` (~400 LOC de marks/scoring/export); y persisten wrappers innecesarios sobre shadcn (`Chip`, `Button` custom) + deps huérfanas (`@iconify/react`, `@tanstack/react-router`).

**Usuario objetivo:** Luciano (desarrollo + uso interno) y evaluadores públicos anónimos vía `/`.

**Éxito = código que se lea en 30 segundos, cero duplicación, componentes genéricos reutilizables, tests automatizados sobre flows críticos, tipos en sync con el backend, y arquitectura preparada para escalar features sin volver a romperla.**

## Supuestos

1. La rama padre `refactor/db-restructure` está activa y va a seguir cambiando tipos del API (Pydantic). El codegen automático del PR 2 nos protege: cualquier rename rompe `tsc -b`. Rebase frecuente de `refactor/fe-architecture` sobre la padre.
2. Mantenemos `react-router-dom` v7 (data router). Eliminamos `@tanstack/react-router` (huérfana).
3. Mantenemos el design system actual (tokens oklch + Fraunces/Geist + shadcn `new-york`). NO hay re-skin. Solo refinamos layouts pesados (Admin, MisGeneraciones, Requerimiento).
4. TanStack Query es la elección para server state. Todo fetch nuevo pasa por queries/mutations tipadas con keyFactories.
5. `openapi-typescript` genera tipos del backend; Zod cubre validación de formularios (react-hook-form + zodResolver). Schemas Zod NO duplican los tipos generados — son para inputs de usuario.
6. El backend FastAPI expone `/openapi.json` cuando `docker compose up` está corriendo. El codegen depende de esto.
7. Tests: Vitest + Testing Library para unit/integration; Playwright para 5-6 E2E críticos. MSW para mockear el backend en tests.
8. PRs incrementales (8 en total). Ninguno debería pasar de ~1500 LOC de diff. Cada uno mergeable independiente con su propia spec SDD.

→ Corregir cualquier supuesto antes de avanzar a PLAN.

## Alcance (in)

### Foundation (PR 1)

1. **Crear rama** `refactor/fe-architecture` desde `refactor/db-restructure`.
2. **Instalar deps**:
   - `@tanstack/react-query`, `@tanstack/react-query-devtools` (server state)
   - `prettier`, `prettier-plugin-tailwindcss` (format + class sorting)
   - `eslint-plugin-jsx-a11y` (a11y en lint)
   - `openapi-typescript` (devDep, codegen de tipos backend)
   - `msw` (devDep, mock service worker para tests)
   - `@testing-library/{react,user-event,jest-dom}` (devDep, tests)
3. **Eliminar deps huérfanas**: `@iconify/react`, `@tanstack/react-router`, `@types/react-router-dom` (v5 mismatch con v7).
4. **Configs**: `.prettierrc.json`, `.prettierignore`, update `eslint.config.js` con plugin jsx-a11y, `scripts/codegen-openapi.mjs`.
5. **Estructura de carpetas** (con `.gitkeep` placeholders): `frontend/src/{api/queries,api/mutations,hooks,schemas,types,providers,test,components/{primitives,layout,feedback,story,form,data,navigation,onboarding,evaluator},lib/constants}`.
6. **Mover hooks** de `lib/use*.ts` a `hooks/use*.ts` con re-export temporal desde lib (deprecado en PR 2).
7. **Extraer constantes** (NOTE_COLORS, STEP_KEYS, MODE_LABELS, ROUTES) a `lib/constants/`.
8. **Carpeta de mocks**: `assets/mocks/` con README + un mock inicial de showcase de primitives.

### Capa de datos (PR 2)

9. **TanStack Query** configurado en `providers/QueryProvider.tsx` con devtools en dev. Composición en `providers/AppProviders.tsx`. `App.tsx` queda <80 LOC.
10. **ApiClient module** en `api/client.ts`: interceptores (fingerprint, auth), error handling unificado, abort signal compatible con TQ.
11. **Splittear `lib/api.ts`** (1221 LOC) en `api/queries/{auth,options,stories,evaluator,evaluation,admin}.ts` y `api/mutations/{...}.ts`.
12. **Codegen tipos backend** con `pnpm codegen` → `types/api.gen.ts`. Re-exports limpios en `types/api.ts`.
13. **Schemas Zod** para `localStorage` parsing: `schemas/{evaluator-fingerprint,last-story-request}.ts`.
14. **Setup de tests**: `test/{setup.ts,handlers.ts,render.tsx}` (Vitest + Testing Library + MSW + renderWithProviders).
15. **Migrar páginas simples** a TQ como prueba: `Home`, `Acceso`, `Documentacion`.

### Design system primitives + Storybook (PR 3)

16. **Instalar shadcn faltantes**: `form`, `radio-group`, `checkbox`, `switch`, `breadcrumb`, `pagination`, `accordion`, `hover-card`, `context-menu`, `sidebar`, `calendar`, `drawer`.
17. **Crear primitives propios** en `components/primitives/`: `<Field>` (compound), `<FormRow>`, `<SectionHeader>`, `<EmptyState>` (refactor), `<ConfirmDialog>`, `<UnsavedChangesGuard>` (+ hook), `<Tag>` (reemplazo de Chip).
18. **Eliminar wrappers**: `Chip`, `Button` custom, `SelectDropdown`, `Field` actual. Reemplazar usos por shadcn directo o nuevas primitives.
19. **Storybook**: una story por primitive nueva + showcase de variantes shadcn.
20. **`frontend/DESIGN.md`** con docs del DS (tokens, primitives, conventions) generado via skill `design-md`.

### Layouts + a11y baseline (PR 4)

21. **Crear shells**: `<AppShell>`, `<AuthShell>` (refactor sin inline gradient), `<AdminShell>` (con sidebar shadcn).
22. **`<BreadcrumbsAuto>`** derivado del route tree.
23. **Refactor `AppTop`** con shadcn `navigation-menu`.
24. **`<HeroSection>`** reusable (Home, EvaluatorApp landing, Documentacion).
25. **Refactor `Acceso`** (539→<200 LOC) con AuthShell + react-hook-form + Zod login/registro.
26. **Refactor `Home`** (309→<180 LOC) con HeroSection + grid de FlowCards.
27. **A11y sweep**: axe-core sin violations en /, /login, /registro, /dashboard. Subir jsx-a11y a error en reglas core.

### Refactor EvaluatorApp (PR 5)

28. **Splitear `EvaluatorApp.tsx`** (1939→<350 LOC) en sub-componentes `components/evaluator/`: Onboarding, PresetPicker, PairView, RubricaPanel, Help, DebugPanel.
29. **`<RubricaForm>`** compartido con Evaluacion (5 dims, DotsRating o Slider).
30. **Hook `useEvaluatorFlow`** para fase + sortear pair_type.
31. **Migrar a TQ**: `useEvaluatorPresets`, `useEvaluatorPair`, `useSubmitScores`.
32. **Dialog imperativo → shadcn Dialog** con prop `open`.

### Refactor MisGeneraciones + Evaluacion (PR 6)

33. **Splitear `MisGeneraciones.tsx`** (2370→<350 LOC) en `pages/app/MisGeneraciones/{index,Detail,parts/*,hooks/*}`.
34. **Splitear `Evaluacion.tsx`** (925→<300 LOC) reutilizando piezas compartidas.
35. **`<StoryReader>`** compartido (visor con marks/notes/highlights).
36. **`<MarkBubble>`** refactor sobre selección DOM.
37. **`<StoryCard>`** único (reemplaza PreviewCard + MyGenerationListItem).
38. **`<RevisionDiff>`** sin `dangerouslySetInnerHTML` (XSS fix).
39. **Virtualización** de Shelf con `@tanstack/react-virtual`.

### Refactor Requerimiento (PR 7)

40. **Splitear `Requerimiento.tsx`** (1297→<250 LOC) en `pages/app/Requerimiento/{index,parts/{Step1..5}}`.
41. **`<GenerationFormWizard>`** compound component.
42. **`<CharacterBlock>`** refactor compound.
43. **Schema Zod `schemas/story-request.ts`** completo + per-step validation.
44. **react-hook-form con useFieldArray** para characters.

### Refactor Admin + cleanup final (PR 8)

45. **Splitear `Admin.tsx`** (1972→<350 LOC) en `pages/admin/Dashboard.tsx` + tabs.
46. **`<DataTable>`** genérico (tanstack-table + shadcn) usado en AdminUsers, AdminPairs, Evaluadores, EvaluatorPresets.
47. **`<MetricCard>`** para dashboards.
48. **Migrar AdminUserDetail, AdminStoryDetail, AdminPairs, AdminPairDetail** a `pages/admin/*` con AdminShell.
49. **Refactor `Evaluadores`** (809→<300 LOC).
50. **Refactor `Documentacion`** (531→<250 LOC) con shadcn Accordion.
51. **Cleanup**: eliminar `lib/api.ts`, auditar y eliminar deps no usadas (lottie, pageflip, react-pdf, calendar-heatmap, vaul, embla si no se usan), generar `frontend/ARCHITECTURE.md`.

### Tests E2E (a lo largo de todos los PRs)

52. **Playwright suites**:
    - `tests/e2e/auth.spec.ts` (PR 4)
    - `tests/e2e/evaluator-public.spec.ts` (PR 5)
    - `tests/e2e/mis-generaciones.spec.ts` + `evaluacion.spec.ts` (PR 6)
    - `tests/e2e/requerimiento.spec.ts` (PR 7)
    - `tests/e2e/admin-metrics.spec.ts` (PR 8)

### Mocks visuales

53. **Por cada PR de página** (4, 5, 6, 7, 8): HTML estáticos en `assets/mocks/PR<N>-<nombre>.html`, formato del patrón `frontend/public/*-preview.html` (abren sin docker).

## Alcance (out — deuda explícita)

- **Re-skin completo** (paleta nueva, tipografías nuevas). Decidido: refinar layouts, no rediseñar.
- **Migración a TanStack Router**. Decidido: mantener react-router-dom v7.
- **Migración a orval** (TQ hooks codegen). PR 2 usa openapi-typescript + queries manuales. Orval queda como upgrade futuro si la duplicación de query boilerplate se vuelve insoportable.
- **PWA / offline**. Fuera de scope; plan separado si se decide.
- **Chromatic / visual regression cloud**. Storybook stories quedan listos para sumarlo, pero el setup CI no es parte de este refactor.
- **i18n de strings hardcoded** (mover a `i18n/es/*.json`). Carry-over: se hace progresivamente en cada PR donde aparecen, pero no es bloqueante para el merge.
- **Bundle analyzer en CI**. Útil pero no bloqueante. Carry-over.
- **Self-hosting de Google Fonts** (Fraunces, Geist). Carry-over para mejora GDPR/offline.
- **Tests de carga / performance budgets**. Carry-over.

## Stack

- React 19.1.1 + React DOM 19.1.1
- Vite 7.1.9 + TypeScript 5.9.3 strict
- Tailwind v4.1.14 + tailwind-merge 3.3.1 + tailwind-variants 3.1.1 + cva 0.7.1
- shadcn/ui style `new-york` + Radix UI primitives (17 paquetes ya instalados)
- react-router-dom 7.9.4 (data router)
- TanStack Query 5.x (a instalar) + TanStack Table 8.21.3
- react-hook-form 7.65 + Zod 4.1.12 + @hookform/resolvers 5.2
- lucide-react 1.8.0 (único icon set)
- sonner 2.0.7 (toasts) + cmdk 1.1.1 (command palette)
- i18next 25.6 + react-i18next 16.0
- Vitest 3.2.4 + @testing-library/react (a instalar) + MSW (a instalar)
- Playwright 1.56 (E2E)
- Storybook 9.1.10 + addon-a11y + addon-vitest

## Comandos

```bash
# Levantar app
docker compose up --build

# Codegen tipos backend (requiere docker up)
cd frontend && pnpm codegen

# Build limpio
cd frontend && pnpm build

# Tests
cd frontend && pnpm test               # Vitest
cd frontend && pnpm test:coverage      # cobertura
cd frontend && pnpm test:e2e           # Playwright
cd frontend && pnpm storybook          # docs vivo

# Quality gates
cd frontend && pnpm typecheck
cd frontend && pnpm lint
cd frontend && pnpm format:check
```

## Estructura del proyecto (carpetas afectadas)

```
frontend/                                  ← todo el FE
├── src/
│   ├── api/                               ← NUEVO (PR 2)
│   ├── components/{primitives,layout,feedback,story,form,data,navigation,evaluator,onboarding}/ ← NUEVO (PRs 3-8)
│   ├── pages/{public,app,admin}/          ← REORG (PRs 4-8)
│   ├── hooks/                             ← NUEVO (PR 1, hooks movidos de lib/)
│   ├── schemas/                           ← NUEVO (PRs 2, 4, 5, 7)
│   ├── types/                             ← NUEVO (PR 2)
│   ├── providers/                         ← NUEVO (PR 2)
│   ├── test/                              ← NUEVO (PR 2)
│   ├── lib/                               ← LIMPIO (PRs 1, 8 — sin hooks, sin api.ts)
│   └── styles/                            ← OPCIONAL (split de index.css si crece >500 LOC)
├── tests/e2e/                             ← Playwright (PRs 4-8)
├── components.json                         ← sin cambios
├── tailwind.config.cjs                     ← extender theme si hace falta
├── .prettierrc.json                        ← NUEVO (PR 1)
├── .prettierignore                         ← NUEVO (PR 1)
├── eslint.config.js                        ← update con jsx-a11y (PR 1)
├── scripts/codegen-openapi.mjs             ← NUEVO (PR 1)
└── package.json                            ← deps + scripts

assets/mocks/                               ← NUEVO (PR 1+, mocks por página)
docs/specs/2026-05-17-fe-architecture/      ← este SDD
docs/specs/2026-05-XX-fe-arch-prN-<slug>/   ← SDD por PR (creado al arrancar cada PR)
```

## Estilo de código

- **Cero `style={{}}` inline** salvo casos justificados con comentario WHY.
- **`cn()`** siempre para clases dinámicas.
- **`tailwind-variants`** para componentes con >2 variants; CVA solo para los que genera shadcn CLI.
- **Imports absolutos `@/...`** entre módulos top-level (pages, components, hooks, api).
- **Forms con react-hook-form + Zod resolver**; cero `useState` por field.
- **Mutations con `useMutation` de TQ** + toast on success/error.
- **Loading state**: skeleton por default; spinner solo para acciones puntuales.
- **A11y**: cada interactive necesita `aria-label` o texto visible + `focus-visible:ring`. Live regions con `role="status"`/`aria-live="polite"`.
- **Comentarios solo cuando el WHY no es obvio** (regla del proyecto).
- **i18n**: nuevo JSX no tiene strings hardcoded; siempre `t("ns.key")`.
- **Errores tipados**: `ApiError` ya existe; no string-sniff sobre detalles.

## Estrategia de testing

- **Unit (Vitest + Testing Library)**: componentes nuevos con stories y casos críticos. Coverage target del refactor: >50% al final del PR 8.
- **Integration**: páginas refactorizadas con MSW handlers (renderWithProviders helper).
- **E2E (Playwright)**: 6 flows críticos:
  1. Login + registro + logout
  2. Evaluator-public (fingerprint → preset → pair → scoring → submit)
  3. Generación de cuento (wizard completo)
  4. Edición con marcas en MisGeneraciones
  5. Scoring propio en Evaluacion
  6. Admin metrics (dashboard load + drill-down)
- **A11y**: axe-core en Storybook (addon) + run manual con `VITE_AXE=true` en cada PR.
- **Visual regression**: queda preparado vía Storybook (Chromatic opcional fuera de scope).

## Límites

- **Siempre**: `pnpm typecheck` + `pnpm lint` + `pnpm test` + `pnpm build` antes de cada commit con cambios sustantivos. Cada PR debe pasar todos los gates antes del merge.
- **Preguntar primero**: agregar dependencias nuevas más allá de las listadas; tocar tokens del DS (`@theme` en index.css); cambiar la estructura del API client (interceptores, error handling); modificar el routing principal (`App.tsx` shape); cualquier cambio que toque el backend Python.
- **Nunca**: bumpear `FLOW_VERSION` (no estamos en prod); `--no-verify` en commits; agregar `Co-Authored-By` en commits; commitear secrets; mergear sin OK explícito del humano.

## Criterios de éxito

Verificables al cierre del PR 8:

1. **Tamaño de páginas**: ninguna `pages/**/*.tsx` >350 LOC. Hoy las 5 mega-páginas suman 8503 LOC; objetivo final <2000 LOC para esas mismas 5 páginas.
2. **Cero duplicación detectable**: `npx jscpd frontend/src` reporta <2% duplicación.
3. **Tipos en sync**: `pnpm codegen && git status` → cero diff en `types/api.gen.ts` post-codegen (significa que el FE está sincronizado con el backend).
4. **Tests automáticos**: `pnpm test` con coverage >50% + `pnpm test:e2e` con 6 suites pasando.
5. **A11y**: Lighthouse a11y >=95 en /, /dashboard, /admin, /requerimiento; axe-core sin violations en cualquier story de Storybook.
6. **Quality gates**: `pnpm typecheck` 0 errors, `pnpm lint` 0 errors (jsx-a11y reglas core en error), `pnpm format:check` clean.
7. **Deps limpias**: `package.json` sin `@iconify/react`, `@tanstack/react-router`, `@types/react-router-dom`; deps "auditar" eliminadas si no se usan.
8. **Server state**: cero `fetchJson(...)` en componentes; toda llamada API via hook de `api/queries` o `api/mutations`.
9. **Mocks entregados**: `assets/mocks/` contiene al menos un HTML por cada PR de página (4-8).
10. **Docs vivas**: `frontend/DESIGN.md` + `frontend/ARCHITECTURE.md` creados y actualizados.
11. **Storybook escalado**: al menos 20 stories nuevas (una por primitive + variants de shadcn nuevos).
12. **PR audit trail**: cada PR mergeado con su carpeta SDD en `docs/specs/2026-05-XX-fe-arch-prN-<slug>/` y referenciado en la descripción del PR.

## Decisiones de scope (cerradas con el humano 2026-05-18)

- **`AdminPairs` / `AdminPairDetail`**: flujo vivo a nivel código (backend + lazy routes en `App.tsx:79,85` bajo `RequireAdmin`, endpoints `GET /api/admin/pairs` y `/{pair_id}` ya consumen las tablas normalizadas post-NORM1 vía `pair_dimension_scores`/`PairSide`), pero **huérfanos en la UI** (no hay `<Link>` ni nav item desde `Admin.tsx` ni de ningún otro lado). Decisión: **se refactorizan igual** + en PR 8 se agrega entry point en `AdminShell` (nav sidebar item "Pairs") para que sean reachable desde el dashboard.
- **`Evaluadores.tsx`**: es feature **público con auth opcional** — hay 2 modos de evaluador (uno público sin login, otro logueado). Decisión: **queda en `/evaluadores`** (no se mueve a `/admin/evaluadores`).
- **Mobile breakpoints**: **evaluator-público es obligatorio mobile** (es la URL pública para evaluadores externos). El resto: best-effort — si sale lindo en mobile mejor, pero no bloquea el merge del PR. Foco principal: desktop.
- **Workflow SDD**: **strict 4 fases por PR** (SPECIFY → PLAN → TASKS → IMPLEMENT) con OK explícito del humano entre cada una. Total: 32 check-ins a lo largo de los 8 PRs.
- **Package manager canónico**: **`pnpm`** (es lo que se usa localmente). Estado actual mixto (`package-lock.json` Y `pnpm-lock.yaml` en `frontend/`, Dockerfile usa `npm ci`) — se limpia en PR 1: eliminar `package-lock.json`, actualizar Dockerfile a `corepack enable` + `pnpm install --frozen-lockfile` + `pnpm build`. **Todos los comandos del plan/tasks que decían `npm ...` ahora son `pnpm ...`** (excepto `npx` que se mantiene porque pnpm también lo soporta).
- **Skills nuevas instaladas**: `tailwind-css-patterns` y `tailwind-design-system` (vía wshobson/agents). Se usan sistemáticamente en cada PR de UI (3, 4, 5, 6, 7, 8) como check de tokens + buenas prácticas Tailwind.

## Preguntas abiertas restantes (no bloqueantes para PR 1)

- **Densidad de tablas**: ¿`DataTable` con toggle comfortable/compact? Tu `useListDensity` insinúa que sí. **A decidir en PR 8.**
- **`OnboardingFlow`**: ¿mantenemos exacto o refactorizamos como compound component? **A decidir en PR 4.**
- **Chromatic**: ¿interesa para visual regression? (Freemium, atrapa drift en stories). **A decidir post-PR 3.**
- **Bundle analyzer**: ¿sumamos `rollup-plugin-visualizer` para monitorear bundle por PR? **A decidir en PR 1 (es low-cost).**
- **Auditar deps "opcionales"** (`lottie-react`, `react-pageflip`, `react-pdf`, `react-calendar-heatmap`, `vaul`, `embla-carousel-react`): se hace en PR 8 con grep + smoke. ¿Alguna que sí o sí querés mantener aunque no esté usada hoy?

---

**Próximo paso:** review humana de esta spec → si OK, paso a la fase PLAN (ya escrito como `plan.md` adjunto) y luego a TASKS por PR.

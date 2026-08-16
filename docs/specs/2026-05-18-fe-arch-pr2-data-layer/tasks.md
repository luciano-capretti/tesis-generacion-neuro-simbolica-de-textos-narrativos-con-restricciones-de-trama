# TASKS — PR FE-2: Capa de datos

> Granularización accionable por commit. Cada checkbox es una sub-task ejecutable.

---

## Pre-flight

- [ ] Estar parado en rama `refactor/fe-arch-pr2-data-layer` (debajo de `refactor/fe-architecture`).
- [ ] `docker compose up --build` corriendo (necesario para commits 1-2 y para smoke MCP).
- [ ] Verificar baseline verde: `pnpm typecheck && pnpm lint && pnpm build` clean.
- [ ] Re-leer `spec.md` y `plan.md` de este folder.

---

## Commit 1 — fix(api): comparar source con StorySource enum en my_counters

- [ ] Reproducir el 500 actual:
  - [ ] `docker compose up`
  - [ ] Login con MCP Playwright (`lucho.capretti@gmail.com` / `Lucho2026`)
  - [ ] Navegar a `/requerimiento`
  - [ ] DevTools → Network → confirmar `GET /api/my/counters` → 500
  - [ ] Leer stacktrace en `docker compose logs web --tail=50`
- [ ] Confirmar hipótesis (comparación enum vs string raw). Si la causa es otra, ajustar el commit acorde.
- [ ] Editar `src/domains/stories/repositories/story_repository.py`:
  - [ ] Importar `from src.core.db.enums import StorySource`
  - [ ] Cambiar firma `count_generations_by_source(..., source: str)` → `source: StorySource`
  - [ ] Verificar que el `where(StoryGeneration.source == source)` quede tipado
- [ ] Editar `src/api/routers/story.py` función `my_counters`:
  - [ ] Importar `StorySource`
  - [ ] Reemplazar `source="requerimiento"` → `source=StorySource.REQUERIMIENTO`
  - [ ] Reemplazar `source="evaluadores"` → `source=StorySource.EVALUADORES`
- [ ] Verificar:
  - [ ] `docker compose exec web ruff check src/domains/stories src/api/routers/story.py` clean
  - [ ] `docker compose exec web ruff format src/domains/stories src/api/routers/story.py`
  - [ ] `docker compose exec web python -m py_compile src/api/routers/story.py src/domains/stories/repositories/story_repository.py`
  - [ ] Curl autenticado: `curl -b cookies.txt http://localhost:8000/api/my/counters` → 200 + shape `{user, total}`
  - [ ] Smoke MCP en `/requerimiento` → Network muestra 200 en `/api/my/counters`
- [ ] Commit: `fix(api): comparar source con StorySource enum en my_counters`

---

## Commit 2 — test(stories): cobertura de count_generations_by_source + endpoint

- [ ] Verificar fixtures disponibles:
  - [ ] Confirmar que `story_generation_factory` existe en `tests/unit/conftest.py` o similar
  - [ ] Confirmar que acepta `source: StorySource`
- [ ] Crear `tests/unit/stories/test_my_counters.py`:
  - [ ] `test_count_generations_by_source_requerimiento` — factory 3 stories REQUERIMIENTO → repo cuenta 3
  - [ ] `test_count_generations_by_source_evaluadores` — factory 2 stories EVALUADORES → repo cuenta 2
  - [ ] `test_count_generations_by_source_global` — user_id=None cuenta todos
  - [ ] `test_count_generations_by_source_ignores_deleted` — soft-delete no cuenta
  - [ ] `test_my_counters_endpoint_returns_shape` — AsyncClient autenticado → 200 + shape
- [ ] Verificar:
  - [ ] `docker compose exec web pytest tests/unit/stories/test_my_counters.py -v` → 5 verde
  - [ ] `docker compose exec web pytest tests/unit/ -q` → suite sin regresión
  - [ ] `docker compose exec web ruff check tests/unit/stories/test_my_counters.py` clean
  - [ ] `docker compose exec web ruff format tests/unit/stories/test_my_counters.py`
- [ ] Commit: `test(stories): cobertura de count_generations_by_source + endpoint /api/my/counters`

---

## Commit 3 — chore(fe): AppProviders + QueryClient defaults

- [ ] Verificar deps:
  - [ ] `grep -E '@tanstack/react-query' frontend/package.json` (debería estar desde PR 1)
  - [ ] `grep -E '@tanstack/react-query-devtools' frontend/package.json` (idem)
  - [ ] Si falta alguna: `cd frontend && pnpm add @tanstack/react-query @tanstack/react-query-devtools` + `pnpm install`
- [ ] Crear `frontend/src/providers/QueryProvider.tsx`:
  - [ ] `QueryClient` con defaults del plan §3 (refetchOnMount: "always", refetchOnWindowFocus: false, retry: 1 queries / 0 mutations, staleTime: 0)
  - [ ] `<QueryClientProvider>` + `<ReactQueryDevtools>` condicional a `import.meta.env.DEV`
  - [ ] Comentario explicando por qué `refetchOnMount: "always"` (decision spec §6.3)
- [ ] Crear `frontend/src/providers/AppProviders.tsx`:
  - [ ] Composición: `ThemeProvider > AuthProvider > QueryProvider > children + AppToaster`
  - [ ] Export named `AppProviders`
- [ ] Simplificar `frontend/src/App.tsx`:
  - [ ] Reemplazar wrappers manuales por `<AppProviders>`
  - [ ] Cero cambios en el router (es lo que rompe useBlocker)
  - [ ] LOC final estimado: ~70
- [ ] Verificar:
  - [ ] `pnpm typecheck` clean
  - [ ] `pnpm lint` clean
  - [ ] `pnpm build` clean
  - [ ] `docker compose up` → app carga; devtools de TQ visible en dev (esquina inferior)
  - [ ] `pnpm build && pnpm exec vite preview --port 5174` → devtools NO aparecen (verificar bundle)
  - [ ] Smoke MCP rápido: `/`, `/dashboard`, `/admin` cargan sin regresión
- [ ] Commit: `chore(fe): AppProviders + QueryClient con defaults explícitos`

---

## Commit 4 — feat(fe): ApiClient unificado en api/client.ts

- [ ] Crear `frontend/src/api/client.ts`:
  - [ ] Mover `class ApiError` (líneas 3-13 de `lib/api.ts`) tal cual
  - [ ] Mover `parseDetail` (15-26) tal cual
  - [ ] Mover constantes `EVALUATOR_FP_STORAGE_KEY`, `EVALUATOR_FP_TTL_MS`
  - [ ] Mover `StoredFingerprint` interface, `parseStoredFingerprint`, `publicEvaluatorFingerprintHeaders`
  - [ ] **NOTA**: parsing del fingerprint queda manual (igual a hoy) — migra a Zod en commit 8
  - [ ] Función `request<T>(path, init?)`: idéntica a `fetchJson` actual, acepta `init.signal` (TQ lo pasa)
  - [ ] Exports: `request`, `ApiError`
- [ ] Crear `frontend/src/api/index.ts`:
  - [ ] `export { request, ApiError } from "./client";`
- [ ] Refactorizar `frontend/src/lib/api.ts`:
  - [ ] Borrar las definiciones movidas (ApiError, parseDetail, fingerprint helpers, fetchJson)
  - [ ] Reemplazar por: `export { ApiError, request as fetchJson } from "@/api/client";`
  - [ ] Dejar el resto del archivo (40 funciones + 72 types) intacto
- [ ] Verificar:
  - [ ] `pnpm typecheck` → 0 errors
  - [ ] `pnpm lint` clean
  - [ ] `pnpm build` clean
  - [ ] Smoke MCP en `/dashboard` y `/mis-generaciones` (consumidores de fetchJson) → funcionan idénticos
- [ ] Commit: `feat(fe): extraer ApiClient (request + ApiError + fingerprint) a api/client.ts`

---

## Commit 5 — feat(fe): query keys factory + types/api.ts derivados

- [ ] Inspeccionar `frontend/src/types/api.gen.ts` para mapear nombres reales:
  - [ ] `grep -E 'export interface (schemas|components)' frontend/src/types/api.gen.ts | head -20`
  - [ ] Confirmar nombres exactos de `MeResponse`, `StoryGenerationRead`, `ModeOption`, etc.
- [ ] Crear `frontend/src/api/keys.ts`:
  - [ ] Object `qk` con factories del plan §5 (auth, options, stories, evaluator, evaluation, admin)
  - [ ] Marcar todo como `const` (queryKey factories deben ser `readonly`)
- [ ] Reemplazar stub `frontend/src/types/api.ts`:
  - [ ] Re-exports de `Schemas = components["schemas"]`
  - [ ] Aliases tipados: `StoryGeneration`, `Me`, `ModeOption`, `AoiOption`, `PresetOption`, etc.
  - [ ] Si algún tipo no existe con el nombre esperado, mapear al nombre real de api.gen.ts
- [ ] Verificar:
  - [ ] `pnpm typecheck` clean
  - [ ] `pnpm codegen` → cero diff (idempotente)
- [ ] Commit: `feat(fe): query keys factory tipada + types/api.ts derivados de api.gen.ts`

---

## Commit 6 — feat(fe): split queries por dominio en api/queries/*

- [ ] Crear `frontend/src/api/queries/auth.ts`:
  - [ ] `useMe()` con `staleTime: 5 * 60 * 1000` (5 min)
- [ ] Crear `frontend/src/api/queries/options.ts`:
  - [ ] `useOptions()`, `useModes()`, `useAois()`, `usePresets()` con `staleTime: 30 * 60 * 1000`
- [ ] Crear `frontend/src/api/queries/stories.ts`:
  - [ ] `useMyGenerations(filters?)`, `useGeneration(id)`, `useRevisions(id)`, `useMyCounters()`
  - [ ] `staleTime: 0` para listas/detail, `30 * 1000` para counters
- [ ] Crear `frontend/src/api/queries/evaluator.ts`:
  - [ ] `useEvaluatorPresets()`, `useEvaluatorPair(presetId)`
- [ ] Crear `frontend/src/api/queries/evaluation.ts`:
  - [ ] Queries del flow `/evaluacion` (scoring propio del usuario)
- [ ] Crear `frontend/src/api/queries/admin.ts`:
  - [ ] `useAdminMetrics(range?)`, `useAdminUsers(filters?)`, `useAdminPairs()`, `useAdminUserDetail(id)`, `useAdminStoryDetail(id)`
- [ ] Cada hook:
  - [ ] Usa `qk.xxx` de `api/keys.ts`
  - [ ] Tipos input/output desde `types/api.ts`
  - [ ] Acepta `opts?: Partial<UseQueryOptions<...>>` para override
  - [ ] Pasa `signal` desde queryFn a `request`
- [ ] Verificar:
  - [ ] `pnpm typecheck` clean
  - [ ] `pnpm lint` clean
  - [ ] `pnpm build` clean (no consumidores aún)
- [ ] Commit: `feat(fe): split queries por dominio en api/queries/*`

---

## Commit 7 — feat(fe): split mutations por dominio en api/mutations/*

- [ ] Crear `frontend/src/api/mutations/auth.ts`:
  - [ ] `useLogin()`, `useRegister()`, `useLogout()` con invalidate de `qk.auth.me()`
- [ ] Crear `frontend/src/api/mutations/stories.ts`:
  - [ ] `useCreateStory`, `useUpdateMarks`, `useSubmitRefinement`, `useToggleFavorite`, `useDeleteGeneration`
  - [ ] Cada una con `invalidateQueries({ queryKey: qk.stories.all() })` (o más granular si aplica)
- [ ] Crear `frontend/src/api/mutations/evaluator.ts`:
  - [ ] `useSubmitScores`
- [ ] Crear `frontend/src/api/mutations/admin.ts`:
  - [ ] Mutations admin (toggle, delete, etc. — auditar las existentes en `lib/api.ts`)
- [ ] Mutations:
  - [ ] Sin optimistic updates (decisión spec §5.8)
  - [ ] Solo `invalidateQueries` en `onSuccess`
- [ ] Verificar:
  - [ ] `pnpm typecheck` clean
  - [ ] `pnpm lint` clean
- [ ] Commit: `feat(fe): split mutations por dominio en api/mutations/*`

---

## Commit 8 — feat(fe): schemas Zod para storage

- [ ] Crear `frontend/src/schemas/evaluator-fingerprint.ts`:
  - [ ] `evaluatorFingerprintSchema` con `fp: z.string().uuid()`, `issuedAt: z.number().int().positive()`
  - [ ] Export type inferido
- [ ] Crear `frontend/src/schemas/last-story-request.ts`:
  - [ ] Schema cubriendo campos persistidos (consultar `Requerimiento.tsx` actual para shape)
  - [ ] Helper `loadLastStoryRequest()` que hace `safeParse` y devuelve `null` si falla
  - [ ] Helper `saveLastStoryRequest(data)`
  - [ ] **NOTA**: consumer real en PR FE-7; acá solo se exporta
- [ ] Refactorizar `frontend/src/api/client.ts`:
  - [ ] `parseStoredFingerprint` usa `evaluatorFingerprintSchema.safeParse(JSON.parse(raw))`
  - [ ] Borrar el check manual de `typeof parsed.fp === "string"`
- [ ] Verificar:
  - [ ] `pnpm typecheck` clean
  - [ ] Smoke MCP en `/` → fingerprint sigue funcionando (DevTools → Application → LocalStorage muestra `tesis-evaluator-client-fingerprint` válido)
- [ ] Commit: `feat(fe): schemas Zod para evaluator-fingerprint y last-story-request`

---

## Commit 9 — test(fe): setup Vitest + MSW + renderWithProviders + tests smoke

- [ ] Verificar/crear `frontend/vitest.config.ts`:
  - [ ] `test.environment: "jsdom"`
  - [ ] `test.setupFiles: ["./src/test/setup.ts"]`
  - [ ] `test.globals: true`
- [ ] Crear `frontend/src/test/server.ts`:
  - [ ] `import { setupServer } from "msw/node"`
  - [ ] `export const server = setupServer(...handlers)`
- [ ] Crear `frontend/src/test/handlers.ts`:
  - [ ] MSW handlers para `GET /api/me` (200 + 401), `GET /api/options`, `POST /api/auth/login`, `GET /api/my/counters`
- [ ] Crear `frontend/src/test/setup.ts`:
  - [ ] Import `@testing-library/jest-dom`
  - [ ] `beforeAll(() => server.listen({ onUnhandledRequest: "error" }))`
  - [ ] `afterEach(() => server.resetHandlers())`
  - [ ] `afterAll(() => server.close())`
  - [ ] `cleanup` después de cada test (auto vía testing-library)
- [ ] Crear `frontend/src/test/render.tsx`:
  - [ ] `renderWithProviders(ui, { route?, queryClient? })`
  - [ ] Envuelve en `MemoryRouter` + `QueryClientProvider` con fresh QueryClient (retry: false, gc: 0)
- [ ] Crear tests:
  - [ ] `frontend/src/api/client.test.ts`:
    - [ ] `request<T>` happy path
    - [ ] `request<T>` lanza `ApiError` con 4xx
    - [ ] `request<T>` lanza `ApiError` con 5xx
  - [ ] `frontend/src/schemas/evaluator-fingerprint.test.ts`:
    - [ ] parse válido
    - [ ] parse rechaza string raw legacy (no JSON)
    - [ ] parse rechaza objeto con `fp` no-UUID
  - [ ] `frontend/src/api/queries/auth.test.tsx`:
    - [ ] `useMe` retorna data con MSW 200
    - [ ] `useMe` retorna error con MSW 401
- [ ] Verificar `package.json` tiene `"test": "vitest"` y `"test:coverage": "vitest run --coverage"`
- [ ] Verificar:
  - [ ] `pnpm test` → 5+ tests verdes
  - [ ] `pnpm test --run` (no watch) clean en CI mode
- [ ] Commit: `test(fe): setup Vitest + MSW + renderWithProviders + 5 tests smoke`

---

## Commit 10 — refactor(fe): AuthContext → useMe + migrar Home + Acceso + Documentacion

- [ ] Refactorizar `frontend/src/context/AuthContext.tsx`:
  - [ ] Reemplazar `useState<Me | null>` + `useEffect(fetch)` por `useMe()` query
  - [ ] `AuthState`: `{ user: data, isLoading, isAuthenticated: !!data, refresh: () => qc.invalidateQueries(qk.auth.me()) }`
  - [ ] Eliminar el effect propio de fetch
  - [ ] Borrar el `// PR 2 cleanup` comment (ya está cerrado)
  - [ ] Mover `useAuth` hook a `frontend/src/hooks/useAuth.ts` (deriva de `useMe`) **o** dejar acá si el provider sigue agregando valor
- [ ] Ajustar `frontend/src/components/RequireAuth.tsx`:
  - [ ] `if (isLoading) return <Skeleton />` antes de redirect → evita flash
  - [ ] Verificar que el redirect a `/login` sigue funcionando
- [ ] Migrar `frontend/src/pages/Home.tsx`:
  - [ ] Reemplazar fetch directo de counters por `useMyCounters()`
  - [ ] Loading state: skeleton existente
  - [ ] Error state: mostrar `—` en los números (no romper layout)
- [ ] Migrar `frontend/src/pages/Acceso.tsx`:
  - [ ] Reemplazar handlers de login/registro por `useLogin()` / `useRegister()` mutations
  - [ ] Mantener form manual (RHF + Zod entra en PR FE-4)
  - [ ] Error display: leer `mutation.error?.detail`
- [ ] Migrar `frontend/src/pages/Documentacion.tsx`:
  - [ ] Si tiene fetches: migrar; si es estática: solo verificar que renderiza en `<AppProviders>`
- [ ] Verificar:
  - [ ] `pnpm typecheck` clean
  - [ ] `pnpm lint` clean
  - [ ] `pnpm test` green
  - [ ] `pnpm build` clean
  - [ ] Smoke MCP exhaustivo con creds del user:
    - [ ] `/login` → submit válido → redirige a `/dashboard`
    - [ ] `/login` → submit inválido → muestra error
    - [ ] `/dashboard` → contadores cargan (ya con `/api/my/counters` fixeado)
    - [ ] `/documentacion` carga
    - [ ] `/mis-generaciones` carga (legacy intacto)
    - [ ] `/requerimiento` carga (legacy intacto)
    - [ ] `/evaluadores` carga (legacy intacto)
    - [ ] `/evaluacion` carga (legacy intacto)
    - [ ] `/admin` carga (legacy intacto)
    - [ ] `/` (evaluator-public) carga
  - [ ] Screenshots before/after de Home + Acceso + Documentacion (almacenar en `.playwright-mcp/` o describir en PR description)
- [ ] Commit: `refactor(fe): AuthContext usa useMe; migrar Home + Acceso + Documentacion a TanStack Query`

---

## Commit 11 — chore(fe): legacy a lib/api.legacy.ts + cerrar issue #51

- [ ] Crear `frontend/src/lib/api.legacy.ts`:
  - [ ] Header con `@deprecated` (texto del plan §C11)
  - [ ] Mover TODAS las funciones de `lib/api.ts` que no migraron a `api/queries|mutations` (las que solo consumen páginas legacy)
  - [ ] Mover los 72 types interface (los que aún no se reemplazaron en `types/api.ts`)
- [ ] Reducir `frontend/src/lib/api.ts` a re-exports:
  - [ ] `export { ApiError, request as fetchJson } from "@/api/client";`
  - [ ] `export * from "./api.legacy";`
- [ ] Borrar re-exports deprecados de PR 1:
  - [ ] `frontend/src/lib/useSimulatedProgress.ts`
  - [ ] `frontend/src/lib/useTransitionNavigate.ts`
  - [ ] `frontend/src/lib/useMediaQuery.ts`
  - [ ] Grep consumidores: `grep -rn 'from "@/lib/use\(Simulated\|Transition\|MediaQuery\)"' frontend/src/` — migrar a `@/hooks/...` si quedan
- [ ] Verificar:
  - [ ] `pnpm typecheck` clean
  - [ ] `pnpm lint` clean
  - [ ] `pnpm test` green
  - [ ] `pnpm build` clean
  - [ ] `wc -l frontend/src/lib/api.legacy.ts` — anotar LOC baseline (para tracking en PR description)
  - [ ] Smoke MCP final de las 10 rutas
- [ ] Cerrar issue:
  - [ ] `gh issue close 51 --comment "Cerrado por PR FE-2 (commit \`fix(api): comparar source con StorySource enum en my_counters\`)."`
- [ ] Commit: `chore(fe): mover legacy a lib/api.legacy.ts + borrar re-exports de PR 1`

---

## Verificación pre-PR

- [ ] Todos los commits verdes individualmente (`git log --oneline` muestra 11 commits)
- [ ] `pnpm typecheck` + `pnpm lint` + `pnpm test` + `pnpm build` clean en HEAD
- [ ] `pnpm codegen` idempotente
- [ ] `docker compose exec web pytest tests/unit/ -q` clean
- [ ] Devtools TQ visibles en dev, ausentes en `pnpm exec vite preview`
- [ ] `pnpm audit` clean
- [ ] Smoke MCP final (10 rutas + login + logout)
- [ ] Issue #51 cerrado
- [ ] Push: `git push -u origin refactor/fe-arch-pr2-data-layer`

---

## Crear PR

- [ ] `gh pr create --base refactor/fe-architecture --title "feat(fe): PR FE-2 capa de datos (TanStack Query + ApiClient + tipos generados)"`
- [ ] Description incluye:
  - [ ] Link al spec/plan/tasks
  - [ ] Lista de commits y qué hace cada uno
  - [ ] Before/after screenshots de Home + Acceso + Documentacion
  - [ ] LOC baseline de `lib/api.legacy.ts`
  - [ ] Endpoint backend fixeado (`/api/my/counters`) + referencia a issue #51 cerrado
  - [ ] Test plan: 5+ tests Vitest pasando + smoke MCP de 10 rutas

---

## STOP final

Esperando OK del usuario para arrancar IMPLEMENT (commit 1).

Una vez aprobado, los 3 archivos del SDD (`spec.md`, `plan.md`, `tasks.md`) se commitean **juntos** en UN commit (`docs(specs): SPECIFY+PLAN+TASKS del PR FE-2`) antes de arrancar implementación, siguiendo la convención cerrada en `feedback_sdd_commit_strategy.md`.

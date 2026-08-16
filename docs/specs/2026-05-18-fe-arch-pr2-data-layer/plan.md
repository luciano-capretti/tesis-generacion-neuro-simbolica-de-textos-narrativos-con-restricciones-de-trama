# PLAN — PR FE-2: Capa de datos

> Deriva de `spec.md` (este folder). Lista de commits atómicos en orden de ejecución.

---

## Estrategia

11 commits temáticos pequeños. Cada uno deja el repo en estado verde (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`). Los primeros 3 commits son setup y backend fix (pueden mergearse aunque el resto falle); los siguientes 4 construyen la capa de datos sin tocar UI; los últimos 4 migran páginas + cleanup.

Tamaño estimado total: ~1700 LOC modificadas.

```
1. fix(backend) my/counters 500
2. test(backend) cobertura del fix
3. chore(fe) deps + QueryClient defaults + AppProviders
4. feat(fe) ApiClient + ApiError unificados en api/client.ts
5. feat(fe) query keys factory + types/api.ts derivados de api.gen.ts
6. feat(fe) split queries por dominio (auth, options, stories, evaluator, evaluation, admin)
7. feat(fe) split mutations por dominio
8. feat(fe) schemas Zod (evaluator-fingerprint, last-story-request)
9. test(fe) setup Vitest + MSW + renderWithProviders + 5 tests smoke
10. refactor(fe) AuthContext.me → useMe + migrar Home + Acceso + Documentacion
11. chore(fe) mover legacy a lib/api.legacy.ts + cerrar issue #51
```

---

## Commit 1 — `fix(api): comparar source con StorySource enum en my_counters`

**Files**:
- `src/domains/stories/repositories/story_repository.py`
- `src/api/routers/story.py`

**Cambios**:
- En `count_generations_by_source`: cambiar `source: str` → `source: StorySource` y comparar con `StoryGeneration.source == source` (enum nativo).
- En `my_counters` (router): pasar `StorySource.REQUERIMIENTO` / `StorySource.EVALUADORES` en vez de strings raw.
- Importar `StorySource` desde `src.core.db.enums`.

**Verificación**:
- `docker compose exec web ruff check src/domains/stories src/api/routers/story.py` clean.
- `docker compose up` → curl autenticado a `/api/my/counters` devuelve 200 con shape esperado.
- Smoke MCP en `/requerimiento` → DevTools muestra `200` (no `500`) en `/api/my/counters`.

**No incluye tests** (siguiente commit).

---

## Commit 2 — `test(stories): cobertura de count_generations_by_source + endpoint /api/my/counters`

**Files nuevos**:
- `tests/unit/stories/test_my_counters.py`

**Tests**:
- `test_count_generations_by_source_requerimiento` — factory crea 3 stories source=requerimiento, repo cuenta 3.
- `test_count_generations_by_source_evaluadores` — factory crea 2 stories source=evaluadores, repo cuenta 2.
- `test_count_generations_by_source_global` — `user_id=None` cuenta de todos los usuarios.
- `test_count_generations_by_source_ignores_deleted` — soft-deleted no cuenta.
- `test_my_counters_endpoint_returns_shape` — AsyncClient autenticado contra `/api/my/counters` → 200, shape `{user, total}` con sub-keys `requerimiento` y `evaluadores`.

**Verificación**:
- `docker compose exec web pytest tests/unit/stories/test_my_counters.py -v` → 5 verde.
- `docker compose exec web pytest tests/unit/ -q` → suite completa sin regresión.

---

## Commit 3 — `chore(fe): instalar TanStack Query devtools + AppProviders skeleton`

**Files**:
- `frontend/package.json` (verificar que `@tanstack/react-query` + `@tanstack/react-query-devtools` están desde PR 1; si no, instalar)
- `frontend/src/providers/QueryProvider.tsx` (nuevo)
- `frontend/src/providers/AppProviders.tsx` (nuevo)
- `frontend/src/App.tsx` (simplificar)

**Cambios**:
- `QueryProvider.tsx`:
  ```ts
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnMount: "always",   // staleTime decide si refetcha
        refetchOnWindowFocus: false,
        retry: 1,
        staleTime: 0,               // override por hook
      },
      mutations: {
        retry: 0,
      },
    },
  });
  ```
  + `<QueryClientProvider>` + `<ReactQueryDevtools>` (solo si `import.meta.env.DEV`).
- `AppProviders.tsx`: composición `ThemeProvider > AuthProvider > QueryProvider > children + AppToaster`.
- `App.tsx`: reemplaza `<ThemeProvider><AuthProvider>...<AppToaster/></AuthProvider></ThemeProvider>` por `<AppProviders><RouterProvider .../></AppProviders>`.

**Verificación**:
- `pnpm typecheck` + `pnpm lint` + `pnpm build` clean.
- `docker compose up` → app sigue cargando idéntica; devtools de TQ visibles abajo a la derecha en dev.
- `pnpm exec vite preview` (después de `pnpm build`) → devtools NO aparecen (tree-shake correcto).

---

## Commit 4 — `feat(fe): ApiClient unificado en api/client.ts`

**Files**:
- `frontend/src/api/client.ts` (nuevo)
- `frontend/src/api/index.ts` (nuevo, barrel export)
- `frontend/src/lib/api.ts` (modificar: re-exportar `ApiError` + `fetchJson` desde `api/client.ts` para no romper consumidores)

**Cambios**:
- `api/client.ts`:
  - Mueve `ApiError` (línea 3-13 de `lib/api.ts`).
  - Mueve `parseDetail` (15-26).
  - Mueve fingerprint helpers (28-66). **Usa el schema Zod de evaluator-fingerprint del commit 8** — bloquea hasta que ese exista; alternativa: dejar parsing manual y reemplazar en commit 8.
    - **Decisión PLAN**: schema vive ya en commit 8; en commit 4 dejamos parsing manual igual al actual, en commit 8 lo migramos. Esto rompe orden ideal pero evita acoplar commits.
  - `request<T>(path, init?)`: misma firma que `fetchJson` actual. Acepta `AbortSignal` desde `init.signal`.
  - Export named: `request`, `ApiError`.
- `lib/api.ts` deja de definir `ApiError`/`fetchJson`/fingerprint y los re-exporta:
  ```ts
  export { ApiError, request as fetchJson } from "@/api/client";
  ```
- `api/index.ts`: `export { request, ApiError } from "./client";`

**Verificación**:
- `pnpm typecheck` → 0 errors (todos los consumidores siguen usando `fetchJson` via re-export).
- `pnpm build` clean.
- Smoke `docker compose up` → 1-2 páginas que hacen fetch siguen andando.

---

## Commit 5 — `feat(fe): query keys factory + types/api.ts derivados de api.gen.ts`

**Files**:
- `frontend/src/api/keys.ts` (nuevo)
- `frontend/src/types/api.ts` (reemplazar stub)

**Cambios**:
- `api/keys.ts`:
  ```ts
  export const qk = {
    auth: { me: () => ["auth", "me"] as const },
    options: {
      all: () => ["options"] as const,
      modes: () => ["options", "modes"] as const,
      aois: () => ["options", "aois"] as const,
      presets: () => ["options", "presets"] as const,
    },
    stories: {
      all: () => ["stories"] as const,
      list: (filters?: Record<string, unknown>) => ["stories", "list", filters ?? {}] as const,
      detail: (id: string) => ["stories", "detail", id] as const,
      revisions: (id: string) => ["stories", "detail", id, "revisions"] as const,
      counters: () => ["stories", "counters"] as const,
    },
    evaluator: {
      presets: () => ["evaluator", "presets"] as const,
      pair: (presetId: string) => ["evaluator", "pair", presetId] as const,
    },
    evaluation: { /* TBD según endpoints */ },
    admin: {
      metrics: (range?: string) => ["admin", "metrics", range ?? "all"] as const,
      users: (filters?: Record<string, unknown>) => ["admin", "users", filters ?? {}] as const,
      pairs: () => ["admin", "pairs"] as const,
    },
  } as const;
  ```
- `types/api.ts`:
  - Reemplazar el stub vacío.
  - Re-exportar tipos clave derivados de `api.gen.ts`:
    ```ts
    import type { components, operations, paths } from "./api.gen";
    export type Schemas = components["schemas"];
    export type StoryGeneration = Schemas["StoryGenerationRead"];     // confirmar nombre real
    export type Me = Schemas["MeResponse"];
    export type ModeOption = Schemas["ModeOption"];
    // ... según endpoints reales en api.gen.ts
    ```
  - Verificar nombres reales abriendo `api.gen.ts` (grep `export interface schemas`).

**Verificación**:
- `pnpm typecheck` → 0 errors.
- `pnpm codegen` corre y no cambia nada (idempotente; `api.gen.ts` no se toca).

---

## Commit 6 — `feat(fe): split queries por dominio en api/queries/*`

**Files nuevos**:
- `frontend/src/api/queries/auth.ts`
- `frontend/src/api/queries/options.ts`
- `frontend/src/api/queries/stories.ts`
- `frontend/src/api/queries/evaluator.ts`
- `frontend/src/api/queries/evaluation.ts`
- `frontend/src/api/queries/admin.ts`

**Cambios**:
- Cada archivo exporta hooks `useXxx()` que envuelven `useQuery`:
  ```ts
  // api/queries/auth.ts
  export function useMe(opts?: UseQueryOpts<Me>) {
    return useQuery({
      queryKey: qk.auth.me(),
      queryFn: ({ signal }) => request<Me>("/api/me", { signal }),
      staleTime: 5 * 60 * 1000,   // 5 min, sesión raramente cambia
      ...opts,
    });
  }
  ```
- Cubre los GET endpoints actuales del repo:
  - `auth.ts`: `useMe`
  - `options.ts`: `useOptions`, `useModes`, `useAois`, `usePresets`
  - `stories.ts`: `useMyGenerations`, `useGeneration(id)`, `useRevisions(id)`, `useMyCounters`
  - `evaluator.ts`: `useEvaluatorPresets`, `useEvaluatorPair`
  - `evaluation.ts`: queries del flow `/evaluacion` (scoring propio)
  - `admin.ts`: `useAdminMetrics`, `useAdminUsers`, `useAdminPairs`, `useAdminUserDetail`, `useAdminStoryDetail`
- Cada hook con `staleTime` explícito según tabla en `spec.md §6.3`.
- Cada hook acepta `opts` extras (override de defaults por consumidor).

**No modifica `lib/api.ts`**: las funciones legacy quedan ahí; los nuevos hooks coexisten. Ningún consumidor usa los nuevos hooks todavía (eso es commit 10).

**Verificación**:
- `pnpm typecheck` clean.
- `pnpm lint` clean.

---

## Commit 7 — `feat(fe): split mutations por dominio en api/mutations/*`

**Files nuevos**:
- `frontend/src/api/mutations/auth.ts`
- `frontend/src/api/mutations/stories.ts`
- `frontend/src/api/mutations/evaluator.ts`
- `frontend/src/api/mutations/admin.ts`

**Cambios**:
- Cada hook envuelve `useMutation` con invalidate post-success:
  ```ts
  // api/mutations/auth.ts
  export function useLogin() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: (body: LoginInput) =>
        request<Me>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: qk.auth.me() });
      },
    });
  }
  ```
- Cubre:
  - `auth.ts`: `useLogin`, `useRegister`, `useLogout`
  - `stories.ts`: `useCreateStory`, `useUpdateMarks`, `useSubmitRefinement`, `useToggleFavorite`, `useDeleteGeneration`
  - `evaluator.ts`: `useSubmitScores`
  - `admin.ts`: mutations admin (toggle, delete, etc.)
- Mutations **sin optimistic** (decisión spec §5.8). Solo invalidate.

**Verificación**: `pnpm typecheck` + `pnpm lint` clean.

---

## Commit 8 — `feat(fe): schemas Zod para storage (fingerprint + last-story-request)`

**Files nuevos**:
- `frontend/src/schemas/evaluator-fingerprint.ts`
- `frontend/src/schemas/last-story-request.ts`

**Files modificados**:
- `frontend/src/api/client.ts` (usar `evaluatorFingerprintSchema.safeParse`)

**Cambios**:
- `evaluator-fingerprint.ts`:
  ```ts
  export const evaluatorFingerprintSchema = z.object({
    fp: z.string().uuid(),
    issuedAt: z.number().int().positive(),
  });
  export type EvaluatorFingerprint = z.infer<typeof evaluatorFingerprintSchema>;
  ```
- `last-story-request.ts`: schema cubre los campos persistidos (config + characters + aois + mode + step). Si el parse falla, devolver `null`. **Consumer en PR FE-7**; acá solo se exporta para tener la pieza lista.
- `api/client.ts` `parseStoredFingerprint` usa `evaluatorFingerprintSchema.safeParse` en vez de check manual de typeof.

**Verificación**:
- `pnpm typecheck` clean.
- Smoke MCP en `/` → fingerprint sigue funcionando (revisar `localStorage` en DevTools).

---

## Commit 9 — `test(fe): setup Vitest + MSW + renderWithProviders + 5 tests smoke`

**Files nuevos**:
- `frontend/src/test/setup.ts`
- `frontend/src/test/handlers.ts`
- `frontend/src/test/server.ts`
- `frontend/src/test/render.tsx`
- `frontend/src/api/client.test.ts`
- `frontend/src/schemas/evaluator-fingerprint.test.ts`
- `frontend/src/api/queries/auth.test.tsx`
- `frontend/vitest.config.ts` (verificar existencia; crear si no existe)

**Files modificados**:
- `frontend/package.json` (asegurar `"test": "vitest"` script)

**Cambios**:
- `test/setup.ts`:
  - Import `@testing-library/jest-dom`.
  - `beforeAll(() => server.listen())`, `afterEach(() => server.resetHandlers())`, `afterAll(() => server.close())`.
- `test/handlers.ts`: handlers MSW para `GET /api/me` (200 + 401), `GET /api/options`, `POST /api/auth/login`, `GET /api/my/counters`.
- `test/server.ts`: `setupServer(...handlers)`.
- `test/render.tsx`: `renderWithProviders(ui, { queryClient?, route? })` que envuelve en `MemoryRouter` + nuevo `QueryClient` por test (retry false, no caching cross-test).
- Tests:
  - `api/client.test.ts`: request happy + ApiError 4xx + 5xx.
  - `schemas/evaluator-fingerprint.test.ts`: parse válido + inválido + legacy string raw.
  - `api/queries/auth.test.tsx`: `useMe` con MSW 200 + 401 (renderHook).

**Verificación**:
- `pnpm test` → 5+ tests verdes.
- `pnpm test:coverage` corre sin errors (no umbral mínimo todavía).

---

## Commit 10 — `refactor(fe): AuthContext → useMe + migrar Home + Acceso + Documentacion`

**Files modificados**:
- `frontend/src/context/AuthContext.tsx`
- `frontend/src/pages/Home.tsx`
- `frontend/src/pages/Acceso.tsx`
- `frontend/src/pages/Documentacion.tsx`
- `frontend/src/components/RequireAuth.tsx` (si hace falta ajustar al loading state de `useMe`)

**Cambios**:
- `AuthContext.tsx`:
  - Reemplazar `useState<Me | null>` + `useEffect(fetch)` por `useMe()` query.
  - `AuthState` ahora deriva: `{ user: data, isLoading, isAuthenticated: !!data, refresh: () => qc.invalidateQueries(qk.auth.me()) }`.
  - `useLogin` / `useLogout` mutations llaman a `qc.invalidateQueries(qk.auth.me())` automáticamente (ya está en commit 7).
- `RequireAuth.tsx`: si era `if (!user) redirect`, agregar guard `if (isLoading) return <Skeleton />` antes para evitar redirect-flash.
- `Home.tsx`: usar `useMyCounters` para los contadores REQ/EV/TOTREQ/TOTEV. Error state: mostrar `—` o "—" si query falla. Loading: skeleton.
- `Acceso.tsx`: usar `useLogin` + `useRegister` mutations (mantener form actual, solo cambiar el handler de submit).
- `Documentacion.tsx`: si tiene algún fetch, migrar; si no, solo verificar que renderiza dentro de `<AppProviders>`.

**Verificación**:
- `pnpm typecheck` + `pnpm lint` + `pnpm test` clean.
- `pnpm build` clean.
- Smoke MCP exhaustivo con creds del user:
  - `/login` → submit con `lucho.capretti@gmail.com` / `Lucho2026` → redirige a `/dashboard`.
  - `/dashboard` (Home) → contadores cargan (incluyendo `/api/my/counters` ya fixeado en commit 1).
  - `/documentacion` carga.
  - **Páginas no migradas** (`/mis-generaciones`, `/requerimiento`, `/evaluadores`, `/evaluacion`, `/admin`) siguen funcionando idénticas — verificar visualmente.
- Comparar screenshots before/after de las 3 páginas migradas.

---

## Commit 11 — `chore(fe): mover legacy a lib/api.legacy.ts + cerrar issue #51`

**Files**:
- `frontend/src/lib/api.legacy.ts` (nuevo)
- `frontend/src/lib/api.ts` (reducido a re-exports temporales)
- `frontend/src/lib/useSimulatedProgress.ts` (borrar — re-export deprecated)
- `frontend/src/lib/useTransitionNavigate.ts` (borrar)
- `frontend/src/lib/useMediaQuery.ts` (borrar)
- Consumidores que aún importan de `lib/useXxx` → migrar a `hooks/useXxx`

**Cambios**:
- Crear `lib/api.legacy.ts`:
  - Mueve TODAS las funciones que **no migraron a `api/queries|mutations`** (las que solo usan páginas legacy: getStory, listStories, etc. y todos los types `interface XxxResponse`).
  - Header en top:
    ```ts
    /**
     * @deprecated — Legacy de antes del refactor FE.
     * Cada PR de migración (FE-5..FE-8) reemplaza usos de este archivo por
     * hooks de api/queries/* + api/mutations/*. Cuando llegue a 0 LOC
     * efectivo, borrar el archivo en un commit final.
     *
     * NO agregar funciones nuevas acá. Funcionalidad nueva → api/*.
     */
    ```
- `lib/api.ts`: queda como re-export pelado:
  ```ts
  export { ApiError, request as fetchJson } from "@/api/client";
  export * from "./api.legacy";
  ```
- Borrar los 3 re-exports `lib/use*.ts` (de PR 1). Grep consumidores; deberían ser cero o muy pocos.

**Issue #51**:
- `gh issue close 51 --comment "Cerrado por PR FE-2 (commit fix(api): comparar source con StorySource enum en my_counters)."`

**Verificación**:
- `pnpm typecheck` clean.
- `pnpm lint` clean.
- `pnpm test` green.
- `pnpm build` green.
- `wc -l frontend/src/lib/api.legacy.ts` — anotar baseline para tracking en PRs futuros.
- Smoke final MCP de las 10 rutas autenticadas.

---

## Orden de dependencias

```
1 (backend fix) ─── independiente, puede ir primero o al final del backend trio
2 (backend test) ── depende de 1
3 (AppProviders) ── independiente del backend; arranca el FE
4 (ApiClient) ──── depende de 3 (necesita providers)
5 (keys + types) ─ depende de 4
6 (queries) ────── depende de 5 (usa keys + types)
7 (mutations) ──── depende de 5 (usa keys + types) — puede ir en paralelo con 6
8 (schemas Zod) ── depende de 4 (modifica ApiClient)
9 (tests setup) ── depende de 4, 6, 8
10 (migración) ─── depende de 1, 3, 6, 7, 9
11 (cleanup) ───── depende de 10
```

---

## Estado verde después de cada commit

Después de cada commit:
- `pnpm typecheck` → 0 errors
- `pnpm lint` → 0 errors
- `pnpm test` → green (a partir del commit 9)
- `pnpm build` → green
- Smoke manual rápido (al menos la página principal que toca el commit)

Si algún commit no deja el repo verde, **NO avanzar al siguiente** — fixear en el mismo commit.

---

## Verificación pre-merge

Antes del merge:
- [ ] `pnpm typecheck` + `pnpm lint` + `pnpm test` + `pnpm build` clean
- [ ] `pnpm codegen` idempotente (cero diff)
- [ ] `pnpm exec pytest tests/unit/ -q` clean en backend
- [ ] Devtools TQ visibles en dev, ausentes en `pnpm exec vite preview`
- [ ] `pnpm audit` clean
- [ ] Smoke MCP de las 10 rutas autenticadas con creds del user
- [ ] Issue #51 cerrado
- [ ] PR description con before/after de las 3 páginas migradas
- [ ] LOC de `lib/api.legacy.ts` documentado en el PR como baseline

---

## Próxima fase

TASKS — granularización por sub-tasks accionables. **STOP — esperando OK del usuario.**

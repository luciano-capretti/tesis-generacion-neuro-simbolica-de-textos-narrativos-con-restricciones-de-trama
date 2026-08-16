# SPECIFY — PR FE-2: Capa de datos (TanStack Query + API client tipado)

> Parte del refactor maestro `docs/specs/2026-05-17-fe-architecture/`.
> Rama: `refactor/fe-arch-pr2-data-layer` (sale de `refactor/fe-architecture`).
> Predecesor: PR FE-1 foundation (mergeado en `refactor/fe-architecture` el 2026-05-18).

---

## 1. Objetivo

Introducir **server state real** en el FE con TanStack Query, splittear el monolito `frontend/src/lib/api.ts` (1182 LOC, 40 funciones, 72 types) en módulos por dominio bajo `frontend/src/api/`, y **migrar 3 páginas chicas** (Home + Acceso + Documentacion) como prueba del patrón antes de tocar las mega-páginas (que viven en PRs 5-8).

Al final de este PR el FE tiene una capa de datos coherente:
- Un `ApiClient` único que centraliza fetch + fingerprint + manejo de errores.
- Queries/mutations agrupadas por dominio en `api/queries/*` y `api/mutations/*`.
- Query keys tipadas en `api/keys.ts` (factory pattern).
- TanStack Query devtools en dev (solo).
- 3 páginas usándolo end-to-end (sin regresión visual ni de comportamiento).
- Schemas Zod para los 2 valores que hoy parseamos crudo de `localStorage`.
- Setup mínimo de testing (Vitest + MSW + renderWithProviders) con 5+ tests verdes.

**Lo que NO entra**: migración de mega-páginas (MisGeneraciones, Admin, EvaluatorApp, Requerimiento, Evaluacion, Evaluadores). Esas viven en sus PRs propios (5-8) y consumen la capa que este PR construye.

---

## 2. Motivación

Hoy cada página:
1. Hace `useEffect` + `fetchJson` directo → re-fetch en cada mount, cero caché compartido entre componentes hermanos, race conditions cuando el usuario navega rápido.
2. Maneja loading/error/data a mano con 3 `useState` → boilerplate repetido en cada página, sin pattern unificado.
3. Importa tipos copiados a mano de `lib/api.ts` (1182 LOC, 72 types) → divergen del backend silenciosamente; el PR FE-1 ya generó `types/api.gen.ts` pero todavía no se usa.

Síntomas concretos en producción:
- Si entrás a `/mis-generaciones` desde `/dashboard`, refetcheás la lista entera aunque la hayas visto hace 5 segundos.
- Si el backend renombra un campo, el FE compila igual hasta que rompe en runtime (no aprovechamos los tipos generados del PR 1).
- `localStorage` de `tesis-evaluator-client-fingerprint` y `tesis-last-story-request` se parsea con `try/catch` ad-hoc, sin validación de shape — si el shape cambia, falla silenciosamente.

---

## 3. Alcance

### A. Providers + composición de top-level

- Crear `frontend/src/providers/QueryProvider.tsx`:
  - `QueryClient` con defaults sensatos (`staleTime: 30s`, `refetchOnWindowFocus: false`, `retry`: 1 para queries / 0 para mutations).
  - `<QueryClientProvider>` envolviendo children.
  - `<ReactQueryDevtools>` solo si `import.meta.env.DEV` (no bundle en prod).
- Crear `frontend/src/providers/AppProviders.tsx`:
  - Composición declarativa: `<ThemeProvider><AuthProvider><QueryProvider>{children}</QueryProvider></AuthProvider></ThemeProvider>`.
  - `<AppToaster />` montado dentro (post children) para que tenga acceso al theme.
- Simplificar `frontend/src/App.tsx` (110 LOC → ~70 LOC): usar `<AppProviders>` y dejar solo el router + `RouterProvider`.

### B. API client unificado

- Crear `frontend/src/api/client.ts`:
  - Re-exporta `ApiError` (mismo shape que hoy).
  - Función `request<T>(path, init?)` con la misma firma que `fetchJson` actual.
  - Misma lógica de fingerprint (mover desde `lib/api.ts`), mismas headers default, mismo `credentials: "same-origin"`.
  - Acepta `AbortSignal` (TanStack Query lo pasa).
  - **Único cambio funcional**: validación del fingerprint storage con Zod schema (ver punto F).
- Conserva la API pública: cualquier consumidor que hoy hace `fetchJson(...)` puede seguir haciéndolo via re-export temporal de `lib/api.ts`.

### C. Queries + mutations por dominio

Splitear `lib/api.ts` (1182 LOC, 40 funciones) en módulos bajo `frontend/src/api/`:

- `api/queries/auth.ts` — `useMe`
- `api/queries/options.ts` — `useOptions`, `useAois`, `usePresets`, `useModes`
- `api/queries/stories.ts` — `useMyGenerations`, `useGeneration(id)`, `useRevisions(id)`
- `api/queries/evaluator.ts` — `useEvaluatorPair`, `useEvaluatorPresets`, `useEvaluatorPair`
- `api/queries/evaluation.ts` — queries de scoring propio
- `api/queries/admin.ts` — métricas, users, pairs, audit
- `api/mutations/auth.ts` — `useLogin`, `useRegister`, `useLogout`
- `api/mutations/stories.ts` — `useCreateStory`, `useUpdateMarks`, `useSubmitRefinement`, …
- `api/mutations/evaluator.ts` — `useSubmitScores`
- `api/mutations/admin.ts` — mutaciones de admin

**Regla**: cada hook envuelve a `useQuery`/`useMutation`, usa keys de `api/keys.ts`, y los tipos input/output salen de `types/api.gen.ts` (vía `paths`/`components`/`operations`).

### D. Query keys tipadas

- Crear `frontend/src/api/keys.ts` con factories tipados:
  ```ts
  export const qk = {
    auth: { me: () => ["auth", "me"] as const },
    stories: {
      all: () => ["stories"] as const,
      list: (filters?: ListFilters) => ["stories", "list", filters ?? {}] as const,
      detail: (id: string) => ["stories", "detail", id] as const,
      revisions: (id: string) => ["stories", "detail", id, "revisions"] as const,
    },
    options: { … },
    evaluator: { … },
    admin: { … },
  } as const;
  ```
- Permite invalidate granular (`queryClient.invalidateQueries({ queryKey: qk.stories.all() })`).

### E. Tipos generados aprovechados

- `types/api.ts` re-exporta tipos derivados de `types/api.gen.ts`:
  ```ts
  import type { components, operations } from "./api.gen";
  export type StoryGeneration = components["schemas"]["StoryGenerationRead"];
  export type CreateStoryRequest = operations["createStory"]["requestBody"]["content"]["application/json"];
  // …
  ```
- Cada query/mutation usa estos tipos en vez de las 72 interfaces de `lib/api.ts`.
- Las 72 interfaces de `lib/api.ts` quedan como deprecation layer (re-export desde `api/types-legacy.ts`) hasta que las mega-páginas migren en PRs 5-8.

### F. Schemas Zod para localStorage

- Crear `frontend/src/schemas/evaluator-fingerprint.ts`:
  ```ts
  export const evaluatorFingerprintSchema = z.object({
    fp: z.string().uuid(),
    issuedAt: z.number().int().positive(),
  });
  export type EvaluatorFingerprint = z.infer<typeof evaluatorFingerprintSchema>;
  ```
- Crear `frontend/src/schemas/last-story-request.ts`:
  - Schema cubriendo los campos persistidos en `tesis-last-story-request` (config + characters + aois + mode + step).
  - Si el parse falla, devolver `null` (igual al comportamiento actual con `try/catch`) — el form arranca limpio.
- El client de fingerprint usa el schema. El `loadLastStoryRequest` queda **pendiente** hasta PR FE-7 (Requerimiento), pero el schema se crea ahora para que esté listo.

### G. Migración de 3 páginas piloto

Migrar a TanStack Query (cero regresión visual ni de comportamiento):

1. **`pages/Home.tsx`** — usa `useMe` (hoy via `useAuth`, sin cambio) y consume `useMyCountersSummary` o equivalente para el dashboard. Validar que mocks visuales se mantienen.
2. **`pages/Acceso.tsx`** — login/registro vía `useLogin` + `useRegister` mutations; mantener validación manual de form (RHF + Zod entra en PR FE-4).
3. **`pages/Documentacion.tsx`** — no hace fetches reales hoy (es estática); solo asegurar que renderiza dentro de `<AppProviders>` sin cambios. Si tiene algún fetch menor, migrarlo.

Criterio: ninguna de las 3 páginas debe perder funcionalidad. Comparar visualmente con `before/after` (MCP Playwright snapshot).

### H. Setup de tests

- `frontend/vitest.config.ts` ya existe o se crea acá (verificar PR 1).
- `frontend/src/test/setup.ts`:
  - Importa `@testing-library/jest-dom`.
  - Configura `cleanup` después de cada test.
  - Levanta MSW server (modo node) en `beforeAll`, `afterEach(resetHandlers)`, `afterAll(close)`.
- `frontend/src/test/handlers.ts`:
  - Handlers MSW para endpoints más usados: `GET /api/me`, `GET /api/options`, `POST /api/auth/login`, `GET /api/my-generations`.
- `frontend/src/test/render.tsx`:
  - Helper `renderWithProviders(ui, { queryClient?, route? })` que envuelve en `<MemoryRouter>` + `<QueryClientProvider>` con `QueryClient` fresh per-test.
- Tests mínimos (acceptance criteria):
  - `api/client.test.ts` — request happy path + ApiError 4xx + 5xx.
  - `schemas/evaluator-fingerprint.test.ts` — parse válido + inválido + legacy.
  - `api/queries/auth.test.tsx` — `useMe` con MSW (success + 401).
  - `pages/Acceso.test.tsx` — render con providers, no crashea.
  - `pages/Home.test.tsx` — render con providers, no crashea.

### H-bis. Fix backend `/api/my/counters` (issue #51)

- Reproducir el 500 con `curl` autenticado contra el endpoint.
- Leer stacktrace del log de `web` para confirmar causa.
- Fix probable: en `StoryRepository.count_generations_by_source` (`src/domains/stories/repositories/story_repository.py:107`), comparar `StoryGeneration.source == StorySource.REQUERIMIENTO` (enum) en vez de string raw. Mismo cambio en el caller (`src/api/routers/story.py:357`).
- Si la causa es otra (ej. `StorySource.EVALUADORES` no existe pero el repo lo pide), ajustar acorde.
- Test backend: agregar `tests/unit/stories/test_my_counters.py` con happy path autenticado + verificación de shape.
- Cerrar issue #51 con referencia al PR.

### I. Cleanup mínimo

- Borrar los 3 re-exports deprecation de `lib/use*.ts` creados en PR FE-1 (`useSimulatedProgress`, `useTransitionNavigate`, `useMediaQuery`) y migrar los pocos consumidores que queden (si quedan).
- Actualizar `lib/api.ts` con header de deprecación apuntando a `api/` y dejándolo como capa de re-export temporal.

---

## 4. Fuera de alcance

- Migración de mega-páginas (MisGeneraciones, Admin, EvaluatorApp, Requerimiento, Evaluacion, Evaluadores). Quedan para PRs 5-8.
- Optimistic updates en mutations. Las mutations de este PR son fire-and-await + invalidate. Optimistic queda para PRs posteriores donde aporte UX real.
- Suspense / streaming. TanStack Query soporta Suspense pero adoptarlo requiere boundary discipline en cada página — fuera de scope.
- Hydration / SSR. El proyecto es SPA puro, sin SSR.
- Refactor de `App.tsx` para usar `loader`/`action` de react-router-dom v7 data API. Mantenemos lazy + state-en-páginas (mezclar loaders con TQ duplica responsabilidad).
- A11y sweep — eso es PR FE-4.

---

## 5. Decisiones tomadas

| # | Decisión | Justificación |
|---|---|---|
| 1 | Defaults de QueryClient: `staleTime: 30s`, `refetchOnWindowFocus: false`, `retry: 1` queries / `0` mutations | 30s evita refetch ruidoso al cambiar de tab; sin refocus refetch para que la tesis no parezca "Twitter en vivo"; retry 1 cubre flap de red sin enmascarar bugs reales |
| 2 | Devtools solo en dev (`import.meta.env.DEV`) | Cero peso en bundle prod |
| 3 | Mantener `ApiError` con shape actual (status + detail) | Cero cambios para consumidores; suficiente para los handlers actuales |
| 4 | `lib/api.ts` queda como capa de re-export temporal, NO se borra en este PR | Las mega-páginas siguen importándolo; borrarlo bloquea todo el resto del refactor. PR FE-8 lo elimina cuando todo migró. |
| 5 | Tipos generados se exponen via `types/api.ts` (no directo de `api.gen.ts`) | `api.ts` es contrato editable; `api.gen.ts` regenera con `pnpm codegen`. Si el backend rompe, `api.ts` falla a compilar y avisa qué páginas tocar. |
| 6 | MSW corre en modo `node` para Vitest, no en browser dev | Browser mocks generan complejidad innecesaria — el dev real usa el backend real via docker; los mocks son solo de tests |
| 7 | 3 páginas piloto = Home + Acceso + Documentacion | Las más simples; cero useBlocker, cero marks, cero forms wizard. Reducen riesgo de patrón mal elegido. |
| 8 | Mutations sin optimistic en este PR | Optimistic suma complejidad antes de tener UX clara; mejor mantener fire-and-await + invalidate como baseline |
| 9 | Query keys factory `qk` en `api/keys.ts` (no scattered) | Invalidación granular tipada; refactor de keys es 1 punto vs N |
| 10 | Zod schemas viven en `schemas/`, no en `api/` | `api/` es transporte; `schemas/` es validación de boundary (storage, forms) |

---

## 6. Decisiones cerradas (responden las preguntas abiertas)

1. **`/api/my/counters` 500 → fixearlo en este PR**, no mockear. Migrar sobre un endpoint roto contamina debugging. Investigación inicial muestra que el endpoint vive en `src/api/routers/story.py:357` y llama a `StoryRepository.count_generations_by_source` con `source="requerimiento"` / `"evaluadores"` (string raw). El modelo `StoryGeneration.source` es `Mapped[StorySource | None]` con PG ENUM nativo (`story_source`). Hipótesis: comparación string raw vs ENUM falla en runtime; fix probable es comparar con `StorySource.REQUERIMIENTO` / `StorySource.EVALUADORES` en vez de strings. Smoke al fixear: `curl -b cookies.txt http://localhost:8000/api/my/counters` debe devolver 200 con el shape esperado. Issue #51 se cierra como parte de este PR.

2. **`AuthContext.me` → `useMe` en este PR**. Es el caso canónico de TQ (refetch on focus, dedupe, cache compartido). `useMe()` queda como source of truth; `useAuth` pasa a derivar de él o se elimina. Evita 2 PRs con paradigmas conviviendo.

3. **`refetchOnMount: "always"` global + `staleTime` por query** (no default ruidoso de TQ, no `false` mentiroso). `staleTime` explícito por recurso:
   - `useMe`: 5 min (sesión raramente cambia)
   - `useOptions`, `useAois`, `useModes`, `usePresets`: 30 min (configuración estable)
   - `useMyCounters`: 30 s (cambia con cada generación nueva)
   - Listas (`useMyGenerations`): 0 (siempre re-validar en mount, pero TQ dedupea concurrent)
   - Detail (`useGeneration(id)`): 0
   - Admin queries: 30 s
   Cada hook documenta su `staleTime` inline.

4. **72 types legacy → `frontend/src/lib/api.legacy.ts` con header `@deprecated`**. El conteo de LOC del archivo es señal visual del progreso del refactor; cada PR posterior baja el number; cuando llega a 0 se borra en un commit. Header in-place se vuelve ruido permanente.

5. **`AppToaster` dentro de `AppProviders`**. Si mañana un toast necesita i18n/theme/auth (caso real: "Sesión expirada" tras 401), ya está en el árbol. Default a "todo lo cross-cutting vive en AppProviders".

6. **Solo smoke tests en PR 2** ("la query monta + loading/error/data se renderea"). Los tests funcionales del login flow (form → submit → redirect) pertenecen a PR FE-4 (a11y + form refactor con RHF + Zod) donde el form se reescribe. Mezclar funcional acá infla el PR y los tests se reescribirían en PR 4 igual.

---

## 7. Criterios de aceptación (acceptance gates)

Para mergear este PR:

- [ ] `pnpm typecheck` → 0 errors
- [ ] `pnpm lint` → 0 errors
- [ ] `pnpm test` → green (5+ tests reales, no smokes vacíos)
- [ ] `pnpm build` → green sin warnings nuevos
- [ ] `pnpm codegen` corre sin diff (idempotente; backend no cambió)
- [ ] Devtools de TanStack Query visibles en dev (esquina inferior), invisibles en build prod (verificar bundle con `pnpm exec vite preview`)
- [ ] Smoke MCP Playwright con credenciales del usuario:
  - `/` (evaluator-public) carga
  - `/login` carga + login funciona + redirige a `/dashboard`
  - `/dashboard` (Home) carga + muestra contadores (o skeleton si endpoint falla)
  - `/documentacion` carga
  - `/mis-generaciones` carga (sigue usando lib/api.ts legacy → debe seguir andando idéntico)
  - `/requerimiento` carga (idem)
  - `/admin` carga (idem)
- [ ] `lib/api.ts` no se borra pero tiene header de deprecación
- [ ] Cero regresión visual en Home / Acceso / Documentacion (snapshot before/after)
- [ ] PR description con before/after screenshots de las 3 páginas migradas

---

## 8. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| `AuthContext` migrado a TQ rompe `RequireAuth` (race entre `useMe.isLoading` y guard que renderiza children) | Media | Alta | Guard explícito `if (isLoading) return <Skeleton />` antes del redirect; smoke MCP cubre el flow |
| Endpoint `/api/my/counters` devuelve 500 → Home muestra error sucio | Alta | Baja | Error boundary local + skeleton de fallback; queda visible pero contained. Issue #51 ya trackea el fix backend |
| Tipos `api.gen.ts` no coinciden con shapes reales del backend (schema OpenAPI incompleto o desactualizado) | Media | Media | `pnpm codegen` antes de tocar nada; si hay mismatch, anotar como CO en carry-over |
| Query keys diferentes en queries vs invalidations → caché no se invalida | Baja | Media | Factory `qk` única fuente de verdad; tests cubren al menos 1 invalidate por dominio |
| `MSW` choca con `fetch` polyfill de Node en Vitest | Baja | Baja | Vitest 1.x+ ya trae fetch nativo; documentar setup en `test/setup.ts` |
| Refactor de `App.tsx` rompe `useBlocker` en MisGeneraciones/Evaluacion | Baja | Alta | NO cambio el router en este PR (solo envuelvo en providers); smoke en MisGeneraciones para confirmar |
| Tests con MSW lentos por setup repetido | Baja | Baja | Server singleton en `setup.ts` con `beforeAll`/`afterAll` |
| Cualquier consumidor de `fetchJson` directo se rompe al moverlo | Baja | Media | Re-export de `fetchJson` desde `lib/api.ts` → cero cambio de import en consumidores |

---

## 9. Tamaño estimado

~1500-1800 LOC modificadas (split de `lib/api.ts` + nuevos módulos + 3 páginas migradas + tests). El PR es grande pero está dentro del rango planeado (~1200 LOC estimadas en el plan extenso; estoy contando tests + setup que el plan dejó como "incluidos").

Si crece más, evaluar splitear en 2A (capa + setup + 1 página) y 2B (otras 2 páginas + cleanup). Decisión a tomar en PLAN.

---

## 10. Out-of-scope explícito que NO debe escalar acá

- React Server Components / Next.js
- GraphQL
- WebSockets / live updates
- Service worker offline
- PWA install prompt
- Análisis de bundle (rollup-plugin-visualizer ya está en deps; usar es PR posterior)
- i18n strings nuevos (carry-over existente)
- Cualquier rediseño visual

---

## Próxima fase

PLAN. Lista de commits atómicos derivada de este SPECIFY. **STOP — esperando OK del usuario para arrancar PLAN.**

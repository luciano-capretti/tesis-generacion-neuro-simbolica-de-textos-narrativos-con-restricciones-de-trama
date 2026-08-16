# Spec: CO-18 — Refactor de `MisGeneraciones.tsx`

## Objetivo

Cerrar 3 ítems "alta prioridad" del carry-over **CO-18** que quedaron diferidos del PR FE-6:

1. **Split mecánico**: convertir `frontend/src/pages/MisGeneraciones.tsx` (2377 LOC monolíticas) en una carpeta `pages/MisGeneraciones/{index.tsx, Detail.tsx, shared.ts}` con dos componentes lazy independientes en el router.
2. **Migrar lista a `useMyGenerations`**: reemplazar el `loadList` imperativo + `useEffect` por el hook TanStack Query que ya existe.
3. **Migrar detalle a `useMyGeneration`**: reemplazar el fetch imperativo + 52 LOC de hidratación post-fetch por el hook TQ + un `useEffect` que reproduzca la hidratación cuando llega la data.

**Out of scope** (carry-over los marca explícitamente como skip o diferidos):
- Item 4: `patchMyDocument`, `setGenerationFavorite`, `postRefineSpan`, `patchLlmSuggestion`, `postHumanEvaluation` siguen imperativos (orquestación custom de `saveQueue` + state machines de refine/eval).
- Item 5: hook `useDocumentDraft` no se crea (single consumer; abstracción prematura).
- Item 6: unificar `<StoryCard>` rechazado (visuales distintos por decisión).
- Item 7: tests E2E Playwright → PR dedicado de testing.
- Item 8: `<RubricaForm tracks={[single]}>` en MisGen scoring → visuales distintos por decisión.
- Item 9: `<MarkBubble>` compound API → cuando aparezca un 3er consumer.
- Item 10: tests con count-assertions frágiles → barrido aparte.

## Supuestos

1. Carpeta de spec en `docs/specs/2026-05-19-co-18-misgen-refactor/` (slug = sufijo de la rama umbrella).
2. Idioma de artefactos SDD: español (override del repo).
3. Rama umbrella `chore/co-18-misgen-refactor` actúa como integrador y se mergea a `main` al final.
4. 3 sub-PRs (`chore/co-18-split`, `chore/co-18-list-tq`, `chore/co-18-detail-tq`) apuntan a la umbrella; merge incremental antes de pasar al siguiente.
5. Los hooks `useMyGenerations`, `useMyGeneration` ya existen en `frontend/src/api/queries/stories.ts` — no se reescriben, sólo se consumen.
6. **Visual idéntico**: ninguno de los 3 sub-PRs cambia un pixel del render. Es refactor estructural + migración de patrón de fetch, nada más.

## Stack

Sin cambios. Reutilizamos lo del repo:

- Frontend: React 19 + TypeScript 5 + Vite + TanStack Query v5 + React Router v6 + React Hook Form + Zod + Vitest + Storybook 8.
- shadcn/ui ya migrado a ref-as-prop (PR-C del batch anterior).

## Comandos

```bash
# Frontend
cd frontend
pnpm tsc --noEmit                    # typecheck
pnpm vitest run                      # unit tests + storybook tests
pnpm build                           # build prod, valida chunk splitting

# Docker (rebuild si cambia FE)
docker compose up --build -d
docker compose exec web pytest tests/unit/ -q   # backend regression
```

## Estructura del proyecto

Cambios principales:

```
frontend/src/pages/
  MisGeneraciones.tsx                     ← BORRAR al final del PR-A

frontend/src/pages/MisGeneraciones/       ← NUEVA carpeta (PR-A)
  index.tsx        ~900 LOC               ← lista (default export)
  Detail.tsx       ~1400 LOC              ← detalle (default export, lazy-importable)
  shared.ts        ~150 LOC               ← tipos + helpers puros + constantes

frontend/src/App.tsx
  /mis-generaciones                       → lazy(() => import("./pages/MisGeneraciones"))
  /mis-generaciones/:generationId         → lazy(() => import("./pages/MisGeneraciones/Detail"))

docs/specs/2026-05-19-co-18-misgen-refactor/   ← NUEVA carpeta (Fase 0)
  spec.md, plan.md, tasks.md
```

## Estilo de código

Sin cambios en convenciones — seguir `frontend/DESIGN.md` + skill `vercel-react-best-practices`.

**Decisiones técnicas concretas para este refactor**:

- **`useQuery` con offset** para la lista (NO `useInfiniteQuery`):
  ```tsx
  const params = { limit, offset, q: qDebounced, modeId, ... };
  const listQ = useMyGenerations(params, { keepPreviousData: true });
  ```
  Razón: la UI actual usa paginación numérica discreta; `useInfiniteQuery` cambiaría UX (infinite scroll) y viola `feedback_refactor_preserve_visual`. No hay precedente de `useInfiniteQuery` en el repo.

- **Hidratación de detail INLINE en `Detail.tsx`** (NO hook `useDetailHydration`):
  ```tsx
  const detailQ = useMyGeneration(generationId);
  useEffect(() => {
    if (!detailQ.data) return;
    // los 7 setStates de hidratación: lead reckoning, marks remap, scores merge, baseline, reset UI
  }, [detailQ.data]);
  ```
  Razón: 7 setStates locales tocan estado interno de Detail; extraer a hook obliga a devolver setters o context, añade indirección sin ganancia (single consumer).

- **5 mutations siguen imperativas** (`patchMyDocument`, `setGenerationFavorite`, `postRefineSpan`, `patchLlmSuggestion`, `postHumanEvaluation`):
  - `patchMyDocument` lo envuelve `saveQueue` con coalesce/retry/dequeue + toast categorizado por `diffAuxVsBaseline`. `useMutation` plano no captura ese flujo.
  - Las otras 4 son flow-coupled con state machines locales (`refineState`, `evalSaveState`).

## Estrategia de testing

- **Sin tests nuevos** para los 3 sub-PRs. Es refactor estructural; los tests existentes deben seguir pasando.
- Cada sub-PR corre `pnpm tsc --noEmit` + `pnpm vitest run` + `pnpm build` antes de mergear a umbrella.
- **Smoke Playwright manual** post-rebuild docker:
  - PR-A: navegar lista ↔ detalle, lazy chunk se carga (DevTools network).
  - PR-B: filtros (mode + dateRange + favorites) + búsqueda con debounce + paginación + banner offline.
  - PR-C: cargar detalle → título + lead + marks alineados + scores hidratados; editar + guardar; volver a lista preserva caché.
- Tests E2E Playwright (item 7 del CO-18) **fuera de scope**.

## Límites

**Siempre**:
- `pnpm tsc --noEmit` + `pnpm vitest run` clean antes de cada commit FE.
- Commit como `Luciano Capretti <lucho.capretti@gmail.com>` sin trailer `Co-Authored-By`.
- Cada sub-PR referencia el spec + lista qué item de CO-18 cierra.
- Mergear `chore/co-18-*` → `chore/co-18-misgen-refactor` antes del siguiente sub-PR.
- Smoke manual obligatorio antes de cada merge a umbrella.

**Preguntar primero**:
- Si emerge una refactorización adicional que cierre items 4-10 del CO-18 (carry-over los marca como skip pero tal vez vale aprovechar el momento).
- Si la hidratación post-detail-fetch necesita ajustes funcionales (no sólo migración de mecánica).
- Si aparece divergencia visual al hacer split (debería ser cero — si hay, pausar).

**Nunca**:
- Cambiar UX de paginación (no introducir infinite scroll).
- Tocar `patchMyDocument` / `saveQueue` (regresión grave esperable).
- Modificar el toast categorizado por `diffAuxVsBaseline`.
- Reescribir state machines de refine o evaluación.
- Bumpear `FLOW_VERSION` (app pre-prod).
- Mergear sub-PR sin OK explícito (`feedback_merge_authorization`).
- Borrar archivos sin grep previo de imports.

## Criterios de éxito

1. **`MisGeneraciones.tsx` ya no existe**; en su lugar está `MisGeneraciones/{index.tsx, Detail.tsx, shared.ts}` cada uno con LOC dentro del rango target (~900 / ~1400 / ~150).
2. **`App.tsx` tiene 2 imports lazy independientes** para `/mis-generaciones` y `/mis-generaciones/:generationId`.
3. **`useMyGenerations` es la fuente de items + total + loading + error** en el index; `loadList` y los 4 useState (`items`, `listLoading`, `listError`, `listTotal`) ya no existen.
4. **`useMyGeneration` es la fuente del detail data**; el `useState<MyGenerationDetail | null>` se elimina; un `useEffect([detailQ.data])` reproduce los 7 setStates de hidratación.
5. **`pnpm tsc --noEmit` clean** + **`pnpm vitest run` verde** + **`pnpm build` clean** en cada sub-PR.
6. **Smoke manual sin regresiones**: lista navega a detail, detail carga con marks/scores correctos, guardar funciona (saveQueue intacto), refine + evaluación funcionan, offline funciona, back-nav preserva caché.
7. **`carry-over.md` marca CO-18 items 1+2+3 como ✅ cerrados** con referencia al PR umbrella.
8. **3 sub-PRs A/B/C mergeados a umbrella**; PR umbrella → main con merge limpio (sin conflictos).

## Preguntas abiertas

- **Granularidad de commits en PR-A**: ¿commits separados por paso de extracción (move → shared → split Detail → routing) o un solo commit grande? Decisión durante PR-A: commits separados ayudan al review, pero si el move puro crea ruido (renames detectados como add+delete), evaluar `--follow`.
- **`setGenerationFavorite` optimistic update**: hoy es local sobre `items` (state local). Post-PR-B, `items` viene de TQ — la optimistic update debe ir vía `queryClient.setQueryData` o el `onMutate` de `useToggleFavorite` ya existente. Decisión durante PR-B.
- **Caché del detail al volver a lista**: TQ ya cachea por default. Verificar que el back-nav del browser no fuerza refetch (debería ser instant load).

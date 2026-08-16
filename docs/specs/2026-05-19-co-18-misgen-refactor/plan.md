# Plan: CO-18 — Refactor de `MisGeneraciones.tsx`

Referencia: [`./spec.md`](./spec.md).

## Resumen ejecutivo

3 sub-PRs secuenciales sobre la rama umbrella `chore/co-18-misgen-refactor`. Orden: **A → B → C**, merge a umbrella entre cada uno.

```
chore/co-18-misgen-refactor (umbrella)
    │
    ├── chore/co-18-split           (PR-A: item 1 — split mecánico)
    ├── chore/co-18-list-tq         (PR-B: item 2 — lista a useMyGenerations)
    └── chore/co-18-detail-tq       (PR-C: item 3 — detail a useMyGeneration)
```

## Por qué este orden

- **A primero** — el split mecánico es un prerequisito limpio. Después de A, `index.tsx` y `Detail.tsx` viven separados; los PRs siguientes tocan UN solo archivo cada uno.
- **B segundo** — la lista es la mitad más chica y más aislada. `useMyGenerations` ya existe, mapeo directo de params. Sin riesgo de tocar saveQueue/refine/eval.
- **C último** — el detalle tiene la lógica más densa (hidratación + saveQueue + refine + eval). Hacerlo último permite consolidar A+B en umbrella primero y aislar el riesgo en su propio PR.

## Inventario de estado (de la exploración)

### Estado **shared** (lista + detalle ambos lo usan)

- `useTranslation` → `t`
- `useNavigate` → `navigate`
- `useParams<{ generationId?: string }>` → routing
- `useSearchParams` → URL como source-of-truth de filtros/view
- `useAuth` → `user`
- `useIsMobile`
- `pendingSavesCount`, `isOffline` → globales (`saveQueue` API + `navigator.onLine`)

### Estado **list-only** (10 useState + 2 hooks)

- `items`, `listError`, `listLoading`, `listView`, `hasExplicitView`, `listTotal`
- `qInput`, `qDebounced`
- `useListDensity` (preferencia UI)
- `useMyGenerationsModes` (TQ ya existente)

### Estado **detail-only** (~22 useState + 8 refs + 3 hooks)

- Data: `detail`, `detailError`, `detailLoading`
- Editor: `draftText`, `titleDraft`, `aux` (marks + notes)
- Save: `saveState`, `evalSaveState`, `baseline`, `hasSavedDraftOnce`, `unsavedIntent`
- Selection/mark: `selectionBubble`, `marksPinned`, `bubbleRefineError`
- Refine: `refineState`, `refineBusy`, `refineClosing`
- Eval: `scores`
- Revisions: `selectedRevId`
- Refs (8): `storyInputRef`, `markBubbleRef`, `annotationsAsideRef`, `previewArticleRef`, `refineStateRef`, `refineAcceptedSuggestionRef`, `refineCloseTimerRef`, `refinePendingPreviewRef`
- Hooks: `useDocumentRevisions`, `useDocumentRevision`, `useBlocker`

## PR-A — Split mecánico (CO-18 item 1)

### Estructura final

```
frontend/src/pages/MisGeneraciones/
  index.tsx        ~900 LOC   lista (default export)
  Detail.tsx       ~1400 LOC  detalle (default export)
  shared.ts        ~150 LOC   tipos + helpers puros + constantes
```

### Contenido de `shared.ts`

**Tipos** (re-exports limpios desde `@/lib/api`):
- `MyGenerationItem`, `MyGenerationDetail`, `MyGenerationsPage`, `MyGenerationsQuery`
- `StoryBodyAux`, `MarkRange`, `NoteEntry`
- Locales: `BaselineSnapshot`, `RefineState`, `SaveState`, `UnsavedIntent`, `MarkBubbleState`

**Helpers puros** (movidos desde `MisGeneraciones.tsx:126-284`):
- `buildAuxJson(aux: StoryBodyAux): unknown`
- `diffAuxVsBaseline(base: unknown, current: StoryBodyAux): { notesChanged, marksWithNoteChanged, marksWithoutNoteChanged }`
- `buildScoresJson(scores: Record<string, number>): unknown`
- `editorJsonFromPlain(text: string): unknown`
- `normalizeAux(input: unknown): StoryBodyAux`
- `shiftMarksAfterReplace(marks: MarkRange[], from: number, to: number, replacement: string): MarkRange[]`
- `requestPayloadFromStored(stored: unknown): StoryRequestPayload | null`
- `localOffsetIn(node: Node, container: HTMLElement): number`
- `previewPlainFromDraft(draft: string, title: string): { lead: number; plain: string }`
- `recomposeStoryWithTitleLine(body: string, title: string): string`
- `remapMarksAfterLeadChange(marks: MarkRange[], lead0: number, lead1: number): MarkRange[]`
- Helper nuevo: `mergeScores(defaults: Record<string, number>, override?: Record<string, number>): Record<string, number>`

**Constantes**:
- `PAGE_SIZE = 10`, `SHELF_LIMIT = 500`
- `MODE_OPTIONS`, `DEFAULT_SCORES`
- Keys de localStorage: `LS_LIST_VIEW`, `LS_DENSITY`

### Contenido de `index.tsx` (lista, default export)

Hooks shared + list-only. Mantiene `loadList` imperativo (la migración a TQ es PR-B). Render: toolbar + filtros + grid/shelf + paginación + banner offline.

### Contenido de `Detail.tsx` (detalle, default export)

Hooks shared + detail-only. Mantiene `getMyGeneration` imperativo + hidratación inline (migración es PR-C). Render: header + editor + MarkBubble + RubricaForm inline + SaveBar + UnsavedModal + revisions sidebar.

### Cambio de routing (`frontend/src/App.tsx:34-39`)

```tsx
// Antes
{ path: "/mis-generaciones/:generationId", lazy: () => import("./pages/MisGeneraciones") }
{ path: "/mis-generaciones",                lazy: () => import("./pages/MisGeneraciones") }

// Después
const MisGeneraciones      = lazy(() => import("./pages/MisGeneraciones"));
const MisGeneracionDetail = lazy(() => import("./pages/MisGeneraciones/Detail"));
{ path: "/mis-generaciones",                element: <MisGeneraciones /> }
{ path: "/mis-generaciones/:generationId", element: <MisGeneracionDetail /> }
```

(Si la sintaxis exacta usa `lazy: async () => ({ Component })`, mantener ese shape — sólo cambia el target import.)

### Orden de commits dentro de PR-A

1. `mv frontend/src/pages/MisGeneraciones.tsx frontend/src/pages/MisGeneraciones/index.tsx` + actualizar imports relativos. Commit: `refactor(misgen): move a carpeta como index.tsx (no functional change)`.
2. Crear `shared.ts` con helpers + tipos + constantes; actualizar `index.tsx` para importar desde `./shared`. Commit: `refactor(misgen): extract shared.ts con helpers puros y tipos`.
3. Copiar el bloque detail completo a `Detail.tsx` como default export; borrar branch detalle de `index.tsx`. Commit: `refactor(misgen): split Detail.tsx como componente separado`.
4. Actualizar `App.tsx` con los 2 lazy imports. Commit: `refactor(misgen): rutas con 2 lazy imports independientes`.

### State sharing post-split

No hay props entre `index` y `Detail` — son **hermanos en el router**. Cada uno consume sus propios hooks (`useAuth`, `useSearchParams`, etc.). `pendingSavesCount` e `isOffline` los lee cada componente vía sus propios listeners.

### Verificación PR-A

- `pnpm tsc --noEmit` clean.
- `pnpm vitest run` verde.
- `pnpm build` con chunks separados visibles (un chunk para index, otro para Detail).
- Smoke manual: `/mis-generaciones` carga lista → click row → `/mis-generaciones/:id` carga detalle → DevTools network muestra el chunk de Detail descargándose la primera vez.

## PR-B — Lista a `useMyGenerations` (CO-18 item 2)

### Mapeo

```tsx
// pages/MisGeneraciones/index.tsx
const params = {
  limit: listView === "shelf" ? SHELF_LIMIT : PAGE_SIZE,
  offset: listView === "shelf" ? 0 : (page - 1) * PAGE_SIZE,
  q: qDebounced || undefined,
  modeId: selectedMode || undefined,
  createdAfter: createdAfterIso,
  order: orderParam,
  favorites: favoritesParam || undefined,
};
const listQ = useMyGenerations(params, { keepPreviousData: true });
const items     = listQ.data?.items ?? [];
const listTotal = listQ.data?.total ?? 0;
const listLoading = listQ.isLoading;
const listError = listQ.error;
```

### Cosas que se eliminan

- `useState` para `items`, `listLoading`, `listError`, `listTotal`.
- Función `loadList` completa (líneas 650-688).
- `useEffect` con deps `[user, navigate, qDebounced, selectedMode, ...]` que la disparaba.
- `AbortController` manual para race conditions (TQ lo maneja).

### Cosas que se mantienen

- `qInput`/`qDebounced` (UX de debounce de typing — TQ no lo hace).
- `listView`, `hasExplicitView`, `useListDensity` (preferencias UI).
- `useMyGenerationsModes` (otro hook TQ, ya en uso).
- `useSearchParams` como source-of-truth (TQ deriva params, no al revés).

### 401 redirect

Hoy en el catch de `loadList`. Mover a:
```tsx
useEffect(() => {
  const err = listQ.error;
  if (err?.status === 401) navigate("/login");
}, [listQ.error]);
```

### Optimistic update de favorito (decisión durante implementación)

Hoy `setGenerationFavorite` hace setState sobre `items` local. Post-PR-B, `items` viene de TQ. Dos opciones:
- (a) `queryClient.setQueryData(qk.stories.list(params), prev => ...)` en el callback.
- (b) Usar el `useToggleFavorite` hook (si existe) con `onMutate` optimistic.

Validar al implementar; default (a) si no hay hook listo.

### Verificación PR-B

- `pnpm tsc --noEmit` + `pnpm vitest run` clean.
- Smoke manual:
  - Lista carga, paginación funciona.
  - Cambiar filtro mode → refetch con nuevo query key.
  - Búsqueda con debounce 300ms → TQ refetch.
  - Toggle favorito → optimistic update sin race.
  - Banner offline al desconectar red.
  - Back-nav desde detail preserva la lista en caché.

## PR-C — Detalle a `useMyGeneration` + hidratación (CO-18 item 3)

### Esqueleto

```tsx
// pages/MisGeneraciones/Detail.tsx
const { generationId } = useParams<{ generationId: string }>();
const detailQ = useMyGeneration(generationId!);
const detail = detailQ.data ?? null;   // alias para minimizar diff en call sites

useEffect(() => {
  const d = detailQ.data;
  if (!d) return;
  // Replica de líneas 710-783 actuales:
  const docTitle = (d.documentTitle ?? "").trim();
  const initialRaw = d.bodyPlain ?? d.storyText;
  const { lead: lead0 } = previewPlainFromDraft(initialRaw, docTitle);
  const normalized = recomposeStoryWithTitleLine(initialRaw, docTitle);
  const { lead: lead1 } = previewPlainFromDraft(normalized, docTitle);
  const auxNorm = normalizeAux(d.bodyAuxJson);
  const marksLoaded = remapMarksAfterLeadChange(auxNorm.marks, lead0, lead1);
  const initialScores = mergeScores(DEFAULT_SCORES, d.lastHumanEvaluation?.scores);

  setDraftText(normalized);                       // 1
  setTitleDraft(docTitle);                        // 2
  setAux({ ...auxNorm, marks: marksLoaded });     // 3
  setScores(initialScores);                       // 4
  setBaseline({
    draftText: normalized,
    titleDraft: docTitle,
    auxJson: buildAuxJson(auxNorm),
    scoresJson: buildScoresJson(initialScores),
  });                                              // 5
  setHasSavedDraftOnce(false);                    // 6
  setSaveState("idle");                           // 7
  setEvalSaveState("idle");
}, [detailQ.data]);
```

### Loading/error

- `detailQ.isLoading` → mismo skeleton que hoy.
- `detailQ.error` → mismo banner de error (con el mensaje desde `ApiError`).

### Lo que se elimina

- `useState<MyGenerationDetail | null>(null)` para `detail`.
- `useState(true)` para `detailLoading`.
- `useState<Error | null>(null)` para `detailError`.
- `useEffect` con IIFE async que llamaba `getMyGeneration` + try/catch.

### Lo que sigue imperativo (item 4 del carry-over)

- `patchMyDocument` (envuelto en saveQueue).
- `setGenerationFavorite`.
- `postRefineSpan` (state machine refine).
- `patchLlmSuggestion`.
- `postHumanEvaluation` (state machine eval).

### Verificación PR-C

- `pnpm tsc --noEmit` + `pnpm vitest run` clean.
- Smoke manual obligatorio (alto riesgo):
  - Cargar detalle: título + lead alineados, marks en posición correcta, scores hidratados desde `lastHumanEvaluation`.
  - Editar texto, agregar mark con nota, evaluar → guardar: saveQueue + toast correcto.
  - Forzar offline → modificar texto → guardar: banner offline + queue persiste + flush al reconectar.
  - Refine span en un mark: preview → accept → texto actualizado + marks re-mapeadas.
  - Refine span: preview → reject → texto sin cambios.
  - Evaluación: `RubricaForm` carga scores hidratados, save responde, badge "guardado" aparece.
  - Volver a lista (back-nav): caché del detail se preserva (instant load al re-entrar).

## Riesgos y mitigaciones

| Riesgo | Probabilidad | Mitigación |
|--------|--------------|------------|
| Acoplamiento oculto del estado "shared" (refs/closures sobre `user`) que falla post-split | Baja | Grep exhaustivo en PR-A: cada `useRef`/`useState` se verifica antes de extraer. Si un ref de detail se lee en JSX de lista, pausar y discutir. |
| Regresión en `saveQueue` (enqueue antes de PATCH, dequeue en success) | Baja | PR-C **no toca** `patchMyDocument` ni `saveQueue` — sólo cambia la fuente del payload inicial. El `useEffect` resetea `saveState` a "idle" igual que la línea 781 actual. |
| Regresión en máquinas de estado de marks/refine | Media | Todos los useState/refs de refine y marks intactos en Detail; sólo cambia el dispatch inicial. Smoke manual obligatorio: refine accept + reject + cancel + mark con nota + cambio de color. |
| Race entre hidratación e input del usuario | Baja | Mismo riesgo que hoy. El `useEffect([detailQ.data])` sólo corre cuando llega data; guard de `hasSavedDraftOnce` se mantiene. |
| Optimistic update de favorito rompe con TQ (PR-B) | Media | Validar durante PR-B con `queryClient.setQueryData` o `useToggleFavorite`. Smoke obligatorio: toggle 3 veces seguidas + recargar página. |
| Lazy boundary rompe `useNavigate` | Muy baja | `Detail.tsx` es componente top-level del router; los hooks viven en su nivel raíz. |
| Chunk de Detail no se separa (Vite combina todo) | Baja | `pnpm build` muestra los chunks. Si Detail queda en el chunk de index, verificar el `lazy()` en App.tsx. |

## Verificación entre fases

Antes de mergear cada sub-PR a la umbrella:

**PR-A (split mecánico)**
- `pnpm tsc --noEmit` clean.
- `pnpm vitest run` 134/134 + 42 stories pasan.
- `pnpm build` con 2 chunks separados (index + Detail).
- Smoke Playwright: navegar lista → detail → back; lazy chunk se descarga la primera vez.

**PR-B (lista TQ)**
- `pnpm tsc --noEmit` clean.
- `pnpm vitest run` verde.
- Smoke Playwright: filtros + paginación + favorito + búsqueda + offline.

**PR-C (detail TQ)**
- `pnpm tsc --noEmit` clean.
- `pnpm vitest run` verde.
- Smoke manual completo de detail (cargar + editar + guardar + refine + eval + back-nav).

**Umbrella → main (cierre final)**
- Todo lo anterior.
- `docs/specs/2026-05-19-co-18-misgen-refactor/{spec,plan,tasks}.md` versionados.
- `docs/process/carry-over.md` marca CO-18 items 1+2+3 como ✅ cerrados.
- Backend regression: `docker compose exec web pytest tests/unit/ -q` 295 verde.

## Estimaciones

| Sub-PR | Items | Tiempo estimado |
|--------|-------|-----------------|
| Fase 0 | SDD (spec + plan + tasks) | ~1 h |
| PR-A | Split mecánico (item 1) | ~3-4 h |
| PR-B | Lista a TQ (item 2) | ~1.5-2 h |
| PR-C | Detail a TQ + hidratación (item 3) | ~2.5-3 h |
| **Total** | | **~8-10 h** distribuido en 3 sesiones |

## Workflow de commits

Según `feedback_sdd_commit_strategy`: **1 commit inicial** con `spec.md + plan.md + tasks.md` juntos en la rama umbrella. Push + crear PR umbrella → `main` en **draft**.

Cada sub-PR:
- Branch desde la umbrella actualizada.
- Commits granulares por extracción/cambio (especialmente PR-A: 4 commits).
- PR apunta a `chore/co-18-misgen-refactor`, NO a `main`.
- Antes de mergear: pedir OK explícito (regla `feedback_merge_authorization`).

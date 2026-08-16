# Plan: PR FE-6 — Refactor MisGeneraciones + Evaluacion

> Fase: **PLAN**
> Spec: [`./spec.md`](./spec.md)
> Tasks (próximo): [`./tasks.md`](./tasks.md)

---

## Orden de implementación

Estricto bottom-up. Cada pieza nueva se monta + testea + storyboard antes de tocar las pages. Las pages migran solo cuando todo lo que consumen ya está disponible y verificado. Esto minimiza re-trabajo (si descubro mid-refactor que un primitive necesita ajuste de API, lo encuentro antes de haber rewriteado 1500 LOC de page).

```
1. Setup        →  agregar @tanstack/react-virtual, crear estructura vacia de carpetas
                   ────────────────────────────────────────────────
2. Primitives   →  story/MarkBubble   (refactor SelectionMarkBubble)
                   story/StoryReader  (visor + marks layer)
                   story/StoryCard    (unifica PreviewCard + MyGenListItem)
                   ────────────────────────────────────────────────
3. RevisionDiff →  refactor sin innerHTML + XSS test
                   ────────────────────────────────────────────────
4. Shelf virt   →  integrar react-virtual sin cambiar visual
                   ────────────────────────────────────────────────
5. Hooks        →  useDocumentDraft (encapsula saveQueue + auto-save)
                   ────────────────────────────────────────────────
6. Evaluacion   →  migrar a RubricaForm + StoryReader + TQ queries/mutations
                   (page mas chica primero — valida la API publica de los primitives)
                   ────────────────────────────────────────────────
7. MisGen split →  pages/MisGeneraciones/{index, Detail, shared}.tsx
                   + Detail con React.lazy en App.tsx
                   ────────────────────────────────────────────────
8. MisGen migra →  index migra a TQ + StoryCard (list)
                   Detail migra a TQ + StoryReader + MarkBubble +
                   RubricaForm (scoring propio) + UnsavedChangesGuard +
                   useDocumentDraft
                   ────────────────────────────────────────────────
8. Cleanup      →  borrar SelectionMarkBubble.tsx + PreviewCard.tsx (si MisGen ya no lo usa)
                   actualizar carry-over (cerrar XSS si era item; abrir CO-X virtualizacion si aplica)
                   ────────────────────────────────────────────────
9. Validación   →  full suite tests + typecheck + lint + build + smoke manual
```

## Dependencias y bloqueos

| Pieza | Depende de | Bloquea a |
|---|---|---|
| Setup | — | Todo lo demás |
| MarkBubble | Setup | StoryReader, Evaluacion, MisGen |
| StoryReader | MarkBubble | Evaluacion, MisGen |
| StoryCard | Setup | MisGen |
| RevisionDiff refactor | — (independiente) | MisGen (porque lo usa) |
| Shelf virt | — (independiente) | MisGen (porque lo usa) |
| useDocumentDraft | — (independiente) | MisGen |
| Evaluacion | StoryReader, MarkBubble, RubricaForm (ya existe) | — |
| MisGen | StoryReader, MarkBubble, StoryCard, RevisionDiff refactor, Shelf virt, useDocumentDraft, RubricaForm | — |

Hay paralelismo posible entre RevisionDiff / Shelf / useDocumentDraft / StoryCard (todos independientes). Como trabajo sequential, las hago en el orden listado (más rápido validar a más rápido).

## Estrategia de migración por page

### Evaluacion (más chica → primero)

**Comportamiento actual** (leyendo `pages/Evaluacion.tsx` líneas 5–60):
- Carga `getMyEvaluations({ limit: 60 })` en mount.
- Si llega con `EvaluacionLocationState` (cuento viniendo de Requerimiento), abre directamente el modo evaluación.
- 5 dims de scoring (`CRITERIA_KEYS` hardcoded — idéntico a RUBRIC_KEYS en types/evaluator.ts).
- Visor con marks + notes + export.
- Submit vía `postHumanEvaluation`.

**Migración:**
1. Reemplazar `getMyEvaluations(...)` directo por `useMyEvaluations({ limit: 60 })` (ya existe en `api/queries/stories.ts:108`).
2. Reemplazar `postHumanEvaluation` con un `useSubmitHumanEvaluation` mutation (a crear en `api/mutations/stories.ts` si no existe).
3. Reemplazar el JSX de los 5 `DotsRating` inline por `<RubricaForm tracks={[singleTrack]} />`.
4. Reemplazar el visor inline por `<StoryReader marks={...} notes={...} onSelection={...} />`.
5. Reemplazar el `useBlocker` inline + `UnsavedChangesModal` por `<UnsavedChangesGuard when={dirty} />`.
6. Eliminar `CRITERIA_KEYS` duplicado (usar `RUBRIC_KEYS` de `@/types/evaluator`).

**Verificación**: smoke en `/evaluacion` con cuento previo en `getMyEvaluations` + render del flow completo (seleccionar dim → scoring → submit).

### MisGeneraciones (más grande → después)

**Comportamiento actual** (visto en imports líneas 45–96):
- Si `/mis-generaciones` sin `:id` → lista (Shelf + filtros + toolbar).
- Si `/mis-generaciones/:id` → detail (visor + marks + rúbrica + history timeline + diff + refine + auto-save).

**Migración** (orden por riesgo, más seguro primero):
1. **List side**: reemplazar `getMyGenerations` + `getMyGenerationsModes` por `useMyGenerations` + `useMyGenerationsModes` (ya existen).
2. **Detail load**: reemplazar `getMyGeneration` + `getDocumentRevisions` por `useMyGeneration` + `useDocumentRevisions`.
3. **Mutations**: `setGenerationFavorite` → `useToggleFavorite`; `patchMyDocument` → `usePatchMyDocument`; `postRefineSpan` → `useRefineSpan`; `patchLlmSuggestion` → `useResolveSuggestion`.
4. **`MyGenerationListItem` → `<StoryCard>`** en la lista.
5. **Visor del detail → `<StoryReader>`** + `<MarkBubble>` (selección).
6. **Rúbrica propia → `<RubricaForm tracks={[singleTrack]} />`** (igual que Evaluacion).
7. **`RevisionDiff`** ya está refactoreado del paso 3.
8. **Shelf** ya está virtualizado del paso 4.
9. **`useBlocker` + `UnsavedChangesModal` → `<UnsavedChangesGuard>`**.
10. **Auto-save queue → `useDocumentDraft`** (encapsula la lógica de `lib/saveQueue` + reintentos + dirty state).
11. **Eliminar helpers que ya no se usan**: `CRITERIA_KEYS` duplicado, funciones inline movidas a `useDocumentDraft`.

**Riesgo principal**: el auto-save con offline support es funcionalmente delicado. La estrategia es **mover sin refactorizar la lógica del queue** — `useDocumentDraft` envuelve, no reescribe.

## Diseño de componentes nuevos

### `<MarkBubble>` (refactor de `SelectionMarkBubble.tsx`)

API equivalente a la actual pero usando primitives del DS:

```tsx
export interface MarkBubbleProps {
  state: SelectionBubbleState | null;  // tipo ya existente en lib/api
  onClose: () => void;
  onColor: (color: StoryMarkColor) => void;
  onNote: (color: StoryMarkColor) => void;
  onUnmark: () => void;
}
```

Internamente usa `<Popover>` de shadcn (en vez del posicionamiento manual actual con `useEffect` + `getBoundingClientRect`). Esto simplifica ~80 LOC.

### `<StoryReader>`

```tsx
export interface StoryReaderProps {
  story: string;
  marks: StoryMark[];
  notes: string;
  // Si esta presente, el reader es editable: dispara onSelection cuando
  // el user selecciona texto. Si esta ausente, el reader es read-only.
  onSelection?: (range: { start: number; end: number; text: string }) => void;
  // Opciones de display
  showNotes?: boolean;     // default true
  className?: string;
}
```

Internamente:
- Wrappea `StoryBook` (pageflip) lazy-loaded.
- Capa de marks usando `renderStoryWithMarks` (ya existe en `components/misGeneraciones/StoryMarksPreview.tsx`).
- Selection handler: usa el listener actual de `Evaluacion.tsx` (líneas ~59-130) extraído.

### `<StoryCard>`

```tsx
export interface StoryCardProps {
  cover?: string;           // URL del cover; si falta usa fallback con titulo + accent
  title: string;
  subtitle?: string;        // ej. "Mode 4 · 1500 palabras"
  meta?: ReactNode;         // chips/badges (favorited, draft, etc.)
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  href?: string;            // si esta, la card es un <Link>
  onClick?: () => void;
  className?: string;
}
```

Reemplaza `PreviewCard` (Requerimiento) y `MyGenerationListItem` (MisGen). En PR FE-6 solo lo consume MisGen; PR FE-7 lo aplica a Requerimiento.

### `useDocumentDraft` hook

```tsx
export interface UseDocumentDraftOpts {
  documentId: string;
  initialBody: DocumentBody;
  // Persistencia
  onSave?: (saved: SavedDocument) => void;
  onError?: (err: ApiError) => void;
}

export interface UseDocumentDraftReturn {
  draft: DocumentBody;
  setDraft: (next: DocumentBody) => void;
  dirty: boolean;
  status: "idle" | "saving" | "saved" | "error" | "queued";
  // Acciones explicitas
  save: () => Promise<void>;
  discard: () => void;
  flushQueue: () => Promise<void>;
}
```

Internamente usa la `usePatchMyDocument` mutation + lib/saveQueue (sin tocarlo).

## Riesgos y mitigaciones

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| `<StoryReader>` rompe el flow de marks/notes (UX delicada con `getSelection()` + offsets) | Media | Tests con marks reales antes de tocar MisGen; copiar la lógica de selection 1:1 del page actual |
| Migración a TanStack Query rompe el auto-save offline (reintentos + queue) | Media | `useDocumentDraft` envuelve, no reescribe. La lógica de `saveQueue` queda intacta |
| Virtualización del Shelf cambia el visual (saltos, layout shift) | Baja | Tests con 1000 mocks; comparación visual antes/después; si rompe → 500-limit + CO-X |
| `<RubricaForm tracks=[single]>` no se ve idéntico al inline actual de Evaluacion | Baja | RubricaForm ya soporta `[single]` por tipo; falta solo verificar el visual. Si difiere, ajustar layout sin tocar API |
| Refactor de `RevisionDiff` cambia el output visual del diff | Media | Tests de snapshot del JSX para cuentos fixture; comparar render con baseline |
| El PR queda >3000 LOC y es imposible de reviewear | Alta | Commits chicos y bien etiquetados; cada commit verifica typecheck+lint+tests; PR description con índice de commits |
| Eliminar `SelectionMarkBubble.tsx` rompe imports que no detecté | Baja | Grep exhaustivo antes de borrar; typecheck = canary inmediato |
| `useBlocker` semantics cambia entre `react-router-dom@7` y el wrapper del UnsavedChangesGuard | Baja | Guard ya existe (PR FE-3) y fue testeado; reusar tal cual |

## Comparación visual (gate antes del merge)

Para cada page tocada:
1. Antes de empezar el commit del page, snapshot del visual actual: `pnpm dev` + screenshot manual de los 3 estados (lista vacía, lista con items, detail con marks).
2. Tras el refactor del page, mismo snapshot.
3. Diff lado a lado. Si hay cualquier diferencia → revertir y debug.

## Plan de commits (target)

| # | Commit | LOC estimadas | Verificación |
|---|---|---|---|
| 1 | `chore(fe): @tanstack/react-virtual + estructura story/` | +30 | pnpm install OK |
| 2 | `feat(fe): story/MarkBubble usando Popover shadcn` | +180 / -300 (delete SelectionMarkBubble) | tests + storybook |
| 3 | `feat(fe): story/StoryReader (visor + marks layer + selection)` | +250 | tests + storybook |
| 4 | `feat(fe): story/StoryCard (unifica PreviewCard + MyGenListItem)` | +180 | tests + storybook |
| 5 | `refactor(fe): RevisionDiff sin innerHTML (XSS fix) + test` | +120 / -80 | XSS test pasa |
| 6 | `feat(fe): Shelf virtualizado con react-virtual` | +60 / -20 | tests + manual con 1000 items |
| 7 | `feat(fe): hooks/useDocumentDraft (saveQueue + dirty)` | +180 | tests |
| 8 | `refactor(fe): Evaluacion migra a TQ + RubricaForm + StoryReader` | +200 / -600 | typecheck + smoke |
| 9 | `refactor(fe): split MisGeneraciones en index/Detail/shared (sin migracion aun)` | +800 / -800 (mover) | typecheck + visual idem |
| 10 | `refactor(fe): MisGeneraciones/index migra a TQ + StoryCard` | +100 / -300 | typecheck + smoke |
| 11 | `refactor(fe): MisGeneraciones/Detail migra a TQ + primitives + useDocumentDraft` | +400 / -1100 | typecheck + smoke |
| 12 | `chore(fe): borrar SelectionMarkBubble + carry-over actualizado` | -300 | grep limpio |
| 13 | `docs(specs): SPECIFY+PLAN+TASKS del PR FE-6` (1 commit final, memoria `feedback_sdd_commit_strategy`) | +1500 (docs) | — |

**Net diff estimado**: +~3000 / -~3000 = ~0. La complejidad cae aunque las líneas se mantengan: ningún file individual >800 LOC, todos los componentes nuevos están testeados.

> Nota sobre orden de commits SDD: la memoria `feedback_sdd_commit_strategy` indica 1 commit con spec+plan+tasks. Lo creo al final del work, no al inicio. Hasta entonces los .md viven local y se commitean junto cuando todo el work está mergeable.

## Checkpoints de verificación

Entre cada commit:
- `pnpm exec tsc -b --noEmit` → 0 errors
- `pnpm exec eslint <archivos cambiados>` → 0 errors
- `pnpm exec vitest run <files relevantes>` → green
- `pnpm build` → al final del PR (1 vez), antes del push

Antes del PR:
- Suite completa: `pnpm test` (full)
- Smoke manual: levantar docker, navegar `/mis-generaciones` (list + detail) y `/evaluacion` end-to-end.
- Comparación visual contra `refactor/fe-architecture`.
- Carry-over actualizado.

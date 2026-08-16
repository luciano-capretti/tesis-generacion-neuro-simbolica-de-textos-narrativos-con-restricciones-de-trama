# Tasks: PR FE-6 — Refactor MisGeneraciones + Evaluacion

> Fase: **TASKS**
> Spec: [`./spec.md`](./spec.md) · Plan: [`./plan.md`](./plan.md)
> Estado: pre-implement (waiting OK del usuario)

---

Cada task = 1 commit (o 1 grupo coherente). Acceptance criteria + Verify obligatorios. Orden estricto: no avanzar al siguiente hasta que el anterior verifique limpio.

---

## T1 · Setup: `@tanstack/react-virtual` + estructura `components/story/`

- [ ] Sumar `@tanstack/react-virtual` a `package.json` con `pnpm add`.
- [ ] Crear directorios vacíos: `frontend/src/components/story/` + `frontend/src/hooks/` (este último ya existe).
- [ ] Crear `frontend/src/components/story/index.ts` con barrel vacío (se va llenando).
- **Acceptance**: `pnpm install` OK, `pnpm exec tsc -b --noEmit` 0 errors, `package.json` y `pnpm-lock.yaml` reflejan la dep nueva.
- **Verify**: `grep "@tanstack/react-virtual" frontend/package.json`
- **Files**: `frontend/package.json`, `frontend/pnpm-lock.yaml`, `frontend/src/components/story/index.ts`

---

## T2 · `<MarkBubble>` — refactor de `SelectionMarkBubble.tsx`

- [ ] Crear `frontend/src/components/story/MarkBubble.tsx` con API:
  ```ts
  interface MarkBubbleProps {
    state: SelectionBubbleState | null;
    onClose: () => void;
    onColor: (color: StoryMarkColor) => void;
    onNote: (color: StoryMarkColor) => void;
    onUnmark: () => void;
  }
  ```
- [ ] Implementar usando `<Popover>` de shadcn (no posicionamiento manual con `getBoundingClientRect`).
- [ ] Usar `NOTE_COLORS` desde `@/lib/constants/note-colors`.
- [ ] Cero `style={{...}}` inline (excepto el `transform: translate(...)` dinámico del anchor virtual).
- [ ] Crear `MarkBubble.stories.tsx` con 1 story que monte los 6 colores.
- [ ] Crear `MarkBubble.test.tsx` con: aparece tras selección activa, close en click-outside, 6 colores se renderizan.
- [ ] No borrar `SelectionMarkBubble.tsx` todavía (los consumers migran en pasos posteriores).
- **Acceptance**: visual idéntico al `SelectionMarkBubble` actual; tests verde; story render en Storybook.
- **Verify**: `pnpm exec vitest run src/components/story/MarkBubble.test.tsx`
- **Files**: `frontend/src/components/story/{MarkBubble.tsx, MarkBubble.stories.tsx, MarkBubble.test.tsx, index.ts}`

---

## T3 · `<StoryReader>` — visor + capa de marks

- [ ] Crear `frontend/src/components/story/StoryReader.tsx` con API:
  ```ts
  interface StoryReaderProps {
    story: string;
    marks: StoryMark[];
    notes: string;
    onSelection?: (range: { start: number; end: number; text: string }) => void;
    showNotes?: boolean;
    className?: string;
  }
  ```
- [ ] Wrap `StoryBook` lazy (mismo patrón actual de Evaluacion.tsx).
- [ ] Usar `renderStoryWithMarks` de `components/misGeneraciones/StoryMarksPreview` (no duplicar).
- [ ] Selection handler: copiar 1:1 la lógica de `Evaluacion.tsx` líneas ~59-130 (`localOffsetIn` + `getSelection` + range calc).
- [ ] Si `onSelection` no se pasa, el reader es read-only (no instala el listener).
- [ ] Notes block: render condicional según `showNotes` (default true).
- [ ] Tests: render con marks + sin marks; click en mark dispara handler externo; read-only mode no instala selection listener.
- [ ] Stories: read-only, editable, con muchas marks, sin marks.
- **Acceptance**: el visor se ve idéntico al actual de Evaluacion y MisGen; tests verde.
- **Verify**: `pnpm exec vitest run src/components/story/StoryReader.test.tsx`
- **Files**: `frontend/src/components/story/{StoryReader.tsx, StoryReader.stories.tsx, StoryReader.test.tsx, index.ts}`

---

## T4 · `<StoryCard>` — unificación de `PreviewCard` + `MyGenerationListItem`

- [ ] Crear `frontend/src/components/story/StoryCard.tsx` con API definida en `plan.md`.
- [ ] Cover fallback usa accent token + título (no `oklch()` hardcoded).
- [ ] `isFavorite` + `onToggleFavorite`: ícono `<Heart>` de `lucide-react` con `aria-pressed`.
- [ ] Si `href` está, render como `<Link>` de react-router-dom; si no, como `<button>` con `onClick`.
- [ ] Stories: cover ok, cover missing (fallback), favorited, draft.
- [ ] Tests: render con/sin cover, click handler, toggle favorite dispara.
- **Acceptance**: StoryCard renderiza idéntico a `MyGenerationListItem` actual cuando se le pasan los mismos props.
- **Verify**: `pnpm exec vitest run src/components/story/StoryCard.test.tsx`
- **Files**: `frontend/src/components/story/{StoryCard.tsx, StoryCard.stories.tsx, StoryCard.test.tsx, index.ts}`

---

## T5 · `<RevisionDiff>` — eliminar `dangerouslySetInnerHTML` (XSS fix)

- [ ] Leer `components/misGeneraciones/RevisionDiff.tsx` (246 LOC) y identificar dónde se inyecta HTML.
- [ ] Refactor: usar `diffWords()` de `diff` (ya importado), mapear hunks a `<ins>` / `<del>` / texto plano via JSX.
- [ ] Mantener estilo visual (clases Tailwind) idéntico — solo cambia el mecanismo de render.
- [ ] Test crítico: input con `"<script>alert(1)</script>"` se renderiza como string visible, sin ejecutar.
- [ ] Test de snapshot: para un diff fixture conocido, el output JSX matchea baseline.
- **Acceptance**: `grep dangerouslySetInnerHTML frontend/src/components/misGeneraciones/RevisionDiff.tsx` no devuelve nada; XSS test pasa.
- **Verify**: `pnpm exec vitest run src/components/misGeneraciones/RevisionDiff.test.tsx`
- **Files**: `frontend/src/components/misGeneraciones/{RevisionDiff.tsx, RevisionDiff.test.tsx}`

---

## T6 · `<Shelf>` virtualizado

- [ ] Leer `components/library/Shelf.tsx` y entender el layout actual.
- [ ] Integrar `useVirtualizer` de `@tanstack/react-virtual` manteniendo el render visual exacto.
- [ ] Eliminar el límite hardcoded de 500 items si existe.
- [ ] Test manual: renderizar con 1000 items mock + verificar que no haya frame drops en React Profiler.
- [ ] Si el visual cambia (saltos, layout shift), revertir y abrir CO-X documentando el porqué.
- **Acceptance**: visual idéntico; sin límite hardcoded; performance estable con 1000+ items.
- **Verify**: `pnpm exec vitest run src/components/library/Shelf.test.tsx` (si existe; si no, smoke manual)
- **Files**: `frontend/src/components/library/Shelf.tsx`

---

## T7 · `hooks/useDocumentDraft.ts` — encapsular saveQueue

- [ ] Crear `frontend/src/hooks/useDocumentDraft.ts` con la API del `plan.md`.
- [ ] Internamente usa `usePatchMyDocument` mutation + `lib/saveQueue` sin reescribir el queue.
- [ ] Estado expuesto: `{ draft, setDraft, dirty, status, save, discard, flushQueue }`.
- [ ] Tests: enqueue + flush happy path; offline (enqueue + persist); online (flush dispara mutation).
- [ ] Mock `usePatchMyDocument` via wrapper de QueryClient + MSW para POST.
- **Acceptance**: hook reemplaza la lógica de save de MisGen Detail; tests cubren los 2 paths críticos (online/offline).
- **Verify**: `pnpm exec vitest run src/hooks/useDocumentDraft.test.ts`
- **Files**: `frontend/src/hooks/{useDocumentDraft.ts, useDocumentDraft.test.ts}`

---

## T8 · Refactor `Evaluacion.tsx`

- [ ] Reemplazar `getMyEvaluations(...)` directo por `useMyEvaluations({ limit: 60 })`.
- [ ] Crear `useSubmitHumanEvaluation` en `api/mutations/stories.ts` si no existe; el page lo consume.
- [ ] Reemplazar 5 `<DotsRating>` inline por `<RubricaForm tracks={[singleTrack]} />`.
- [ ] Reemplazar visor inline por `<StoryReader marks={...} notes={...} onSelection={...} />`.
- [ ] Reemplazar `SelectionMarkBubble` por `<MarkBubble />`.
- [ ] Reemplazar `useBlocker` + `UnsavedChangesModal` por `<UnsavedChangesGuard when={dirty} />`.
- [ ] Eliminar `CRITERIA_KEYS` duplicado; importar `RUBRIC_KEYS` de `@/types/evaluator`.
- [ ] Page target: <350 LOC.
- **Acceptance**: smoke `/evaluacion` con cuento previo carga, scoring funciona, submit cierra el flow, unsaved guard funciona.
- **Verify**: typecheck + lint + smoke manual en `/evaluacion`
- **Files**: `frontend/src/pages/Evaluacion.tsx`, `frontend/src/api/mutations/stories.ts` (si hay que sumar mutation)

---

## T9 · Split de `MisGeneraciones.tsx` en carpeta (paso mecánico, sin migrar lógica)

- [ ] Crear `frontend/src/pages/MisGeneraciones/index.tsx` con todo el código de list view actual.
- [ ] Crear `frontend/src/pages/MisGeneraciones/Detail.tsx` con todo el código de detail view actual.
- [ ] Crear `frontend/src/pages/MisGeneraciones/shared.ts` con helpers compartidos (tipos, funciones puras como `buildAuxJson`, `normalizeAux`, etc.).
- [ ] Actualizar `App.tsx`: 2 rutas separadas. Detail con `React.lazy()`.
- [ ] **No** migrar nada a TQ todavía. Solo mover código. La verificación post-split es que el visual y el comportamiento sigan idénticos.
- [ ] Borrar `frontend/src/pages/MisGeneraciones.tsx` (el file viejo) al final del split.
- **Acceptance**: visual idéntico; navegación `/mis-generaciones` (list) y `/mis-generaciones/:id` (detail) funcionan; typecheck + lint verdes.
- **Verify**: levantar docker, navegar las 2 rutas, comparar contra snapshot pre-split.
- **Files**: `frontend/src/pages/MisGeneraciones/{index.tsx, Detail.tsx, shared.ts}`, `frontend/src/App.tsx`, borrar `frontend/src/pages/MisGeneraciones.tsx`

---

## T10 · `MisGeneraciones/index.tsx` (list) migra a TanStack Query + `<StoryCard>`

- [ ] Reemplazar `getMyGenerations` → `useMyGenerations`.
- [ ] Reemplazar `getMyGenerationsModes` → `useMyGenerationsModes`.
- [ ] Reemplazar `MyGenerationListItem` con `<StoryCard>` en la lista.
- [ ] Mantener `<Shelf>` (ya virtualizado en T6) como contenedor.
- [ ] Mantener `<MyGenerationsToolbar>` (no se toca).
- [ ] Page target: <400 LOC.
- **Acceptance**: visual idéntico; filtros + favorites funcionan; no hay `fetchJson` directo en el page.
- **Verify**: `pnpm exec tsc -b --noEmit` + smoke manual en `/mis-generaciones`.
- **Files**: `frontend/src/pages/MisGeneraciones/index.tsx`

---

## T11 · `MisGeneraciones/Detail.tsx` migra a TanStack Query + primitives + `useDocumentDraft`

- [ ] Reemplazar `getMyGeneration` → `useMyGeneration`.
- [ ] Reemplazar `getDocumentRevisions` + `getDocumentRevision` → `useDocumentRevisions` + `useDocumentRevision`.
- [ ] Reemplazar mutations directas (`setGenerationFavorite`, `patchMyDocument`, `postRefineSpan`, `patchLlmSuggestion`) por los hooks correspondientes de `api/mutations/stories.ts`.
- [ ] Reemplazar visor inline por `<StoryReader>` + `<MarkBubble>`.
- [ ] Reemplazar scoring inline (5 `DotsRating` o equivalentes) por `<RubricaForm tracks={[singleTrack]} />`.
- [ ] Reemplazar `useBlocker` + `UnsavedChangesModal` por `<UnsavedChangesGuard>`.
- [ ] Reemplazar la lógica inline de `saveQueue` por `useDocumentDraft`.
- [ ] `<HistoryTimeline>` y `<RevisionDiff>` siguen igual (ya refactoreado en T5).
- [ ] Eliminar `CRITERIA_KEYS` duplicado.
- [ ] Page target: <700 LOC.
- **Acceptance**: visual idéntico; flow end-to-end (cargar cuento, agregar mark, editar, save, regenerar, refine, ver history) funciona; auto-save offline persiste.
- **Verify**: `pnpm exec tsc -b --noEmit` + lint + smoke completo del Detail.
- **Files**: `frontend/src/pages/MisGeneraciones/Detail.tsx`

---

## T12 · Cleanup

- [ ] Borrar `frontend/src/components/SelectionMarkBubble.tsx` (reemplazado por `MarkBubble`).
- [ ] Grep exhaustivo: cero imports a `SelectionMarkBubble` en el repo.
- [ ] Borrar `frontend/src/components/PreviewCard.tsx` SI ningún consumer fuera de Requerimiento lo usa (Requerimiento migra en PR FE-7). Si Requerimiento es el único consumer, dejarlo; CO-7 lo cerrará.
- [ ] Actualizar `frontend/src/components/index.ts` (barrel) si menciona los borrados.
- [ ] Actualizar `docs/process/carry-over.md`:
  - Cerrar potencial item de XSS RevisionDiff si estaba listado.
  - Abrir CO-X virtualización si Shelf no pudo virtualizar (escenario alternativo).
- **Acceptance**: typecheck + lint + tests verdes; cero referencias zombies.
- **Verify**: `grep -r "SelectionMarkBubble" frontend/src/` (vacío)
- **Files**: borrar `SelectionMarkBubble.tsx`, posiblemente `PreviewCard.tsx`; editar `components/index.ts`, `docs/process/carry-over.md`

---

## T13 · Commit final de SDD (spec + plan + tasks juntos)

> Memoria `feedback_sdd_commit_strategy`: las 3 fases van en UN solo commit al final.

- [ ] `git add docs/specs/2026-05-18-fe-arch-pr6-mis-gen-eval/`
- [ ] Commit: `docs(specs): SPECIFY+PLAN+TASKS del PR FE-6 (refactor MisGen + Eval)`
- **Acceptance**: 3 archivos commiteados (`spec.md`, `plan.md`, `tasks.md`); cero co-author trailer.
- **Verify**: `git log -1 --stat`

---

## Gate antes del PR

Tras T13, verificación end-to-end:

- [ ] `pnpm exec tsc -b --noEmit` → 0 errors
- [ ] `pnpm exec eslint src/` → 0 errors (warnings tolerables)
- [ ] `pnpm test` → green (full suite)
- [ ] `pnpm build` → OK
- [ ] Smoke manual del happy path (`/mis-generaciones` list + detail; `/evaluacion` con cuento previo)
- [ ] Comparación visual lado a lado contra `refactor/fe-architecture`
- [ ] `git push -u origin refactor/fe-arch-pr6-mis-gen-eval`
- [ ] `gh pr create --base refactor/fe-architecture --title ... --body ...` con índice de commits
- [ ] **STOP** y esperar OK explícito del usuario antes de mergear (memoria `feedback_merge_authorization`)

---

## Total estimado

- 13 tasks
- ~13 commits (mayoría: 1 task = 1 commit; algunos T pequeños podrían agrupar)
- ~3000+/-3000 LOC neto
- Sin co-author, Conventional Commits, sin amend.

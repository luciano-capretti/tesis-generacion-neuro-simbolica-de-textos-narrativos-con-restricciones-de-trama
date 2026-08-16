# Spec: PR FE-6 — Refactor MisGeneraciones + Evaluacion (split + dedup)

> Fase: **SPECIFY**
> Rama: `refactor/fe-arch-pr6-mis-gen-eval` (base: `refactor/fe-architecture`)
> Fecha: 2026-05-18
> PR padre del rollup: refactor integral del FE (ver `docs/specs/2026-05-17-fe-architecture/plan.md`)

---

## Objetivo

Atacar las **dos pages más grandes y duplicadas del frontend** en un solo PR, porque comparten lógica de dominio que solo se puede deduplicar refactorizándolas a la vez. Si las hacemos secuenciales, la segunda re-introduce la duplicación que la primera intentó eliminar.

**Estado actual:**

| Page | LOC actual | Target | Lógica que comparte con la otra |
|---|---|---|---|
| `pages/MisGeneraciones/index.tsx` (list) | 2370 (combinado actual) | <350 | Visor + marks + scoring (compartido con Evaluacion) |
| `pages/MisGeneraciones/Detail.tsx` (NEW) | — | <650 | (idem; spliteado del actual) |
| `pages/Evaluacion.tsx` | 925 | <350 | Visor + rúbrica + marks + export (idéntico al de MisGen) |

**Piezas comunes a extraer:**
1. **`<StoryReader>`** — visor de cuento con marks/notes (sin scoring). Lo usan ambas pages.
2. **`<RubricaForm>`** — ya existe (PR FE-5). Evaluacion lo va a consumir con `tracks=[single]`; MisGeneraciones lo consume cuando el user agrega scores propios en el detail.
3. **`<MarkBubble>`** — refactor de `components/SelectionMarkBubble.tsx` (300 LOC) usando primitives del DS.
4. **`<StoryCard>`** — card unificada (cover + título + meta + actions); reemplaza `PreviewCard` y `MyGenerationListItem` que hoy divergen visualmente.
5. **Hooks de queries/mutations** — ya existen en `api/queries/stories.ts` + `api/mutations/stories.ts` (PR FE-2). Pages todavía usan `getMyGenerations`/`postHumanEvaluation` directos. Migrar.

**Acciones críticas no-extracción:**
- **`<RevisionDiff>`** (246 LOC) usa `dangerouslySetInnerHTML` para renderizar el diff. **XSS risk real** sobre contenido del cuento (que es input del user). Refactor a JSX seguro mapeando hunks de `diff.diffWords()` a `<ins>` / `<del>`.
- **`<Shelf>`** renderiza hasta 500 items hardcoded. Si el user tiene >500 cuentos, los pierde silenciosamente. Sumar virtualización con `@tanstack/react-virtual` (la suite TanStack ya está en el proyecto, peso adicional ~3KB gz).
- **`useBlocker`** hoy está usado inline 2 veces (una en cada page) con lógica de modal idéntica. Reemplazar por `<UnsavedChangesGuard>` (ya creado en PR FE-3).

**Constraint principal (memoria `feedback_refactor_preserve_visual`):**
El visual de las dos pages debe quedar **idéntico** al actual. Tokens, fuentes, layouts editoriales, marks colors, scoring dots — todo calcado. Refactor = código mejor, NUNCA rediseño.

## Supuestos

1. La capa `api/queries/stories.ts` + `api/mutations/stories.ts` (creadas en PR FE-2) cubre el 100% de los endpoints que ambas pages necesitan. Si aparece un endpoint sin hook al implementar, se suma el hook en `api/` antes de tocar el page (no se llama `fetchJson` directo desde la page).
2. `RubricaForm` puede aceptar 1 track sin layout breakage (PR FE-5 lo definió con `tracks: [T] | [T,T]`). Cuando Evaluacion lo use con un cuento solo, el grid colapsa a `grid-cols-1`.
3. `StoryBook` (visor de pageflip) sigue siendo el componente subyacente. `<StoryReader>` lo wrappea + agrega la capa de marks/notes encima. No se refactoriza el StoryBook en sí (es complejo, fuera de scope; lo cubre PR FE-8 si hace falta).
4. `@tanstack/react-virtual` no está instalado todavía. Hay que sumarlo. Si por algún motivo el visual del Shelf no tolera virtualización (saltos al scroll), se deja el límite de 500 documentado como CO-X y se hace en follow-up.
5. La lógica de auto-save queue (`lib/saveQueue.ts`) y refine-span no se reescribe — se mueve tal cual a un hook (`useDocumentDraft` o similar) que el detail consume. Es funcionalmente sensible (offline support) y no quiero tocar el comportamiento.
6. No se migra `Evaluadores.tsx` ni `AdminPairs*` en este PR — quedan para PR FE-8.
7. CO-17 (extracción mecánica de los 12 inline de EvaluatorApp) se mantiene como follow-up; no se mezcla con este PR.

## Stack

Mismo del proyecto:
- React 19 + TypeScript 5.9 strict
- Vite 7 + Tailwind v4 + shadcn/ui (new-york)
- TanStack Query v5 (ya configurado en PR FE-2)
- react-hook-form + Zod (ya configurado en PR FE-4)
- Vitest + Testing Library + MSW (ya configurado)

**Nueva dep:** `@tanstack/react-virtual` (~3KB gz, suite TQ).

## Comandos

```bash
# Levantar (igual que siempre)
docker compose up --build

# Tests del frontend
cd frontend && pnpm test
cd frontend && pnpm exec vitest run src/components/story src/components/form src/hooks

# Build + typecheck + lint (gates pre-commit)
cd frontend && pnpm exec tsc -b --noEmit
cd frontend && pnpm exec eslint src/
cd frontend && pnpm build
```

## Estructura del proyecto (target tras este PR)

```
frontend/src/
├── api/                              [ya existe — solo se consumen los hooks]
│   ├── queries/stories.ts
│   └── mutations/stories.ts
│
├── components/
│   ├── form/
│   │   ├── RubricaForm.tsx           [ya existe — PR FE-5]
│   │   └── index.ts
│   ├── story/                        [NUEVO]
│   │   ├── StoryReader.tsx
│   │   ├── StoryReader.stories.tsx
│   │   ├── StoryReader.test.tsx
│   │   ├── MarkBubble.tsx            [refactor de SelectionMarkBubble.tsx]
│   │   ├── MarkBubble.stories.tsx
│   │   ├── MarkBubble.test.tsx
│   │   ├── StoryCard.tsx             [reemplazo de PreviewCard + MyGenerationListItem]
│   │   ├── StoryCard.stories.tsx
│   │   └── index.ts
│   ├── misGeneraciones/
│   │   ├── RevisionDiff.tsx          [REFACTOR — sin innerHTML]
│   │   ├── RevisionDiff.test.tsx     [NUEVO — XSS coverage]
│   │   └── (resto sigue igual: HistoryTimeline, MyGenerationsToolbar, StoryMarksPreview)
│   └── SelectionMarkBubble.tsx       [BORRADO — reemplazado por story/MarkBubble]
│
├── hooks/                            [NUEVO en este PR]
│   ├── useDocumentDraft.ts           [encapsula saveQueue + auto-save state]
│   └── useDocumentDraft.test.ts
│
├── pages/
│   ├── MisGeneraciones/              [NUEVO — split por route]
│   │   ├── index.tsx                 List view (shelf + filtros + toolbar)   ~300 LOC
│   │   ├── Detail.tsx                Detail view (visor + marks + rúbrica)   ~600 LOC
│   │   └── shared.ts                 Tipos + helpers compartidos             pocas LOC
│   └── Evaluacion.tsx                [REFACTOR — 925 → <350 LOC]
```

**Decisión revisada (2026-05-18):** spliteo `MisGeneraciones.tsx` en `pages/MisGeneraciones/{index,Detail}.tsx` + `shared.ts`. Releyendo el page, la confusión "esto es de list o detail" en un solo file de 2370 LOC es exactamente el smell que el refactor quiere matar. Cambio en `App.tsx`: 2 rutas en vez de 1 (la `/mis-generaciones` apunta a index, `/mis-generaciones/:id` apunta a Detail con `React.lazy`). Code-splitting natural baja el bundle inicial de la lista (StoryBook + visor de marks no cargan hasta que el user entra a un cuento).

## Estilo de código

Sigue los patrones ya establecidos por PRs FE-3/4/5:

```tsx
// components/story/StoryReader.tsx
import { Suspense, lazy } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import type { StoryMark, StoryMarkColor } from "@/lib/api";
import { renderStoryWithMarks } from "@/components/misGeneraciones/StoryMarksPreview";

const StoryBook = lazy(() =>
  import("@/components/story-book").then((m) => ({ default: m.StoryBook }))
);

export interface StoryReaderProps {
  story: string;
  marks: StoryMark[];
  notes: string;
  // Selection callback solo si el reader esta en modo edicion. Si es null
  // o undefined, el reader es read-only.
  onSelection?: (range: { start: number; end: number; text: string }) => void;
  className?: string;
}

export function StoryReader({ story, marks, notes, onSelection, className }: StoryReaderProps) {
  // ...
}
```

**Convenciones explícitas:**
- Cero `dangerouslySetInnerHTML`.
- Cero `style={{...}}` salvo gradients dinámicos justificados.
- Hooks en `hooks/` no en `lib/`.
- Tipos del backend desde `@/lib/api` (re-export del codegen).
- Mutations: el `onSuccess` del consumer se compone con el invalidate interno (patrón ya establecido en `mutations/auth.ts`).
- A11y: `<RubricaForm>` ya tiene `role=radiogroup` + `aria-checked`. `<StoryReader>` necesita anunciar marks con `<mark>` (semántico) + `aria-label` describiendo la nota asociada.

## Estrategia de testing

**Cobertura mínima para el PR:**

| Archivo nuevo / refactoreado | Tests requeridos |
|---|---|
| `components/story/StoryReader.tsx` | render con marks + sin marks; click en mark dispara handler; read-only mode no permite selección |
| `components/story/MarkBubble.tsx` | aparece tras selección; close por click-outside; los 6 colores se renderizan |
| `components/story/StoryCard.tsx` | render con cover + sin cover; click handler; favorite toggle |
| `components/misGeneraciones/RevisionDiff.tsx` | **XSS test crítico**: input con `<script>alert(1)</script>` se renderiza como texto, no se ejecuta |
| `hooks/useDocumentDraft.ts` | enqueue/flush happy path; offline (enqueue + persist), online (flush) |
| `pages/MisGeneraciones.tsx` | smoke: lista renderiza, detail renderiza, unsaved guard funciona |
| `pages/Evaluacion.tsx` | smoke: render con evaluacion existente, scoring submit |

**Storybook:**
- `StoryReader.stories.tsx`: read-only / editable / con muchas marks / sin marks
- `MarkBubble.stories.tsx`: showcase de los 6 colores
- `StoryCard.stories.tsx`: variants (cover ok / cover missing / favorited / draft)

**E2E (opcional, no-blocker para mergear):**
- Playwright cubriendo el flow: login → mis-generaciones → seleccionar texto → crear mark → guardar → reload → mark persiste. Si no entra en este PR, queda como CO-X.

## Límites

**Siempre:**
- Visual idéntico al actual (memoria `feedback_refactor_preserve_visual`).
- Tests + typecheck + lint verdes antes de cada commit.
- 1 commit final con `spec.md` + `plan.md` + `tasks.md` (memoria `feedback_sdd_commit_strategy`).
- pnpm (no npm) como manager (memoria `feedback_shadcn_add`).
- Mutations componen `onSuccess` (no sobreescriben).

**Preguntar primero:**
- Si la migración a TanStack Query rompe el flow de save offline (auto-save queue + reintentos), avisar antes de cambiar el comportamiento.
- Si la virtualización del Shelf genera saltos visuales, dejar 500-limit + documentar CO-X (preguntar si se prefiere otro enfoque, ej. pagination).
- Si al refactorizar `RevisionDiff` el diff sale visualmente distinto (espaciado, agrupación de hunks, etc.), mostrar antes/después antes de mergear.

**Nunca:**
- Cambiar el visual de cualquier page o componente afectado.
- Tocar `lib/api.ts` para cambiar shapes (los tipos vienen del backend; codegen es la única fuente).
- Mergear sin OK explícito del usuario.
- Tirar la DB local (memoria `feedback_db_safety`).
- Co-Authored-By en commits (memoria `feedback_commits`).
- Bumpear `FLOW_VERSION` del onboarding (memoria `feedback_flow_version`).

## Criterios de éxito

1. `pages/MisGeneraciones/index.tsx` < 400 LOC + `Detail.tsx` < 700 LOC (de 2370 combinados). Combinado <1100 LOC.
2. `Evaluacion.tsx` < 400 LOC (de 925).
3. `components/SelectionMarkBubble.tsx` eliminado; reemplazado por `components/story/MarkBubble.tsx` consumido por ambas pages.
4. `RevisionDiff.tsx` no contiene `dangerouslySetInnerHTML`. Test del XSS pasa.
5. `Shelf` virtualiza items (verificado renderizando 1000 mocks sin lag en React Profiler).
6. Cero `fetchJson` directo en `pages/MisGeneraciones.tsx` ni en `pages/Evaluacion.tsx` — todas las llamadas pasan por `api/queries/stories.ts` o `api/mutations/stories.ts`.
7. Cero `useBlocker` inline — ambas pages usan `<UnsavedChangesGuard>`.
8. Suite de tests: +20 nuevos (story/* + RevisionDiff + useDocumentDraft + smoke de pages), todos en verde.
9. Storybook: +3 stories (StoryReader, MarkBubble, StoryCard).
10. Comparación visual con `refactor/fe-architecture` antes del PR: pixel-equivalent en `/mis-generaciones`, `/mis-generaciones/:id`, `/evaluacion`.

## Preguntas abiertas

Resueltas con OK del usuario (2026-05-18):

1. **Granularidad** → PR junto. La dedup cierra si los 3 consumers migran simultáneamente.
2. **Splitear MisGen en files** → **sí**, opción A: `pages/MisGeneraciones/{index,Detail,shared}.tsx`. Revisión de la decisión inicial: el split por route es exactamente el smell que el refactor quiere matar, y habilita code-splitting del Detail.
3. **E2E Playwright** → follow-up (CO-X al cierre del refactor, no parte de este PR).
4. **StoryCard adoption en Requerimiento** → PR FE-7. Este PR solo lo aplica en MisGen.
5. **Rúbrica en MisGen** → migrar a `RubricaForm[single]`. Cierra el círculo del PR FE-5.

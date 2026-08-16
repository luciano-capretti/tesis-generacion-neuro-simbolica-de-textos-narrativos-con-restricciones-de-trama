# TASKS — PR FE-3: DS primitives + Storybook scaling

> Granularización accionable por commit. Cada checkbox es una sub-task ejecutable.

---

## Pre-flight

- [ ] Estar parado en `refactor/fe-arch-pr3-primitives` (sale de `refactor/fe-architecture` post PR FE-2 merge `f528a8b`).
- [ ] `docker compose up` con override dev (backend con reload).
- [ ] Baseline verde: `pnpm typecheck && pnpm lint && pnpm test --project unit run && pnpm build`.
- [ ] Re-leer `spec.md` + `plan.md` + sección "Patrones obligatorios".
- [ ] Confirmar React version: `grep '"react":' frontend/package.json` → debe ser 19.x (para usar `use()` + `ref` como prop).

---

## Convención por todos los commits de primitive (recordatorio)

- [ ] CVA para variants (`xxxVariants = cva(...)` + `VariantProps<typeof xxxVariants>`)
- [ ] React 19: `ref?: React.Ref<HTMLXxxElement>` como prop normal; NO `forwardRef`
- [ ] Si hay context: `createContext<T | null>(null)` + `use(Ctx)` (no `useContext`)
- [ ] Compound: export como object (`Field.Root`, `Field.Label`, …)
- [ ] `cn()` para todas las clases; `className` prop override-able siempre va al final
- [ ] `...props` spread al elemento root
- [ ] Tokens DS (`bg-background`, `text-foreground`, `bg-accent-soft`, etc.) — NUNCA hex/oklch hardcoded
- [ ] Cero strings de texto hardcoded (todo via `t("ns.key")` cuando aplique)

---

## Commit 1 — chore(fe): instalar 12 shadcn nuevos + pnpm install

- [ ] `cd frontend`
- [ ] `pnpm dlx shadcn@latest add form` (RHF wrapper)
- [ ] `pnpm dlx shadcn@latest add radio-group`
- [ ] `pnpm dlx shadcn@latest add checkbox`
- [ ] `pnpm dlx shadcn@latest add switch`
- [ ] `pnpm dlx shadcn@latest add breadcrumb`
- [ ] `pnpm dlx shadcn@latest add pagination`
- [ ] `pnpm dlx shadcn@latest add accordion`
- [ ] `pnpm dlx shadcn@latest add hover-card`
- [ ] `pnpm dlx shadcn@latest add context-menu`
- [ ] `pnpm dlx shadcn@latest add sidebar`
- [ ] `pnpm dlx shadcn@latest add calendar`
- [ ] `pnpm dlx shadcn@latest add drawer`
- [ ] **`pnpm install`** (CRÍTICO — memoria `feedback_shadcn_add.md`)
- [ ] Revisar cada nuevo `components/ui/*.tsx`:
  - [ ] Que use tokens DS (`bg-background`, `text-foreground`) y no `bg-white` hardcoded
  - [ ] Si hay hex/oklch crudo, ajustar a token
- [ ] Verificar quality gates:
  - [ ] `pnpm typecheck` clean
  - [ ] `pnpm lint` clean
  - [ ] `pnpm build` clean
  - [ ] `pnpm test --project unit run` (10 verdes baseline)
- [ ] Smoke: `pnpm dev` → navegar `/dashboard` → cero diff visual
- [ ] Commit: `chore(fe): instalar 12 shadcn primitives faltantes`

---

## Commit 2 — feat(fe): primitives/Field compound

- [ ] Crear `frontend/src/components/primitives/Field/Field.tsx`:
  - [ ] `FieldContext` con interface `{ state: { hasError }, meta: { id, descriptionId, errorId } }`
  - [ ] `useFieldContext(component: string)` helper con error message si null
  - [ ] `FieldRoot`: genera `id` con `useId()` si no se pasa; provee context; `<div>` wrapper
  - [ ] `FieldLabel`: consume `meta.id`, render `<Label htmlFor={meta.id}>`
  - [ ] `FieldDescription`: render `<p id={meta.descriptionId}>`
  - [ ] `FieldControl`: `cloneElement(children, { id, "aria-describedby", "aria-invalid" })`. Setea `hasError` en el context si tiene un hermano `<Field.Error>` no vacío
  - [ ] `FieldError`: render `<p role="alert" id={meta.errorId}>` si tiene children
- [ ] Decidir cómo `Field.Error` marca `hasError` en el context: opción A `useEffect(() => setHasError(!!children), [children])` desde el FieldError → más simple. Implementarlo.
- [ ] `frontend/src/components/primitives/Field/index.ts`: `export const Field = { Root, Label, Description, Control, Error }`
- [ ] `frontend/src/components/primitives/index.ts` (barrel): `export * from "./Field";`
- [ ] Verificar patrones:
  - [ ] `ref` como prop en Root, Label, Description, Error (no `forwardRef`)
  - [ ] `use(FieldContext)` (no `useContext`)
  - [ ] `cn()` + `className` override en todos los subcomponentes
- [ ] Quality gates: typecheck + lint + build
- [ ] Commit: `feat(fe): primitives/Field compound (Root + Label + Description + Control + Error)`

---

## Commit 3 — feat(fe): primitives/Tag con tone semantico

- [ ] Confirmar que existen los tokens DS necesarios en `index.css`:
  - [ ] `--accent-fog`, `--accent-strong`
  - [ ] `--success`, `--success-soft`
  - [ ] `--mark`, `--mark-fg`
  - [ ] `--danger`, `--danger-soft`
  - [ ] `--muted`, `--muted-foreground`
  - Si falta alguno, agregarlo en este commit antes del Tag
- [ ] Crear `frontend/src/components/primitives/Tag.tsx`:
  - [ ] `tagVariants = cva(base, { variants: { tone: { info, success, warning, danger, neutral } }, defaultVariants: { tone: "neutral" } })`
  - [ ] `TagProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof tagVariants>` + `ref?: React.Ref<HTMLSpanElement>`
  - [ ] FC `Tag({ className, tone, ref, ...props })` que retorna `<span ref={ref} className={cn(tagVariants({ tone, className }))} {...props} />`
  - [ ] Export named `Tag`, `tagVariants`
- [ ] Agregar al barrel `primitives/index.ts`
- [ ] Quality gates
- [ ] Commit: `feat(fe): primitives/Tag con tone semantico (info/success/warning/danger/neutral)`

---

## Commit 4 — feat(fe): primitives/EmptyState refactor

- [ ] Leer `frontend/src/components/EmptyState.tsx` actual para identificar features (icon, title, description, CTA)
- [ ] Crear `frontend/src/components/primitives/EmptyState/EmptyState.tsx`:
  - [ ] `EmptyStateRoot`: `<div>` con padding + centrado (`flex flex-col items-center text-center py-12 px-4 gap-3`)
  - [ ] `EmptyStateIcon`: `<div>` con tamaño consistente para el icono (`text-ink-mute [&_svg]:h-10 [&_svg]:w-10`)
  - [ ] `EmptyStateTitle`: `<h3 className="font-display text-lg text-ink">`
  - [ ] `EmptyStateDescription`: `<p className="text-sm text-muted-foreground max-w-sm">`
  - [ ] `EmptyStateActions`: `<div className="flex items-center gap-2 mt-2">`
- [ ] Export como `export const EmptyState = { Root, Icon, Title, Description, Actions }`
- [ ] Migrar 3 consumers existentes:
  - [ ] `grep -rln "EmptyState" frontend/src/` → identificar
  - [ ] Reescribir cada uso al shape compound
  - [ ] Verificar visualmente que renderea igual
- [ ] Borrar `frontend/src/components/EmptyState.tsx`
- [ ] Limpiar re-export de `EmptyState` en `frontend/src/components/index.ts`
- [ ] Quality gates + smoke MCP de las 3 páginas tocadas
- [ ] Commit: `refactor(fe): EmptyState a primitives/ como compound`

---

## Commit 5 — feat(fe): primitives/FormRow + SectionHeader

- [ ] Crear `frontend/src/components/primitives/FormRow.tsx`:
  - [ ] `formRowVariants = cva("grid gap-4", { variants: { cols: { 1, 2, 3 } }, defaultVariants: { cols: 2 } })`
  - [ ] FC con `ref` prop + `className` override
- [ ] Crear `frontend/src/components/primitives/SectionHeader/SectionHeader.tsx` (compound):
  - [ ] `SectionHeaderRoot`: `<div className="flex items-end justify-between gap-4 mb-6">`
  - [ ] `SectionHeaderTitle`: `<h2 className="font-display text-2xl">` con `ref?: Ref<HTMLHeadingElement>`
  - [ ] `SectionHeaderDescription`: `<p className="text-sm text-muted-foreground mt-1">`
  - [ ] `SectionHeaderActions`: `<div className="flex items-center gap-2 shrink-0">`
- [ ] Export `SectionHeader = { Root, Title, Description, Actions }`
- [ ] Barrel update
- [ ] Quality gates
- [ ] Commit: `feat(fe): primitives/FormRow + SectionHeader compound`

---

## Commit 6 — feat(fe): primitives/ConfirmDialog + useConfirm provider

- [ ] Crear `frontend/src/components/primitives/ConfirmDialog/types.ts`:
  - [ ] `ConfirmOptions` interface: `{ title, description?, confirmLabel?, cancelLabel?, variant?: "default" | "danger" }`
  - [ ] `ConfirmState`, `ConfirmActions`, `ConfirmContextValue`
- [ ] Crear `frontend/src/components/primitives/ConfirmDialog/ConfirmProvider.tsx`:
  - [ ] `ConfirmContext = createContext<ConfirmContextValue | null>(null)`
  - [ ] `ConfirmProvider`: `useState({open, options})` + `useRef<resolver>`
  - [ ] `actions.request(options)` retorna Promise + setea state
  - [ ] `actions.resolve(value)` resuelve + cierra
  - [ ] `useMemo` para `value` con `{state, actions}`
  - [ ] Monta `<ConfirmDialog />` adentro como singleton
- [ ] Crear `frontend/src/components/primitives/ConfirmDialog/useConfirm.ts`:
  - [ ] `const ctx = use(ConfirmContext)` + throw si null
  - [ ] Return `ctx.actions.request`
- [ ] Crear `frontend/src/components/primitives/ConfirmDialog/ConfirmDialog.tsx`:
  - [ ] Componente UI que consume `use(ConfirmContext)`
  - [ ] Usa `AlertDialog` de shadcn (verificar si está instalado, si no, agregarlo aquí — `pnpm dlx shadcn@latest add alert-dialog`)
  - [ ] Renderiza title + description; `variant === "danger"` aplica clases destructive al botón confirm
  - [ ] `onConfirm`: `actions.resolve(true)`; `onCancel`: `actions.resolve(false)`
- [ ] Crear `frontend/src/components/primitives/ConfirmDialog/index.ts` con exports
- [ ] Modificar `frontend/src/providers/AppProviders.tsx`:
  - [ ] Agregar `<ConfirmProvider>` debajo de `<AuthProvider>` (necesita router context arriba)
  - [ ] Verificar orden: `ThemeProvider > QueryProvider > AuthProvider > ConfirmProvider > children + AppToaster`
- [ ] Quality gates + smoke: levantar dev, montar un botón dummy en cualquier page que llame `await confirm(...)` y verificar
- [ ] Commit: `feat(fe): primitives/ConfirmDialog declarativo + useConfirm imperativo + provider`

---

## Commit 7 — feat(fe): primitives/UnsavedChangesGuard + useUnsavedChanges

- [ ] Verificar si existe `frontend/src/hooks/useUnsavedChanges.ts`. Si existe, leer su shape actual.
- [ ] Reescribir/crear `frontend/src/hooks/useUnsavedChanges.ts`:
  - [ ] Import `useBlocker` de `react-router-dom`
  - [ ] Import `useConfirm` de `@/components/primitives/ConfirmDialog`
  - [ ] `useUnsavedChanges(dirty: boolean, message?: string)`:
    - [ ] `const blocker = useBlocker(dirty)`
    - [ ] `useEffect(() => { if (blocker.state !== "blocked") return; confirm({title, description, variant: "danger"}).then(ok => ok ? blocker.proceed() : blocker.reset()) }, [blocker, ...])`
- [ ] Crear `frontend/src/components/primitives/UnsavedChangesGuard/UnsavedChangesGuard.tsx`:
  - [ ] FC `{ when: boolean, message?: string }` que llama `useUnsavedChanges(when, message)` y retorna `null`
- [ ] Barrel update
- [ ] Quality gates
- [ ] Commit: `feat(fe): primitives/UnsavedChangesGuard usando useBlocker + useConfirm`

---

## Commit 8 — refactor(fe): PageShell a primitives/ con compound

- [ ] Leer `frontend/src/components/PageShell.tsx` actual + `PageShell.stories.tsx` para identificar API
- [ ] Crear `frontend/src/components/primitives/PageShell/PageShell.tsx` con compound:
  - [ ] `PageShellRoot`: wrapper con max-width + padding responsive
  - [ ] `PageShellBreadcrumbs`: slot opcional
  - [ ] `PageShellHeader`: slot para SectionHeader o custom
  - [ ] `PageShellContent`: main flex-1 con padding
- [ ] Decisión sobre compat: mantener export del shape legacy por 1 PR si tiene 13 consumers. Opciones:
  - A) Re-export desde `components/PageShell.tsx` que reenvía a `primitives/PageShell` (path-only change, sin breaking API)
  - B) API legacy en `primitives/PageShell` con `<PageShell>` single-export + compound separado
  - **Decisión recomendada**: A. PR FE-4+ migra al compound; este PR solo mueve el archivo.
- [ ] Actualizar 13 consumers a `import { PageShell } from "@/components/primitives"` (path change, sin reescritura de markup)
- [ ] Mover `PageShell.stories.tsx` a `primitives/PageShell/PageShell.stories.tsx`
- [ ] Borrar `frontend/src/components/PageShell.tsx`
- [ ] Quality gates + smoke MCP de 3 rutas que usen PageShell
- [ ] Commit: `refactor(fe): PageShell a primitives/ con compound + path migration en consumers`

---

## Commit 9 — refactor(fe): migrar consumers de wrappers legacy

- [ ] Grep exhaustivo para mapear sites reales:
  - [ ] `grep -rln "from.*components/Chip" frontend/src/`
  - [ ] `grep -rln "from.*components/Button[\"']" frontend/src/`
  - [ ] `grep -rln "from.*SelectDropdown" frontend/src/`
  - [ ] `grep -rln "from.*components/Field[\"']\|from.*FieldGroup" frontend/src/`
  - [ ] `grep -rln "UnsavedChangesModal" frontend/src/`
- [ ] Migrar `<Chip>` → `<Tag tone="...">` o `<Badge>` directo según semántica
- [ ] Migrar `<Button>` custom → `<Button>` de `@/components/ui/button` (mantener variants equivalentes)
- [ ] Migrar `<SelectDropdown>` → `<Select>` shadcn directo (probable que necesite reescritura de items)
- [ ] Migrar `<Field label="X">` viejo → `<Field.Root><Field.Label>X</Field.Label>...`
- [ ] Migrar `<FieldGroup>` → `<FormRow cols={n}>`
- [ ] Migrar `<UnsavedChangesModal>` → `<UnsavedChangesGuard when={dirty} />` (o `useUnsavedChanges(dirty)` directo)
- [ ] Limpiar re-exports en `frontend/src/components/index.ts`
- [ ] Verificar:
  - [ ] `pnpm typecheck` clean
  - [ ] `pnpm lint` clean
  - [ ] `pnpm build` clean
  - [ ] Smoke MCP de las 5+ páginas tocadas + cualquier shared component
- [ ] Commit: `refactor(fe): migrar consumers de Chip/Button/SelectDropdown/Field/FieldGroup/UnsavedChangesModal a primitives`

---

## Commit 10 — chore(fe): borrar wrappers legacy

- [ ] Verificar grep cero ocurrencias:
  - [ ] `grep -rn 'components/Chip\|components/Button\|SelectDropdown\|components/Field\|FieldGroup\|UnsavedChangesModal' frontend/src/` → 0 matches
- [ ] Borrar:
  - [ ] `frontend/src/components/Chip.tsx`
  - [ ] `frontend/src/components/Button.tsx`
  - [ ] `frontend/src/components/SelectDropdown.tsx`
  - [ ] `frontend/src/components/Field.tsx`
  - [ ] `frontend/src/components/FieldGroup.tsx`
  - [ ] `frontend/src/components/UnsavedChangesModal.tsx`
- [ ] Quality gates final
- [ ] Commit: `chore(fe): borrar wrappers legacy ya migrados`

---

## Commit 11 — test(fe): stories de primitives propias

- [ ] Crear stories siguiendo CSF 3.0 + `tags: ['autodocs']`:
  - [ ] `primitives/Field/Field.stories.tsx`: Default + WithError + WithoutDescription
  - [ ] `primitives/Tag.stories.tsx`: AllTones (1 story que renderea las 5 tones)
  - [ ] `primitives/EmptyState/EmptyState.stories.tsx`: Default + WithoutActions
  - [ ] `primitives/FormRow.stories.tsx`: Cols1 + Cols2 + Cols3
  - [ ] `primitives/SectionHeader/SectionHeader.stories.tsx`: Default + WithoutDescription + WithMultipleActions
  - [ ] `primitives/ConfirmDialog/ConfirmDialog.stories.tsx`: usa `useConfirm` y un botón trigger — wrap el story con `<ConfirmProvider>`
  - [ ] `primitives/UnsavedChangesGuard/UnsavedChangesGuard.stories.tsx`: nota explicando que el flow real requiere router; story muestra el dialog estático
- [ ] Verificar a11y addon: cero violations en cada story
- [ ] `pnpm storybook` corre clean
- [ ] Commit: `test(fe): Storybook stories de primitives propias`

---

## Commit 12 — test(fe): stories showcase de shadcn nuevos

- [ ] Crear 1 story showcase por componente shadcn nuevo, mostrando variantes principales:
  - [ ] `ui/form.stories.tsx` (con RHF demo simple)
  - [ ] `ui/radio-group.stories.tsx`
  - [ ] `ui/checkbox.stories.tsx`
  - [ ] `ui/switch.stories.tsx`
  - [ ] `ui/breadcrumb.stories.tsx`
  - [ ] `ui/pagination.stories.tsx`
  - [ ] `ui/accordion.stories.tsx`
  - [ ] `ui/hover-card.stories.tsx`
  - [ ] `ui/context-menu.stories.tsx`
  - [ ] `ui/sidebar.stories.tsx`
  - [ ] `ui/calendar.stories.tsx`
  - [ ] `ui/drawer.stories.tsx`
- [ ] A11y addon clean en todas
- [ ] Commit: `test(fe): Storybook showcase para 12 shadcn nuevos`

---

## Commit 13 — docs(fe): DESIGN.md + ref desde CLAUDE.md

- [ ] Crear `frontend/DESIGN.md` con secciones:
  - [ ] 1. Design tokens (paleta oklch, tipografía, spacing, motion, shadows)
  - [ ] 2. Primitives inventory (Field, Tag, FormRow, SectionHeader, EmptyState, ConfirmDialog, UnsavedChangesGuard, PageShell)
  - [ ] 3. Conventions (las 6 reglas: cn, CVA, React 19, compound, explicit variants, children-over-render-props, state+actions+meta)
  - [ ] 4. Cuándo crear primitive vs page-specific (regla: 2+ páginas con misma API → primitive)
  - [ ] 5. Skills consultadas como autoridad
- [ ] Editar `CLAUDE.md` sección "Decisiones de diseño vivas" — agregar referencia a `frontend/DESIGN.md`
- [ ] Commit: `docs(fe): DESIGN.md + ref desde CLAUDE.md`

---

## Commit 14 — docs(fe): mock HTML autocontenido

- [ ] Crear `assets/mocks/03-primitives-showcase.html`:
  - [ ] Self-contained HTML con Tailwind CDN + tokens DS inline en `<style>`
  - [ ] Secciones: Field (estados), Tag (5 tones), EmptyState, ConfirmDialog (estático), SectionHeader, FormRow
- [ ] Abrir en browser, verificar visualmente
- [ ] Captura screenshot para PR description
- [ ] Commit: `docs(fe): assets/mocks/03-primitives-showcase.html`

---

## Commit 15 — test(fe): unit tests de primitives core

- [ ] Crear tests usando `renderWithProviders` de `frontend/src/test/render.tsx`:
  - [ ] `primitives/Field/Field.test.tsx`:
    - [ ] Renderea sin crash
    - [ ] `htmlFor` del Label matchea `id` del Input cuando se usa Field.Control
    - [ ] `aria-describedby` del Input incluye `descriptionId`
    - [ ] `aria-invalid` true cuando hay Field.Error con children
    - [ ] Field.Error con children empty no renderea
  - [ ] `primitives/Tag.test.tsx`:
    - [ ] Renderea con cada tone aplicando clase distinta
    - [ ] Default tone = neutral
    - [ ] className override prevalece (via tailwind-merge en cn)
  - [ ] `primitives/EmptyState/EmptyState.test.tsx`:
    - [ ] Renderea title + description + actions
    - [ ] Sin actions tampoco crashea
  - [ ] `primitives/ConfirmDialog/ConfirmDialog.test.tsx`:
    - [ ] Wrap test en `<ConfirmProvider>`
    - [ ] Llamar `confirm({...})` abre el dialog
    - [ ] Click confirm resuelve promesa con true
    - [ ] Click cancel resuelve con false
- [ ] `pnpm test --project unit run` → 10 baseline + ~15 nuevos = 25+ verdes
- [ ] Commit: `test(fe): unit tests de primitives core (Field, Tag, EmptyState, ConfirmDialog)`

---

## Verificación pre-PR

- [ ] `pnpm typecheck` + `pnpm lint` + `pnpm test --project unit run` + `pnpm build` clean
- [ ] `pnpm codegen` idempotente (cero diff)
- [ ] `pnpm storybook` corre, 20+ stories visibles, a11y sin violations
- [ ] `pnpm audit` clean
- [ ] Backend `pytest tests/unit/ -q` clean (no se tocó backend, debe seguir)
- [ ] Smoke MCP de 10 rutas autenticadas (Home, Dashboard, Documentacion, Acceso, Mis Generaciones, Requerimiento, Evaluadores, Evaluacion, Admin, EvaluatorPublic) → cero regresión visual
- [ ] `lib/api.legacy.ts` LOC sin cambios (no se tocó capa de datos)
- [ ] `wc -l frontend/src/lib/api.legacy.ts` registra el delta (debe ser 0)

---

## Crear PR

- [ ] `git push -u origin refactor/fe-arch-pr3-primitives`
- [ ] `gh pr create --base refactor/fe-architecture --title "feat(fe): PR FE-3 DS primitives + Storybook scaling"`
- [ ] PR description:
  - [ ] Link al SDD (spec.md, plan.md, tasks.md)
  - [ ] Tabla de los 15 commits
  - [ ] Resumen: 12 shadcn + 7 primitives + 6 wrappers borrados + Storybook 1→20+
  - [ ] Link al mock HTML
  - [ ] Antes/después screenshots de pages migradas
  - [ ] Quality gates output
  - [ ] Smoke MCP rutas verificadas

---

## STOP final

Esperando OK del usuario para arrancar IMPLEMENT (commit 1).

Una vez aprobado: commit único con los 3 archivos del SDD (`docs(specs): SPECIFY+PLAN+TASKS del PR FE-3`) antes de IMPLEMENT, siguiendo convención `feedback_sdd_commit_strategy.md`.

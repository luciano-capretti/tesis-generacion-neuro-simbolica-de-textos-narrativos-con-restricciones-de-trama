# PLAN — PR FE-3: Design system primitives + Storybook scaling

> Deriva de `spec.md` (este folder). Commits atómicos en orden de ejecución.

---

## Estrategia

15 commits temáticos. Cada uno deja el repo en estado verde (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`).

### Patrones obligatorios (skills consultadas)

Todos los commits de primitives siguen estos patrones sin excepción:

1. **React 19 nativo** (skill `vercel-composition-patterns react19-no-forwardref`):
   - `ref` como prop normal, NUNCA `forwardRef`
   - `use(Context)` en vez de `useContext(Context)`
   - Tipo de prop: `ref?: React.Ref<HTMLXxxElement>` en el FC

2. **CVA para variants** (skill `tailwind-design-system Pattern 1`):
   - `cva(baseClasses, { variants, defaultVariants })` para todo componente con variants
   - Exportar `xxxVariants` para que consumers compongan (`buttonVariants({variant, size, className})`)
   - NO `tailwind-variants` (tv) — mantenemos una sola lib
   - Tipo del prop: `VariantProps<typeof xxxVariants>`

3. **cn() helper** (`@/lib/cn`): único modo de componer clases; nunca template strings de clases dinámicas

4. **Compound components con shared context** (skill `architecture-compound-components` + `state-context-interface`):
   - `createContext<XxxContextValue | null>(null)`
   - Subcomponentes consumen via `use(XxxContext)`, lanzan error si null
   - Interface del context con shape `{ state, actions, meta }` cuando hay state real
   - Export como object: `export const Field = { Root, Label, Description, Control, Error }`

5. **Explicit variants > boolean props** (skill `architecture-avoid-boolean-props`):
   - `tone="success"` (enum) ✓ — NO `isSuccess` boolean
   - `<DangerConfirmDialog>` o `confirm({variant: "danger"})` — NO `<ConfirmDialog danger>`

6. **API shadcn-compatible** en todos los wrappers:
   - `className?: string` que se compone con `cn()` al final (override siempre gana)
   - `...props` spread al elemento root para que consumer pase aria/data attrs sin reabrir el componente
   - `defaultVariants` razonables para que la versión sin props funcione

Orden:
1. Setup (instalar 12 shadcn + pnpm install + verificación tokens).
2. Primitives core (Field compound, Tag, EmptyState refactor, FormRow, SectionHeader).
3. Primitives con state (ConfirmDialog + useConfirm provider, UnsavedChangesGuard).
4. PageShell refactor.
5. Migración de consumers + delete de wrappers legacy.
6. Storybook stories (1 commit por dominio).
7. DESIGN.md + mock HTML.

```
1.  chore(fe) install 12 shadcn nuevos
2.  feat(fe) primitives/Field compound (Root + Label + Control + Description + Error)
3.  feat(fe) primitives/Tag con tone semantico
4.  feat(fe) primitives/EmptyState refactor a primitives/
5.  feat(fe) primitives/FormRow + SectionHeader
6.  feat(fe) primitives/ConfirmDialog + useConfirm provider
7.  feat(fe) primitives/UnsavedChangesGuard + useUnsavedChanges
8.  refactor(fe) PageShell -> primitives/ con slot breadcrumbs
9.  refactor(fe) migrar consumers de Chip/Button/SelectDropdown/Field/FieldGroup/UnsavedChangesModal
10. chore(fe) borrar wrappers legacy (Chip, Button custom, SelectDropdown, Field, FieldGroup, UnsavedChangesModal)
11. test(fe) stories de primitives propias (7 archivos)
12. test(fe) stories de shadcn nuevos (12 showcases)
13. docs(fe) DESIGN.md + referencia desde CLAUDE.md
14. docs(fe) assets/mocks/03-primitives-showcase.html
15. test(fe) tests unit minimos de Field + Tag + EmptyState + ConfirmDialog
```

Tamaño estimado: ~2200 LOC (dentro del rango del SPECIFY).

---

## Commit 1 — chore(fe): instalar 12 shadcn nuevos + pnpm install

**Comandos**:
```bash
cd frontend
npx shadcn@latest add form radio-group checkbox switch breadcrumb pagination accordion hover-card context-menu sidebar calendar drawer
pnpm install   # OBLIGATORIO: shadcn agrega deps a package.json pero no resync el lockfile
```

**Verificación**:
- [ ] 12 archivos nuevos en `frontend/src/components/ui/`
- [ ] `package.json` + `pnpm-lock.yaml` ambos modificados (commit los 2 juntos)
- [ ] `pnpm typecheck` + `pnpm lint` + `pnpm build` clean
- [ ] Smoke visual rapido: levantar `pnpm dev`, navegar `/dashboard` (cero diff visual — nada usa los nuevos aun)
- [ ] Revisar cada nuevo `.tsx`: que use tokens del DS (`bg-background`, `text-foreground`, etc.) no defaults shadcn neutros. Si algun componente trae `bg-white` hardcoded, ajustar.

**Commit**: `chore(fe): instalar 12 shadcn primitives faltantes (form, radio-group, checkbox, switch, breadcrumb, pagination, accordion, hover-card, context-menu, sidebar, calendar, drawer)`

---

## Commit 2 — feat(fe): primitives/Field compound

**Files**:
- `frontend/src/components/primitives/Field/Field.tsx` (compound: Root + Label + Control + Description + Error)
- `frontend/src/components/primitives/Field/index.ts` (named exports)
- `frontend/src/components/primitives/index.ts` (barrel — re-exporta todo lo de primitives/)

**Diseño (compound + shared context + React 19)**:

```tsx
// Field/context.ts
interface FieldContextValue {
  state: { hasError: boolean };
  meta: { id: string; descriptionId: string; errorId: string };
}
const FieldContext = createContext<FieldContextValue | null>(null);

function useFieldContext(component: string): FieldContextValue {
  const ctx = use(FieldContext);  // React 19 use()
  if (!ctx) throw new Error(`${component} debe usarse dentro de Field.Root`);
  return ctx;
}

// Field/Field.tsx — composición sin forwardRef
function FieldRoot({
  children,
  id: providedId,
  className,
  ref,
  ...props
}: FieldRootProps & { ref?: React.Ref<HTMLDivElement> }) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const meta = { id, descriptionId: `${id}-desc`, errorId: `${id}-error` };
  // hasError se deriva del slot Error (presencia de children con texto)
  const [hasError, setHasError] = useState(false);
  const value = useMemo(() => ({ state: { hasError }, meta }), [hasError, id]);

  return (
    <FieldContext value={value}>
      <div ref={ref} className={cn("space-y-1.5", className)} {...props}>
        {children}
      </div>
    </FieldContext>
  );
}

function FieldLabel({ className, ref, ...props }) {
  const { meta } = useFieldContext("Field.Label");
  return <Label ref={ref} htmlFor={meta.id} className={cn("text-sm", className)} {...props} />;
}

function FieldDescription({ className, ref, ...props }) {
  const { meta } = useFieldContext("Field.Description");
  return (
    <p id={meta.descriptionId} ref={ref}
       className={cn("text-xs text-muted-foreground", className)} {...props} />
  );
}

function FieldControl({ children }: { children: ReactElement }) {
  const { state, meta } = useFieldContext("Field.Control");
  // Clona el hijo (Input/Select/Textarea) e inyecta id + aria-describedby + aria-invalid
  return cloneElement(children, {
    id: meta.id,
    "aria-describedby": cn(meta.descriptionId, state.hasError && meta.errorId),
    "aria-invalid": state.hasError || undefined,
  });
}

function FieldError({ children, className, ref, ...props }) {
  const { meta } = useFieldContext("Field.Error");
  if (!children) return null;
  return (
    <p id={meta.errorId} role="alert" ref={ref}
       className={cn("text-xs text-destructive", className)} {...props}>
      {children}
    </p>
  );
}

// Export como object (compound)
export const Field = { Root: FieldRoot, Label: FieldLabel, Description: FieldDescription, Control: FieldControl, Error: FieldError };
```

**Uso**:
```tsx
<Field.Root>
  <Field.Label>Email</Field.Label>
  <Field.Description>Usaremos este email para login</Field.Description>
  <Field.Control>
    <Input {...register("email")} />
  </Field.Control>
  <Field.Error>{errors.email?.message}</Field.Error>
</Field.Root>
```

**Por qué este shape**:
- Cero prop drilling: htmlFor + aria-describedby + aria-invalid se inyectan automáticamente via context
- Agnostic de RHF: el consumer pasa `{...register(...)}` o no
- React 19: `use(Context)` + `ref` como prop, no `forwardRef`
- `cn()` siempre, `className` del consumer override-able

**Verificación**:
- [ ] `pnpm typecheck` + `pnpm lint` clean
- [ ] No hay consumers todavia (commit aislado de la primitive)

**Commit**: `feat(fe): primitives/Field compound (Root + Label + Description + Control + Error)`

---

## Commit 3 — feat(fe): primitives/Tag con tone semantico

**Files**:
- `frontend/src/components/primitives/Tag.tsx`

**Diseño (CVA + React 19 ref + tokens del DS)**:

```tsx
// primitives/Tag.tsx
const tagVariants = cva(
  "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
  {
    variants: {
      tone: {
        info:    "bg-accent-fog text-accent-strong",       // tokens DS, no hex
        success: "bg-success-soft text-success",
        warning: "bg-mark text-mark-fg",
        danger:  "bg-danger-soft text-danger",
        neutral: "bg-muted text-muted-foreground",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export interface TagProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof tagVariants> {
  ref?: React.Ref<HTMLSpanElement>;
}

export function Tag({ className, tone, ref, ...props }: TagProps) {
  return <span ref={ref} className={cn(tagVariants({ tone, className }))} {...props} />;
}

export { tagVariants };
```

**Notas**:
- CVA (no tv): consistencia con shadcn `ui/*` existente
- React 19: `ref` prop directa, sin `forwardRef`
- Tokens del DS (`bg-accent-fog`, `text-success`) — si algún tone no tiene token, lo agregamos a `index.css` en este commit antes de usarlo
- Export `tagVariants` por si algún consumer necesita aplicar solo las clases sin el wrapper

**Verificación**: `pnpm typecheck` + `pnpm lint` clean.

**Commit**: `feat(fe): primitives/Tag con tone semantico (info/success/warning/danger/neutral)`

---

## Commit 4 — feat(fe): primitives/EmptyState refactor

**Files**:
- `frontend/src/components/primitives/EmptyState.tsx` (mover desde `components/EmptyState.tsx`)
- `frontend/src/components/EmptyState.tsx` (eliminar; re-export desde primitives temporal NO — el commit 9 migra los 3 consumers existentes)

**Refactor a compound** (skill `architecture-compound-components`):
```tsx
export const EmptyState = {
  Root: EmptyStateRoot,         // contenedor con padding + centrado
  Icon: EmptyStateIcon,         // slot icono, defaults a tamaño consistente
  Title: EmptyStateTitle,       // h3 con typography del DS
  Description: EmptyStateDescription,
  Actions: EmptyStateActions,   // slot CTA (puede ser 1+ Buttons)
};
```

**Uso**:
```tsx
<EmptyState.Root>
  <EmptyState.Icon><Inbox /></EmptyState.Icon>
  <EmptyState.Title>Sin generaciones</EmptyState.Title>
  <EmptyState.Description>Tu primera generación aparecerá acá.</EmptyState.Description>
  <EmptyState.Actions>
    <Button>Nueva</Button>
  </EmptyState.Actions>
</EmptyState.Root>
```

**Migración inmediata** de los 3 consumers existentes. **API publica cambia** (de `<EmptyState title="X" icon={...} cta={...} />` a compound), por eso conviene migrar en este commit y no en el masivo del commit 9.

Patrones aplicados:
- Compound + named subcomponents (no boolean props ni renderX)
- React 19: `ref` prop, no `forwardRef`
- `cn()` + `className` override

**Migración inmediata de los 3 consumers** (es low-risk, mismo API): grep, replace `from "@/components/EmptyState"` → `from "@/components/primitives"`.

**Verificación**: `pnpm typecheck` + smoke visual de las 3 pages.

**Commit**: `refactor(fe): mover EmptyState a primitives/`

---

## Commit 5 — feat(fe): primitives/FormRow + SectionHeader

**Files**:
- `frontend/src/components/primitives/FormRow.tsx`
- `frontend/src/components/primitives/SectionHeader.tsx`

**FormRow** (CVA + React 19 ref):
```tsx
const formRowVariants = cva("grid gap-4", {
  variants: {
    cols: { 1: "grid-cols-1", 2: "grid-cols-1 md:grid-cols-2", 3: "grid-cols-1 md:grid-cols-3" },
  },
  defaultVariants: { cols: 2 },
});

export function FormRow({ className, cols, ref, ...props }: FormRowProps & { ref?: React.Ref<HTMLDivElement> }) {
  return <div ref={ref} className={cn(formRowVariants({ cols, className }))} {...props} />;
}
```

**SectionHeader** (composition, slots como children — no render props):
```tsx
// Subcomponentes explícitos en vez de props renderActions / renderDescription
function SectionHeaderRoot({ children, className, ref, ...props }) {
  return <div ref={ref} className={cn("flex items-end justify-between gap-4 mb-6", className)} {...props}>{children}</div>;
}
function SectionHeaderTitle({ children, className, ref, ...props }) {
  return <h2 ref={ref} className={cn("font-display text-2xl", className)} {...props}>{children}</h2>;
}
function SectionHeaderDescription({ children, className, ref, ...props }) {
  return <p ref={ref} className={cn("text-sm text-muted-foreground mt-1", className)} {...props}>{children}</p>;
}
function SectionHeaderActions({ children, className, ref, ...props }) {
  return <div ref={ref} className={cn("flex items-center gap-2 shrink-0", className)} {...props}>{children}</div>;
}

export const SectionHeader = { Root: SectionHeaderRoot, Title: SectionHeaderTitle, Description: SectionHeaderDescription, Actions: SectionHeaderActions };
```

**Uso**:
```tsx
<SectionHeader.Root>
  <div>
    <SectionHeader.Title>Mis generaciones</SectionHeader.Title>
    <SectionHeader.Description>{n} cuentos</SectionHeader.Description>
  </div>
  <SectionHeader.Actions>
    <Button>Nueva</Button>
  </SectionHeader.Actions>
</SectionHeader.Root>
```

**Verificación**: `pnpm typecheck` + `pnpm lint` clean.

**Commit**: `feat(fe): primitives/FormRow + SectionHeader`

---

## Commit 6 — feat(fe): primitives/ConfirmDialog + useConfirm provider

**Files**:
- `frontend/src/components/primitives/ConfirmDialog/ConfirmDialog.tsx` (componente declarativo)
- `frontend/src/components/primitives/ConfirmDialog/ConfirmProvider.tsx` (context + provider con cola interna)
- `frontend/src/components/primitives/ConfirmDialog/useConfirm.ts` (hook imperativo `await confirm({...})`)
- `frontend/src/components/primitives/ConfirmDialog/index.ts`
- `frontend/src/providers/AppProviders.tsx` (agregar `<ConfirmProvider>` dentro del árbol)

**Diseño (state + actions + meta context, React 19 use())**:

```tsx
// ConfirmProvider.tsx
interface ConfirmState {
  open: boolean;
  options: ConfirmOptions | null;
}

interface ConfirmActions {
  request: (options: ConfirmOptions) => Promise<boolean>;
  resolve: (value: boolean) => void;
}

interface ConfirmContextValue {
  state: ConfirmState;
  actions: ConfirmActions;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConfirmState>({ open: false, options: null });
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const actions: ConfirmActions = useMemo(() => ({
    request: (options) => new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setState({ open: true, options });
    }),
    resolve: (value) => {
      resolverRef.current?.(value);
      resolverRef.current = null;
      setState({ open: false, options: null });
    },
  }), []);

  const value = useMemo(() => ({ state, actions }), [state, actions]);

  return (
    <ConfirmContext value={value}>
      {children}
      <ConfirmDialog />  {/* Mount unico controlado por context */}
    </ConfirmContext>
  );
}

// useConfirm.ts — API imperativo
export function useConfirm() {
  const ctx = use(ConfirmContext);
  if (!ctx) throw new Error("useConfirm debe usarse dentro de ConfirmProvider");
  return ctx.actions.request;
}

// ConfirmDialog.tsx — UI declarativa, consume del context
function ConfirmDialog() {
  const { state, actions } = use(ConfirmContext)!;
  if (!state.options) return null;
  // AlertDialog de shadcn con title/description/confirm/cancel
  // onConfirm: actions.resolve(true)
  // onCancel: actions.resolve(false)
  ...
}
```

**Uso**:
```tsx
const confirm = useConfirm();
const ok = await confirm({
  title: "Eliminar generación",
  description: "Esta acción no se puede deshacer.",
  confirmLabel: "Eliminar",
  variant: "danger",
});
if (ok) deleteGeneration(...);
```

**Notas**:
- Interface `{ state, actions, meta }` reusable (skill `state-context-interface`)
- `state` (open + options) y `actions` (request + resolve) decoupled
- ConfirmProvider monta UN `<ConfirmDialog>` que se reusa para todas las invocaciones (no portal manual)
- Sin variant `<DangerConfirmDialog>` separado: `variant: "danger"` es un enum explícito (skill `architecture-avoid-boolean-props`), no boolean
- `AppProviders.tsx` agrega `<ConfirmProvider>` debajo de `<AuthProvider>` (necesita estar dentro de Router para que confirms en pages funcionen)

**Verificación**: `pnpm typecheck` + smoke (montar dummy en una page y probar).

**Commit**: `feat(fe): primitives/ConfirmDialog (declarativo) + useConfirm (imperativo) + provider`

---

## Commit 7 — feat(fe): primitives/UnsavedChangesGuard

**Files**:
- `frontend/src/components/primitives/UnsavedChangesGuard/UnsavedChangesGuard.tsx`
- `frontend/src/hooks/useUnsavedChanges.ts` (refactor del existente — verificar si ya existe)

**Diseño (children-over-render-props, React 19 use())**:

```tsx
// hooks/useUnsavedChanges.ts
export function useUnsavedChanges(dirty: boolean, message?: string) {
  const confirm = useConfirm();  // reusa el provider del commit 6
  const blocker = useBlocker(dirty);

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    confirm({
      title: "Salir sin guardar",
      description: message ?? "Tenés cambios sin guardar. ¿Salir igual?",
      confirmLabel: "Salir",
      variant: "danger",
    }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm, message]);
}

// primitives/UnsavedChangesGuard.tsx — wrapper declarativo opcional
export function UnsavedChangesGuard({ when, message }: { when: boolean; message?: string }) {
  useUnsavedChanges(when, message);
  return null;
}
```

**Uso (2 formas)**:
```tsx
// Declarativo (preferido para forms simples)
<UnsavedChangesGuard when={dirty} />

// Hook directo (cuando el component ya está hookeado a state)
function MyForm() {
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  ...
}
```

Reemplaza `components/UnsavedChangesModal.tsx` (4 consumers, migrados en commit 9).

**Notas**:
- Reusa `useConfirm` del commit 6 — cero duplicación de UI de dialog
- `useBlocker` de react-router v7 (data router) — compatible con el router actual
- Pattern children-over-render-props: el "guard" es un componente sin children (efectos puros), no un render-prop wrapper

**Verificación**: `pnpm typecheck` clean. Smoke real va en commit 9 (migración).

**Commit**: `feat(fe): primitives/UnsavedChangesGuard usando useBlocker + useConfirm`

---

## Commit 8 — refactor(fe): PageShell -> primitives/ con slot breadcrumbs

**Files**:
- `frontend/src/components/primitives/PageShell.tsx` (mover desde `components/PageShell.tsx`)
- `frontend/src/components/primitives/PageShell.stories.tsx` (mover la story existente)
- 13 consumers que importan PageShell → actualizar imports a `@/components/primitives`

**Cambios internos** (compound + React 19):

Refactor a compound para consistencia con el resto:
```tsx
export const PageShell = {
  Root: PageShellRoot,           // wrapper full-height, max-width, padding responsive
  Breadcrumbs: PageShellBreadcrumbs,   // slot opcional, render solo si presente
  Header: PageShellHeader,       // contenedor para SectionHeader o custom
  Content: PageShellContent,     // main flex-1 con padding
};
```

API legacy queda con compatibility shim por 1 PR — re-export del componente single-prop si hay consumers con shape viejo. PR FE-4 los migra al compound.

Patrones aplicados:
- Compound (skill `architecture-compound-components`)
- React 19: `ref` prop, no `forwardRef`
- `cn()` + `className` override en cada subcomponente

**Verificación**: `pnpm typecheck` + smoke MCP de 3 pages random que usen PageShell (no regresión visual).

**Commit**: `refactor(fe): mover PageShell a primitives/ + slot breadcrumbs opcional`

---

## Commit 9 — refactor(fe): migrar consumers de wrappers legacy

**Files modificados** (estimado por grep ~10 archivos):
- `frontend/src/components/RouteErrorBoundary.tsx` (usa `Button` custom)
- `frontend/src/pages/Evaluacion.tsx` (Field/FieldGroup)
- `frontend/src/pages/Evaluadores.tsx` (Field/FieldGroup + Button)
- `frontend/src/pages/Home.tsx` (Button)
- `frontend/src/pages/Requerimiento.tsx` (Field/FieldGroup + SelectDropdown + Button)
- `frontend/src/components/index.ts` (limpiar re-exports de wrappers borrados)
- Consumers de `<Chip>` → `<Tag>` o `<Badge>` directo según semántica
- Consumers de `<UnsavedChangesModal>` → `<UnsavedChangesGuard>`

**Patrón**:
- `<Button variant="...">` custom → `<Button>` de `@/components/ui/button` con la misma variant
- `<Chip>` → `<Tag tone="...">` (semántico) o `<Badge>` si era cosmético
- `<SelectDropdown>` → `<Select>` shadcn
- `<Field label="X">` viejo → `<Field.Root> + <Field.Label>X</Field.Label> + ...`
- `<FieldGroup>` → `<FormRow>` del commit 5

**Verificación**:
- [ ] `pnpm typecheck` clean
- [ ] `pnpm lint` clean
- [ ] `pnpm build` clean
- [ ] Smoke MCP de las 5 páginas tocadas + Home + login → cero regresión visual
- [ ] Cero referencias a los wrappers legacy (validar con grep en commit 10)

**Commit**: `refactor(fe): migrar consumers de Chip/Button/SelectDropdown/Field/FieldGroup/UnsavedChangesModal a primitives`

---

## Commit 10 — chore(fe): borrar wrappers legacy

**Files borrados**:
- `frontend/src/components/Chip.tsx`
- `frontend/src/components/Button.tsx` (custom)
- `frontend/src/components/SelectDropdown.tsx`
- `frontend/src/components/Field.tsx`
- `frontend/src/components/FieldGroup.tsx`
- `frontend/src/components/UnsavedChangesModal.tsx`
- `frontend/src/components/EmptyState.tsx` (ya migrado en commit 4)
- `frontend/src/components/PageShell.tsx` (ya migrado en commit 8)

**Verificación**:
- [ ] `grep -rn 'components/Chip\|components/Button\|SelectDropdown\|components/Field\|FieldGroup\|UnsavedChangesModal\|components/EmptyState\|components/PageShell' frontend/src/` → cero ocurrencias
- [ ] `pnpm typecheck` + `pnpm lint` + `pnpm build` clean

**Commit**: `chore(fe): borrar wrappers legacy ya migrados`

---

## Commit 11 — test(fe): stories de primitives propias

**Files nuevos**:
- `frontend/src/components/primitives/Field/Field.stories.tsx`
- `frontend/src/components/primitives/Tag.stories.tsx` (variants: 5 tones)
- `frontend/src/components/primitives/EmptyState.stories.tsx`
- `frontend/src/components/primitives/FormRow.stories.tsx`
- `frontend/src/components/primitives/SectionHeader.stories.tsx`
- `frontend/src/components/primitives/ConfirmDialog/ConfirmDialog.stories.tsx`
- `frontend/src/components/primitives/UnsavedChangesGuard/UnsavedChangesGuard.stories.tsx` (story declarativa — el flow real necesita router, queda como nota)

**Convención por story**:
- 1 export `Default`
- Exports adicionales por variant principal (ej: `WithError`, `Disabled`, `Loading`)
- `tags: ['autodocs']` para que Storybook genere docs automáticas

**Verificación**: `pnpm storybook` → 7+ stories nuevas visibles; addon a11y sin violations.

**Commit**: `test(fe): Storybook stories para primitives propias`

---

## Commit 12 — test(fe): stories showcase de shadcn nuevos

**Files nuevos**:
- `frontend/src/components/ui/form.stories.tsx`
- `frontend/src/components/ui/radio-group.stories.tsx`
- `frontend/src/components/ui/checkbox.stories.tsx`
- `frontend/src/components/ui/switch.stories.tsx`
- `frontend/src/components/ui/breadcrumb.stories.tsx`
- `frontend/src/components/ui/pagination.stories.tsx`
- `frontend/src/components/ui/accordion.stories.tsx`
- `frontend/src/components/ui/hover-card.stories.tsx`
- `frontend/src/components/ui/context-menu.stories.tsx`
- `frontend/src/components/ui/sidebar.stories.tsx`
- `frontend/src/components/ui/calendar.stories.tsx`
- `frontend/src/components/ui/drawer.stories.tsx`

**Convención**: cada story muestra el componente en sus variantes principales (1 export `Default` + variants).

**Verificación**: `pnpm storybook` → 19+ stories totales; a11y sin violations.

**Commit**: `test(fe): Storybook showcase stories para 12 shadcn nuevos`

---

## Commit 13 — docs(fe): DESIGN.md + referencia desde CLAUDE.md

**Files**:
- `frontend/DESIGN.md` (nuevo, generado con skill `design-md`)
- `CLAUDE.md` (agregar referencia en sección "Decisiones de diseño vivas")

**Contenido DESIGN.md**:
1. Tokens (paleta oklch, tipografía Fraunces/Geist, spacing, motion, shadows)
2. Primitives (Field, FormRow, SectionHeader, EmptyState, ConfirmDialog, UnsavedChangesGuard, Tag, PageShell)
3. Conventions:
   - **cn()** siempre, nunca template strings de clases
   - **CVA** para variants (`xxxVariants` exportado + `VariantProps<typeof xxxVariants>`). No tailwind-variants (tv) — un solo vocabulario en el repo.
   - **React 19 nativo**: `ref` como prop normal (no `forwardRef`), `use(Context)` (no `useContext()`)
   - **Compound components** con shared context `createContext + use()` para wiring de a11y interno. Export como object (`Field.Root`, `Field.Label`, etc.)
   - **Explicit variants > boolean props**: `tone="success"`, `variant="danger"`, no `isDanger`. Si crece a 4+ booleans, dividir en componentes explícitos (`<ThreadComposer>` vs `<ChannelComposer>`).
   - **Children-over-render-props**: composición via children/slots, no `renderHeader`/`renderActions`.
   - **State + actions + meta** interface en contexts: state (reactive), actions (mutators), meta (refs/ids/non-reactive).
   - Imports absolutos `@/...` cross-folder
   - Cero inline styles salvo gradients dinámicos (con comment)
   - Forms con RHF + Zod resolver (en PR FE-4 se ve en acción)
   - Loading: skeleton default; spinner solo para acciones puntuales
   - A11y: focus-visible:ring obligatorio en interactivos; aria-label o texto visible
   - i18n: cero strings hardcoded; siempre `t("ns.key")`
4. Cuándo crear primitive vs componente page-specific (criterio: si se usa en 2+ páginas con misma API → primitive)
5. Skills consultadas como autoridad: `vercel-composition-patterns`, `tailwind-design-system`, `vercel-react-best-practices`, `shadcn`

**Verificación**: DESIGN.md existe, link desde CLAUDE.md.

**Commit**: `docs(fe): DESIGN.md (tokens + primitives + conventions) + ref desde CLAUDE.md`

---

## Commit 14 — docs(fe): mock HTML autocontenido de primitives

**Files**:
- `assets/mocks/03-primitives-showcase.html`

HTML estático autocontenido con todas las primitives en uso (incluyendo cómo se ven los 5 tones de Tag, los estados de Field con error, ConfirmDialog estático, etc.). Abrible en browser sin docker.

**Verificación**: abrir en browser, captura visual.

**Commit**: `docs(fe): assets/mocks/03-primitives-showcase.html`

---

## Commit 15 — test(fe): unit tests minimos de primitives core

**Files nuevos**:
- `frontend/src/components/primitives/Field/Field.test.tsx`
- `frontend/src/components/primitives/Tag.test.tsx`
- `frontend/src/components/primitives/EmptyState.test.tsx`
- `frontend/src/components/primitives/ConfirmDialog/ConfirmDialog.test.tsx` (cubre flujo imperativo: render provider, llamar confirm, click confirm/cancel, verificar resolve)

**Tests por archivo**: 2-4 tests core (renderea, props funcionan, a11y básico).

**Verificación**: `pnpm test --project unit run` → 10 anteriores + ~15 nuevos = 25+ verdes.

**Commit**: `test(fe): unit tests de primitives core (Field, Tag, EmptyState, ConfirmDialog)`

---

## Orden de dependencias

```
1 (install shadcn) ─── independiente, primero
2 (Field) ──────────── depende de 1 (Label/Input shadcn)
3 (Tag) ────────────── depende de 1 (Badge shadcn)
4 (EmptyState) ────── independiente (refactor)
5 (FormRow/SectionHeader) ── independiente
6 (ConfirmDialog) ───── depende de 1 (AlertDialog shadcn)
7 (UnsavedChangesGuard) ── depende de 6 (useConfirm)
8 (PageShell) ────────── independiente (refactor)
9 (migrar consumers) ── depende de 2,3,4,5,6,7,8
10 (delete legacy) ──── depende de 9
11 (stories primitives) ── depende de 2-8
12 (stories shadcn) ───── depende de 1
13 (DESIGN.md) ───────── independiente
14 (mock HTML) ────────── depende de 2-8
15 (unit tests) ──────── depende de 2-8
```

---

## Verificación pre-PR

- [ ] `pnpm typecheck` + `pnpm lint` + `pnpm test --project unit run` + `pnpm build` clean
- [ ] `pnpm codegen` idempotente
- [ ] `pnpm storybook` corre, 20+ stories visibles, a11y sin violations
- [ ] `pnpm audit` clean
- [ ] Smoke MCP de 10 rutas autenticadas
- [ ] `lib/api.legacy.ts` LOC sin cambios (PR3 no toca capa de datos)
- [ ] PR description con before/after screenshots de las pages migradas + link al mock HTML

---

## Crear PR

- [ ] `gh pr create --base refactor/fe-architecture --title "feat(fe): PR FE-3 DS primitives + Storybook scaling"`
- Description incluye:
  - Link al spec/plan/tasks
  - Resumen de 12 shadcn + 7 primitives + 6 wrappers borrados
  - Storybook before/after (1 → 20+ stories)
  - Link al mock HTML
  - Smoke MCP de las 10 rutas

---

## STOP final

Esperando OK para arrancar TASKS.

Tras OK de TASKS: commit único con los 3 archivos del SDD (`docs(specs): SPECIFY+PLAN+TASKS del PR FE-3`) antes de IMPLEMENT.

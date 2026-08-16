# SPECIFY — PR FE-3: Design system primitives + Storybook scaling

> Parte del refactor maestro `docs/specs/2026-05-17-fe-architecture/`.
> Rama: `refactor/fe-arch-pr3-primitives` (sale de `refactor/fe-architecture`).
> Predecesor: PR FE-2 capa de datos (mergeado en `refactor/fe-architecture` el 2026-05-18, commit `f528a8b`).

---

## 1. Objetivo

Consolidar la capa de **componentes primitivos** sobre shadcn/ui: instalar los shadcn que faltan, crear composiciones propias (Field compound, FormRow, SectionHeader, EmptyState, ConfirmDialog, UnsavedChangesGuard, Tag), refactorizar `PageShell`, eliminar wrappers redundantes (`Chip`, `Button` custom, `SelectDropdown`, `Field` viejo), y **escalar Storybook** con una story por primitive nueva.

Al final del PR:
- 12 shadcn nuevos instalados con tokens del DS aplicados (no defaults shadcn).
- 7 primitives propias en `components/primitives/` con stories + tests unit mínimos.
- 4 wrappers legacy eliminados; consumidores migrados.
- Storybook crece de 1 story a 15+.
- `frontend/DESIGN.md` documenta tokens + primitives + conventions.

**Lo que NO entra**: refactor de mega-páginas (PRs 5-8). Esas siguen usando los wrappers actuales y se migran a las primitives nuevas dentro de sus PRs propios.

---

## 2. Motivación

Hoy la capa de componentes mezcla 3 estilos:
1. **shadcn primitives** (`components/ui/*`): 26 generados con CLI, sin custom.
2. **Wrappers propios sobre shadcn** (`Chip`, `Button`, `SelectDropdown`, `Field`): re-inventan API que shadcn ya provee. Confusión cuando un colaborador no sabe cuál usar.
3. **Composiciones útiles sueltas** (`EmptyState`, `PageShell`, `CharacterBlock`, etc.): no siguen convención compartida — algunos exportan default, otros named; algunos usan `cn()` consistente, otros `cva`, otros string concat.

Síntomas:
- Para hacer un form nuevo, hay que decidir si usar `Field` custom o `<Label>+<Input>` de shadcn directo o `FieldGroup`. No hay regla.
- `Chip` re-exporta `Badge` con renaming inútil → 2 nombres para lo mismo.
- `Button` custom envuelve `ui/button` con menos features → confusión.
- Cero stories en Storybook (1 placeholder) → no hay docs vivas del DS ni regresión visual.
- Sin **`<Field>` compound canónico** (Field.Label / Field.Description / Field.Control / Field.Error), cada form arma su propio markup → divergencia silenciosa de estados de error / a11y.

PRs 4-8 van a apoyarse fuertemente en estas primitives. Si no las consolido ahora, cada PR posterior re-inventa o copia patrones.

---

## 3. Alcance

### A. Shadcn primitives faltantes (instalar)

`npx shadcn@latest add ...`:

- **`form`** — wrapper RHF + Zod resolver (consumido en PR FE-4 con Acceso + PR FE-7 con Requerimiento)
- **`radio-group`** — ARIA radios reales (hoy hay `role="radiogroup"` sin radios en EvaluatorApp)
- **`checkbox`** — filtros admin, evaluator preferences
- **`switch`** — toggles binarios (theme, dev mode, debug)
- **`breadcrumb`** — navegación admin
- **`pagination`** — listas largas (Shelf, AdminUsers, AdminPairs)
- **`accordion`** — Documentacion + Admin filters
- **`hover-card`** — tooltips ricos en StoryCard
- **`context-menu`** — acciones secundarias en MyGenerationListItem
- **`sidebar`** — AdminShell
- **`calendar`** — filtros de fecha admin
- **`drawer`** — mobile equivalente de Sheet (vaul ya está como dep)

Cada uno verificado contra los tokens del DS: que use `bg-background`, `text-foreground`, etc. (los bridges del DS ya están en `index.css`).

**`pnpm install` obligado después** (memoria `feedback_shadcn_add.md`).

### B. Composiciones propias en `components/primitives/`

Crear:

1. **`<Field>` compound** (`primitives/Field/`):
   - `Field.Root` + `Field.Label` + `Field.Description` + `Field.Control` + `Field.Error`.
   - Wrapper consistente sobre shadcn `Label` + `Input/Textarea/Select`.
   - Integra con RHF (`useFormField` context) opcionalmente, sin hacerlo obligatorio (consumers sin RHF deben poder usarlo).
   - Reemplaza `components/Field.tsx` + `components/FieldGroup.tsx`.

2. **`<FormRow>`** (`primitives/FormRow.tsx`):
   - Layout responsive grid de Fields (1 col mobile, 2 col tablet+).

3. **`<SectionHeader>`** (`primitives/SectionHeader.tsx`):
   - Title + description + slot de acciones derecha.
   - Reemplaza JSX repetido al inicio de cada página.

4. **`<EmptyState>`** (`primitives/EmptyState.tsx`):
   - Refactor del actual: icon + title + description + CTA opcional.
   - Mantener API pública para no romper consumers.

5. **`<ConfirmDialog>`** (`primitives/ConfirmDialog.tsx`):
   - AlertDialog wrapper con title/description/confirm/cancel + loading state.
   - Promise-based API: `await confirm({title, description})`.

6. **`<UnsavedChangesGuard>`** (`primitives/UnsavedChangesGuard/`):
   - Hook `useUnsavedChanges(dirty: boolean)` + componente que muestra `<ConfirmDialog>` cuando react-router intenta navegar con `dirty=true`.
   - Reemplaza `components/UnsavedChangesModal.tsx` + lógica suelta en MisGeneraciones/Evaluacion.

7. **`<Tag>`** (`primitives/Tag.tsx`):
   - Wrapper semántico sobre shadcn `Badge` con variants tipo `tone="info" | "success" | "warning" | "danger" | "neutral"`.
   - Reemplaza `components/Chip.tsx`.

### C. Refactor `<PageShell>`

- Mantener API pública.
- Limpiar internals.
- Sumar slot `breadcrumbs` opcional (consumido en AdminShell de PR FE-4).
- Mover de `components/PageShell.tsx` a `components/primitives/PageShell.tsx`.

### D. Wrappers a eliminar

| Archivo | Reemplazo | Migración de consumers |
|---|---|---|
| `components/Chip.tsx` | `<Tag>` (variantes con tone) o `<Badge>` directo | Grep + migrar todos los `<Chip>` |
| `components/Button.tsx` (custom) | `<Button>` de `components/ui/button` directo | Grep + actualizar imports |
| `components/SelectDropdown.tsx` | `<Select>` de shadcn directo | Grep + migrar |
| `components/Field.tsx` (actual) | `<Field>` compound nuevo | Grep + migrar |
| `components/FieldGroup.tsx` | `<Field>` compound nuevo | Grep + migrar |
| `lib/useFocusTrap.ts` (si existe) | Radix lo cubre nativamente | Verificar y borrar si no se usa fuera de Radix |

### E. Storybook scaling

- 1 story por primitive nueva en `components/primitives/*.stories.tsx`:
  - Default + variants principales
  - Disabled / error / loading states cuando aplique
- 1 story por shadcn nuevo agregado mostrando todas las variantes (showcase).
- Total esperado: 12 shadcn + 7 primitives = **~19 stories nuevas** (más la actual de PageShell = 20).
- A11y addon ya viene con Storybook: cero violations en stories nuevas.

### F. DESIGN.md

- Generar `frontend/DESIGN.md` (skill `design-md`) documentando:
  - Tokens (paleta oklch, tipografía, spacing, motion, shadows).
  - Primitives (Field, FormRow, SectionHeader, EmptyState, ConfirmDialog, Tag).
  - Conventions (cn(), tailwind-variants vs cva, naming, error handling, a11y baseline).
- Documento vivo, referenciado desde `CLAUDE.md` para futuros PRs.

### G. Mocks visuales

- `assets/mocks/03-primitives-showcase.html` (autocontenido) con todas las primitives en uso para review visual antes de mergear.

---

## 4. Fuera de alcance

- Refactor de Acceso/Home/Documentacion para usar `<Field>` compound. Eso es **PR FE-4** (layouts + a11y baseline).
- Migración de mega-páginas a las primitives nuevas. Cada una se migra en su PR (5-8).
- Auditoría de deps "TBD" del plan extenso (`react-pageflip`, `lottie-react`, `react-pdf`, `react-calendar-heatmap`, `vaul`, `embla-carousel-react`). Se hace en PR FE-8 cleanup.
- Visual regression con Chromatic (decisión abierta, ver §6).
- A11y sweep global (PR FE-4).
- Mover hooks que aún quedan en `lib/` (ya se hizo en PR FE-1).
- Tests de componentes shadcn primitives (son del CLI, no los testamos).

---

## 5. Decisiones tomadas (sujetas a refinement en preguntas §6)

| # | Decisión | Justificación |
|---|---|---|
| 1 | Crear primitives en `components/primitives/` nuevo dir | Separación clara entre shadcn (ui/) y composiciones propias |
| 2 | `<Field>` compound (Field.Root + Field.Label + …) en vez de props | Composición > config; consumer arma el shape que necesita |
| 3 | `<Tag>` con `tone` prop (no `variant`) | `variant` es shadcn vocab; `tone` es semántica (info/success/warning/danger) y deja `variant` libre para futuros usos |
| 4 | Storybook 1 story por primitive + 1 showcase por shadcn nuevo | Cobertura mínima útil; expandir es lineal después |
| 5 | DESIGN.md con skill `design-md` | Output predecible, vive en repo, ref desde CLAUDE.md |
| 6 | Mantener `react-router-dom v7` para `UnsavedChangesGuard` (useBlocker) | Sin migración de router en PR FE-3 |
| 7 | NO migrar consumers de Chip/Button/SelectDropdown/Field en este PR salvo lo mínimo para que tsc pase | Migración masiva entra en su PR correspondiente; este PR es "platform" |
| 8 | Wait — corrección: SÍ migrar TODOS los consumers (sino no podemos borrar los wrappers legacy) | Borrar el wrapper sin migrar consumers rompe build. Decisión: migrar todos en este PR como parte del cleanup. |
| 9 | **CVA para variants** (no tailwind-variants/tv) — consistencia con shadcn ui/* existente | Skill `tailwind-design-system` usa CVA; mezclar tv + cva es 2 vocabularios para mismo trabajo. cva queda como única fuente |
| 10 | **React 19 nativo** en todas las primitives: `ref` como prop (no `forwardRef`), `use(Context)` (no `useContext()`) | Skill `vercel-composition-patterns react19-no-forwardref` lo marca crítico; React 19.1.1 ya está en el proyecto |
| 11 | **Field compound con shared context** (`createContext` interno) que comparte `id`, `descriptionId`, `errorId` entre subcomponentes | Wiring de a11y (`aria-describedby`, `htmlFor`) automático sin prop drilling. Skill `architecture-compound-components` |
| 12 | **`state` + `actions` + `meta` interface** en ConfirmProvider | Skill `state-context-interface` — pattern reusable, evita acoplar UI a implementación específica |

---

## 6. Decisiones cerradas (responden las preguntas abiertas)

1. **PR único con commits atómicos**. Las primitives sin sus stories y sin cleanup quedan a medias y bloquean PR FE-4. Si en PLAN el scope crece más de 3000 LOC, re-evaluamos split.
2. **`<Field>` agnostic de RHF**. Acoplar a RHF lo haría inutilizable para forms simples. RHF se conecta manualmente desde el consumer cuando aplique (PR FE-4 lo hará en Acceso).
3. **`<ConfirmDialog>` con AMBAS APIs**. Hook `useConfirm()` (imperativo `await confirm({...})`) + componente declarativo `<ConfirmDialog open={x}>`. El hook monta internamente el componente via context provider en AppProviders.
4. **`<Tag>` con `tone` semántico** (no reemplazar Chip por Badge directo). Marca dirección clara para futuros colores semánticos sin invadir el `variant` de shadcn.
5. **DESIGN.md con ambos scopes**: tokens + primitives + guía de convenciones (cuándo crear primitive vs page-specific, naming, a11y baseline).
6. **Chromatic NO en este PR**, queda como CO. Suma integración externa (account + CI step) que merece su propio PR pequeño.
7. **Migrar TODOS los consumers de wrappers legacy** en este PR. Si la migración crece >500 LOC, aplicar ESLint deprecation warning + diferir al siguiente PR.

---

## 7. Criterios de aceptación

- [ ] 12 shadcn primitives instalados, todos compilando contra los tokens (no defaults shadcn neutros)
- [ ] 7 primitives propias en `components/primitives/` con TS strict, props documentadas
- [ ] Cero referencias a `<Chip>`, `<Button>` custom, `<SelectDropdown>`, `<Field>` viejo, `<FieldGroup>` en src/
- [ ] `pnpm typecheck` + `pnpm lint` + `pnpm test --project unit run` + `pnpm build` clean
- [ ] `pnpm storybook` muestra 15+ stories nuevas; a11y addon sin violations
- [ ] `pnpm codegen` idempotente
- [ ] `frontend/DESIGN.md` existe + referenciado desde `CLAUDE.md`
- [ ] `assets/mocks/03-primitives-showcase.html` abierto en browser muestra todas las primitives correctamente
- [ ] Smoke MCP de 10 rutas autenticadas: cero regresión visual
- [ ] `lib/api.legacy.ts` LOC no aumenta (PR3 no toca capa de datos)

---

## 8. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Tokens del DS chocan con defaults shadcn al instalar componentes nuevos | Media | Bajo | Bridges `@theme inline` ya mapean en `index.css`; solo verificar visualmente |
| Migración masiva de consumers genera regresiones visuales sutiles | Media | Medio | Smoke MCP por ruta + comparación visual contra screenshots actuales |
| `<Field>` compound rompe forms existentes con shapes raros | Baja | Medio | Compound es opt-in: forms existentes siguen usando `<Label>+<Input>` directo si no migran |
| Storybook config rompe con primitives nuevas (provider faltante) | Baja | Bajo | Decorator global con QueryProvider + ThemeProvider + i18n |
| `pnpm install` post-shadcn no se corre y docker build rompe | Media | Alto | Memoria `feedback_shadcn_add.md` + verificación en cada commit |
| `<ConfirmDialog>` imperativo requiere portal/context manager | Baja | Bajo | Patrón conocido (montar provider en AppProviders) |
| useBlocker de react-router rompe con Suspense / data router transitions | Baja | Medio | Tests E2E del flow MisGeneraciones cubren después en PR FE-6 |

---

## 9. Tamaño estimado

- Shadcn install + theme verify: ~50 LOC delta (mayormente nuevos archivos del CLI)
- 7 primitives: ~700 LOC (incluye types + variants)
- Stories: ~600 LOC (1 story × ~30 LOC promedio × 19)
- Migración de consumers: ~300 LOC delta (mayormente reemplazos 1:1)
- PageShell refactor: ~80 LOC delta
- DESIGN.md: ~400 LOC
- Mock HTML: ~500 LOC

**Total estimado**: ~2600 LOC (sin contar shadcn auto-generado).

Si crece más allá de 3000 LOC, evaluar split a PR-3a / PR-3b en PLAN.

---

## 10. Out-of-scope explícito que NO debe escalar acá

- Visual rediseño (PRs 5-8 hacen ajustes por página).
- Migración de mega-páginas.
- Optimizaciones de bundle (rollup-plugin-visualizer ya disponible pero análisis es PR aparte).
- i18n strings (carry-over).
- A11y sweep global (PR FE-4).
- Chromatic / visual regression (CO).

---

## Próxima fase

PLAN. Lista de commits atómicos derivada de este SPECIFY. **STOP — esperando OK del usuario + respuestas a las 7 preguntas abiertas (o "vamos con tus sugerencias").**

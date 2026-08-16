# Plan: Label inset (caja única) en inputs del FE

Implementa la [spec](./spec.md).

## Diseño técnico de la variante inset

Todo vive en `frontend/src/components/primitives/Field/Field.tsx` (+ `index.ts`).
El `variant` viaja por el `FieldContext` existente.

### Caja (`Field.Root` inset)

- El `FieldRoot` inset **particiona** sus children: lo que NO es
  `Field.Description`/`Field.Error` va dentro de la **caja**; Description/Error
  quedan como hermanos **debajo** de la caja.
- La caja es un `div` con clases Tailwind que replican el skin editorial de
  `Input` pero en el contenedor + `focus-within`:
  `rounded-[var(--radius-sm)] border border-line bg-[var(--surface-raised)]
  shadow-[var(--shadow-inset)]`, transición, `hover:border-ink-mute`,
  `focus-within:border-[var(--accent)] focus-within:shadow-[var(--shadow-focus-warm),var(--shadow-inset)]`,
  y `has-[[aria-invalid=true]]:border-[var(--color-danger)]`.
- El **control interno se desnuda** vía selector descendiente Tailwind sobre
  `:is(input, textarea, select, [role=combobox])`: `border-0`, `bg-transparent`,
  `shadow-none`, `outline-none`, `w-full`, `h-auto`, `px-2.5 pt-0.5 pb-2`, y
  neutralización de su focus ring (el ring vive en la caja).

### Label / Description / Error

- `Field.Label` inset: `block px-2.5 pt-1.5 text-xs font-medium text-ink`.
- `Field.Description` / `Field.Error`: sin cambios; renderizan debajo de la caja
  (el `space-y-1.5` del Root provee el gap).

### Por qué en el componente y no en `index.css`

`index.css` debe contener sólo tokens/colores (regla del usuario; el CSS de
componente que hay ahí es deuda). Las clases de la caja + el desnudado del
control van como Tailwind en `Field.tsx`. Se valida que Tailwind **genera** el
selector `:is(...,[role=combobox])` con un build de prod + grep del CSS.

## Decisiones de control por tipo

- `Input` / `Textarea` / `PasswordInput` (dentro de `Field.Control`): el `input`/
  `textarea` se desnuda por el selector. El botón show/hide de `PasswordInput`
  (un `<button>` sin `[role=combobox]`) NO se toca.
- `SelectDropdown` (Radix, hermano directo del label, no en `Field.Control`): su
  trigger es `[role=combobox]` → cubierto por el selector. Sin caja-en-caja.
- Controles con label `sr-only` (CharacterBlock, MyGenerationsToolbar) y
  toggles: **excluidos** (no hay label visible / es inline).
- `PresetSwitcher`: control **compuesto** (`‹ select ›`); **excluido**, queda
  stacked (un label inset caería sobre el botón `‹`).

## Wrinkle transversal — contenido secundario del label

Labels con `justify-between` (hints/contadores) → el label inset es un string
corto; el contenido secundario se reubica:

| Campo | Secundario | Destino |
|---|---|---|
| Acceso reg-password / passwordConfirm | passwordHelp | `Field.Description` (debajo de la caja) |
| PreviewPanel req-story-title | hint | `Field.Description` |
| PlotStep / Evaluadores plot | contador chars | span dentro de la caja, abajo a la derecha (`px-2.5 pb-1.5`) |

## Fases

- **F0 — Core.** `variant="inset"` en `FieldRoot` (partición + caja), `FieldLabel`
  inset, tests + story. Gate: `vitest` + `pnpm build` verdes + grep del CSS.
- **F1 — Acceso** (6 campos). Hints de password → Description.
- **F2 — ConfigStep + FormaStep.** `SelectDropdown` desnudado; `temperature`
  acotado con `max-w` en el `Field.Root` (la caja es full-width por defecto).
- **F3 — PlotStep + PreviewPanel.** Contador/hint reubicados.
- **F4 — Evaluadores.** Contador reubicado.
- **F5 — PresetSwitcher.** Excluido (stacked) — decisión documentada.
- **F6 — MarkBubble.** Las 4 `<label>` crudas (2 placements × refine/note) →
  `Field` inset.
- **F7 — Verificación.** `pnpm build` + `vitest` + prettier; tour headed.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Tailwind no genera `[&_:is(...)]` → doble caja | validado con build de prod + grep (`:is(...,[role=combobox]){border-width:0}`) |
| Caja-en-caja en `SelectDropdown` | el trigger `[role=combobox]` entra en el selector de desnudado |
| Neutralizar de más (botón show/hide de PasswordInput) | el selector NO incluye `button`; sólo `[role=combobox]` |
| `temperature` full-width feo | `max-w` en el `Field.Root` |
| Contadores/hints no entran en el label | reubicados (tabla arriba) |
| Regresión en no migrados | default `variant="stacked"` idéntico |

## Verificación (gate del PR)

- `pnpm build` verde; `vitest` verde (incluye tests inset); prettier aplicado.
- Build de prod genera el selector de desnudado.
- a11y intacta; sin regresión de validación.
- `index.css` sin CSS de componente nuevo.
- Conventional Commits, sin `Co-Authored-By`, author Luciano Capretti.

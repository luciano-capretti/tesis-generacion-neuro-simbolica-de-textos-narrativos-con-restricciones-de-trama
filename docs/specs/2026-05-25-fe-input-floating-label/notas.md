# Notas de IMPLEMENT — label inset

Decisiones y hallazgos durante la implementación.

## Pivote de diseño: floating notched → inset

El primer enfoque fue un label flotante sobre el borde (notched, con cutout por
superficie). El usuario lo cambió a **inset**: una sola caja con el label adentro
arriba y el control sin chrome propio. Esto eliminó el token de cutout / `surface`
y el `data-field-surface`.

## Estilo en el componente, NO en `index.css`

Regla del usuario: `index.css` sólo lleva tokens/colores; el CSS de componente
que vive ahí es deuda y no hay que agregar más. Por eso la caja inset y el
"desnudado" del control van como clases Tailwind en `Field.tsx`
(`insetBoxClass`), no como reglas CSS.

## Desnudado del control agnóstico al tipo

En vez de un prop "naked" por componente, la caja neutraliza el chrome del
control con un selector descendiente Tailwind:
`[&_:is(input,textarea,select,[role=combobox])]:border-0` (+ bg/shadow/ring/
padding). Cubre Input, Textarea, Select nativo y el trigger del `SelectDropdown`
(Radix = `[role=combobox]`). NO incluye `button`, así el show/hide de
`PasswordInput` queda intacto. Validado con build de prod + grep del CSS.

## Partición de children en `FieldRoot` inset

La caja envuelve todo menos `Field.Description`/`Field.Error` (detectados por
identidad de componente), que quedan debajo de la caja. Los contadores de chars
(PlotStep/Evaluadores) son `<div>` → quedan dentro de la caja, abajo a la derecha
(`px-2.5 pb-1.5`), como contador in-field.

## PresetSwitcher: EXCLUIDO (stacked)

Control compuesto (`‹ [select] ›` en fila). Un label inset/caja única no aplica
limpio. Queda stacked como hoy. Afecta a /requerimiento (PlotStep) y /evaluadores.

## temperature (ConfigStep)

La caja inset es full-width por defecto; el `w-24` del input lo pisa el selector
de desnudado (`w-full`). Se acota con `max-w-48` en el `Field.Root`.

## Hints reubicados a Field.Description

- Acceso: passwordHelp / passwordConfirmHelp.
- PreviewPanel: storyTitleHint.

## Exclusiones (sin cambios)

- CharacterBlock (pc-name, pc-role) y MyGenerationsToolbar (search, mode): label
  `sr-only`.
- checkbox / radio / switch / toggles: label inline.

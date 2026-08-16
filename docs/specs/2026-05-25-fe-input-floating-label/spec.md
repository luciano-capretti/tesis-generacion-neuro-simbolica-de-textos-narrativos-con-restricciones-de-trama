# Spec: Label inset (caja única) en inputs del FE

## Objetivo

Que los campos de formulario del frontend usen un **label inset**: una sola caja
con borde redondeado donde el **label vive adentro, arriba** (xs, bold) y el
control va **debajo, sin borde/fondo propio**. El ring de foco vive en la caja
(`focus-within`). Reemplaza el label apilado arriba (label + control como dos
elementos separados).

Motivación: estética más compacta e integrada, y unificar el formato de los
campos en toda la app ("que todo tenga ese formato").

Referencia visual (patrón "inset label"): una caja bordeada con el label en la
primera línea interna y el input/textarea/select debajo, compartiendo el borde.

**Decisiones de diseño tomadas con el usuario:**

1. **Dónde vive:** una **variante de layout del primitive `Field`**
   (`<Field.Root variant="inset">`), reusando el wiring de a11y
   (`htmlFor`/`id`/`aria-describedby`/`aria-invalid`) que `Field` ya resuelve.
   **No** se toca la API de `ui/input.tsx`.
2. **Alcance:** **rollout completo** — migrar todos los campos etiquetados de
   caja del FE.
3. **Comportamiento:** label **estático** en la primera línea interna (no
   animado). Conviven label + placeholder.
4. **CSS:** el estilo de la caja y el "desnudado" del control van **en el
   componente** (clases Tailwind en `Field.tsx`), NO en `index.css` (ese archivo
   queda sólo con definiciones de tokens/colores).

User story: _Como usuario de cualquier formulario, veo el nombre del campo
integrado arriba dentro de la misma caja del control, de forma consistente en
todas las pantallas._

## Supuestos

1. La caja inset reusa el **mismo skin editorial que `Input`** (border-line,
   bg surface-raised, shadow-inset, focus warm) pero aplicado al **contenedor**
   con `focus-within`; el control interno se renderiza sin chrome propio
   (border-0, bg-transparent, shadow-none, sin ring).
2. El "desnudado" del control es **agnóstico al tipo**: se neutraliza vía
   selector descendiente Tailwind sobre `:is(input, textarea, select,
   [role=combobox])` (el trigger del `SelectDropdown` Radix es `[role=combobox]`).
   El botón show/hide de `PasswordInput` (un `<button>` sin ese rol) no se toca.
3. El formato aplica a **controles de caja**: `input`, `textarea`, `select`,
   `SelectDropdown`, `PasswordInput`. **No** aplica a checkbox / radio / switch /
   toggles (label inline) ni a controles compuestos (ver `PresetSwitcher`).
4. `Field.Description` y `Field.Error` renderizan **debajo de la caja** (fuera).
   El `Field.Root` inset particiona children: label + control van en la caja;
   Description/Error quedan como hermanos debajo.
5. La migración preserva el comportamiento funcional (RHF, validación Zod,
   `register`, estados de error) — es refactor visual + de layout, no rediseño.
6. Los campos con `<label>` crudo se migran a `Field` inset; los con label
   `sr-only` (sin label visible) quedan como están.

## Stack

- React 18 + Vite + TypeScript.
- Tailwind v4 (`@theme` tokens en `frontend/src/index.css`).
- Radix `@radix-ui/react-label` (vía `ui/label.tsx`).
- `cn` de `@/lib/cn` (primitives).
- Primitive `Field` compound + skin `inputSkin` en `Field/controls.tsx`.
- i18n con `react-i18next`. Tests: Vitest + Testing Library. Stories.

## Comandos

```bash
cd frontend && pnpm build            # tipos + build autoritativo
cd frontend && npx vitest run         # unit
cd frontend && npx prettier --write <archivos>
```

## Estructura del proyecto

```
frontend/src/components/primitives/Field/
  Field.tsx          # Root (variante + partición) / Label / Control / Desc / Error
  controls.tsx       # inputSkin + Input/Textarea/Select editoriales
  Field.stories.tsx  # + story Inset
  Field.test.tsx     # + tests de la variante inset
frontend/src/pages/...        # consumidores migrados
frontend/src/components/...   # MarkBubble, etc.
```

## Estilo de código

API objetivo:

```tsx
<Field.Root variant="inset">
  <Field.Label>Correo</Field.Label>
  <Field.Control>
    <Input type="email" placeholder="tu@correo.com" />
  </Field.Control>
  <Field.Error>{errors.email?.message}</Field.Error>
</Field.Root>
```

- La caja (`Field.Root` inset) tiene el borde/fondo/sombra + `focus-within`. El
  label es `block px-2.5 pt-1.5 text-xs font-medium`. El control va naked.
- El default sin `variant` (label apilado) se mantiene **idéntico**.
- Clases de escala Tailwind. `type="button"` preservado. Nunca `<button>` nativo.
- Todo texto user-facing con `t()` (es+en). Comentarios sólo si el WHY no es obvio.
- **Nada de CSS de componente en `index.css`** (sólo tokens).

## Estrategia de testing

- **Unit (Vitest + TL):** la variante inset preserva `htmlFor`/`id` +
  `aria-describedby`/`aria-invalid`; label+control comparten la caja y
  Description/Error quedan fuera; el default stacked sin caja.
- **Stories:** story `Inset` en `Field.stories.tsx`.
- **Build de prod** como gate de que Tailwind genera el selector de "desnudado".
- **Regresión visual manual:** recorrido headed por los forms migrados.

## Límites

- **Siempre:** preservar a11y (label↔control, aria-*); i18n es+en; `pnpm build`
  + `vitest` antes de commit; Conventional Commits sin `Co-Authored-By`.
- **Preguntar primero:** controles donde el inset no aplica (compuestos); si
  hace falta un token nuevo.
- **Nunca:** instalar el componente del registry shadcn; tocar la API de
  `ui/input.tsx`; agregar CSS de componente a `index.css`; borrar tests/
  validaciones; meter paleta cruda.

## Criterios de éxito

1. `Field.Root` acepta `variant="inset"` y renderiza la caja única con label
   adentro arriba + control naked (sin doble caja en ningún tipo de control).
2. El default (sin `variant`) queda **visualmente idéntico** al actual.
3. Todos los campos de caja con label visible usan inset: Acceso, Requerimiento
   (Config/Forma/Plot/Preview), Evaluadores, MarkBubble — o se documenta la
   exclusión.
4. a11y intacta; foco/validación sin regresión.
5. `pnpm build` verde, `vitest` verde (incluye tests nuevos), prettier aplicado.
6. El estilo vive en el componente; `index.css` sin CSS de componente nuevo.

## Preguntas abiertas

Ninguna pendiente (resueltas en plan/notas).

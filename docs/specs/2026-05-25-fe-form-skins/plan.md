# PLAN — `refactor/fe-form-skins` (PR #4)

> Implementa el SPECIFY aprobado. Una sola PR; tasks faseadas por superficie.
> Dependency-first: la fundación (consolidación + skin) habilita el resto.

## Arquitectura objetivo

### Dónde vive cada cosa después

```
components/primitives/Field/
  Field.tsx        ← compound (Root/Label/Description/Control/Error) — EDITORIALIZADO
  controls.tsx     ← NUEVO: skin + controles skinneados, movidos del legacy
                       · inputSkinBase / inputSkin / textareaSkin
                       · Input, Textarea, Select (nativo), PasswordInput
  index.ts         ← exporta compound + controles + tipos
components/Field.tsx        ← BORRADO
components/index.ts         ← deja de re-exportar desde "./Field"; re-exporta
                              los controles desde "./primitives" si hace falta
                              compat (Acceso ya migrará al import directo)
```

**Patrón de uso canónico** (lo que queda en los consumers):

```tsx
<Field.Root id="f-genre">
  <Field.Label>{t("req.fields.genre")}</Field.Label>
  <Field.Control>
    <Input {...form.register("genre")} placeholder={…} />
  </Field.Control>
  <Field.Description>{hint}</Field.Description>   {/* hints van ABAJO */}
  <Field.Error>{errText}</Field.Error>            {/* sólo si el form muestra error */}
</Field.Root>
```

- `Field.Control` clona el child e inyecta `id`/`aria-describedby`/`aria-invalid`.
  RHF `register` aporta `name`/`onChange`/`onBlur`/`ref` → no colisiona (Field no
  inyecta `ref` ni `name`). Se pasa `id` explícito a `Field.Root` para conservar
  ids estables (`f-genre`, etc.) donde otros nodos los referencian.
- **Selects** (`SelectDropdown`): NO van dentro de `Field.Control` (no forwardea
  `aria-describedby/invalid`). Se asocian por `Field.Label` + `id`/`ariaLabel`
  del propio SelectDropdown. (Alternativa: extender SelectDropdown para forwardear
  aria — se evalúa si suma; por defecto, asociación por id.)

### Editorialización del compound (Tier D2)

| Slot | Antes (shadcn) | Después (editorial) | Motivo |
|---|---|---|---|
| `Field.Label` | `text-sm font-medium text-ink` | `text-[13px] font-medium text-ink` | Paridad con `.rfield__label` (13px) y label legacy |
| `Field.Description` | `text-xs text-muted-foreground` | `text-xs text-ink-mute` | Token editorial |
| `Field.Error` | `text-xs text-destructive` | `text-[12px] font-medium text-accent-ink` | Igual al error del `Field` legacy (Acceso queda idéntico; `accent-ink` anda en light+dark) |

## Fases

### Fase 0 — Fundación: consolidación `Field` + skin (Tier D)

1. Crear `primitives/Field/controls.tsx`: mover `inputSkinBase`/`inputSkin`/
   `textareaSkin` + `Input`/`Textarea`/`Select`/`PasswordInput` desde el legacy
   (1:1, sin cambios visuales). Mantener `PasswordInput` con su toggle tal cual
   (su `<button>` interno queda para CO-25; no se introduce nada nuevo).
2. Exportar desde `primitives/Field/index.ts` (+ `primitives/index.ts` ya hace
   `export *`).
3. Editorializar el compound (`Field.tsx`) según la tabla de arriba.
4. Migrar **Acceso.tsx** al compound + controles de primitives. **Visual
   idéntico** (Acceso ya usaba el skin + el error `accent-ink`): los `<Field
   label help error>` legacy se reescriben como `Field.Root/Label/Control/Error`
   sin cambiar clases efectivas. `PasswordInput` ahora importa de primitives.
5. Borrar `components/Field.tsx`; actualizar `components/index.ts`.
6. Verificar que no quede ningún import del legacy (grep `from "./Field"` /
   `from "../components"` con esos nombres). `tsc` + build verdes.

> Riesgo Acceso: es el único consumer del wrapper legacy → smoke obligatorio de
> login + registro (los 3 `PasswordInput`, errores de validación RHF).

### Fase 1 — Requerimiento r-forms → `Field`

- `FormaStep`: genre (`.rinput`→`Field`+`Input`); arc (`SelectDropdown`, ver Fase 3).
- `ConfigStep`: temperature (`.rinput w-24`→`Field`+`Input type=number` con
  ancho); hints largos (`.rfield__hint`)→`Field.Description`; los SelectDropdown
  (mode/model/judge/genMethod/strategy) quedan envueltos en `Field.Root`+`Label`.
- `PlotStep`: plot (`.rtextarea`→`Field`+`Textarea`).
- `PreviewPanel`: storyTitle (`.rinput`→`Field`+`Input`) + hint→`Description`.
- `AoisStep`: verificar si su `.rfield`/`.rfield__label` (label-only) se puede
  pasar a `Field.Label` o conviene dejarlo; decide si `.rfield__label` queda vivo.

### Fase 2 — Evaluadores r-form → `Field`

- `Evaluadores/index.tsx`: plot (`.rtextarea`), genre (`.rinput`), arc
  (SelectDropdown) y demás campos del bloque `.rsection`/`.rfield`. La chrome
  `.rsection*` se conserva (no es campo).

### Fase 3 — Reskin selects (Tier C)

- `SelectDropdown`: trigger de `.rselect` (underline) → **box-skin** (`inputSkin`
  + chevron visible propio o el de shadcn). Mantener API + sentinel + items.
- `PresetSwitcher`: scaffold `.rfield*`→`Field`; `<select>` nativo→`Select`
  skinneado. **Flechas ‹ › sin tocar** (CO-25/#6).

### Fase 4 — Tailwind ad-hoc → `Textarea` skinneada

- `MarkBubble` ×4 (101/167/242/305): `<Textarea>` skinneada; envolver en `Field`
  donde haya label asociado (los `id="mark-bubble-*"`).
- `MisGen Detail` gen-notes (1545): `<Textarea>` skinneada (+ `Field` si aplica).

### Fase 5 — Limpieza CSS

- Borrar de `index.css` SÓLO las clases sin consumidores tras Fases 1–4:
  candidatas `.rinput`/`.rselect`/`.rtextarea` (+ `:hover`/`:focus`/`::placeholder`)
  y `.rfield`/`.rfield__label`/`.rfield__hint`/`.rfield--inline` **si** ya no las
  usa nadie (re-grep tras migrar; ojo AoisStep). NO tocar `.rsection*`.

### Fase 6 — Cierre

- `docs/process/carry-over.md`: marcar **CO-14 como cerrado** por esta PR (la
  consolidación se hizo acá), con nota de qué se movió/borró.
- Tier B: dejar comentario breve en el spec/notas de por qué quedan bespoke (ya
  está documentado en spec.md; no hace falta tocar código).
- Verificación final completa (abajo).

## Archivos tocados (estimado)

**Primitives/consolidación:** `primitives/Field/Field.tsx`, `primitives/Field/
controls.tsx` (nuevo), `primitives/Field/index.ts`, `components/Field.tsx`
(borrado), `components/index.ts`.
**Auth:** `pages/Acceso.tsx`.
**Requerimiento:** `parts/FormaStep.tsx`, `parts/ConfigStep.tsx`, `parts/PlotStep.tsx`,
`parts/PreviewPanel.tsx`, `parts/AoisStep.tsx` (quizá).
**Evaluadores:** `pages/Evaluadores/index.tsx`.
**Selects:** `components/SelectDropdown.tsx`, `components/PresetSwitcher.tsx`.
**Ad-hoc:** `components/story/MarkBubble.tsx`, `pages/MisGeneraciones/Detail.tsx`.
**CSS:** `index.css`.
**Docs:** `docs/process/carry-over.md`, `docs/specs/2026-05-25-fe-form-skins/*`.

## Verificación

```bash
cd frontend && npx tsc --noEmit && npx vitest run && pnpm build
npx prettier --check <tocados>
```

- Smoke por superficie: Acceso (login/registro + errores), Requerimiento (todos
  los steps + presets), Evaluadores, MarkBubble (refine + note), gen-notes.
- Grep de regresión: 0 imports del `Field` legacy; 0 usos de `.rinput`/`.rtextarea`
  /`.rselect` tras la limpieza; clases CSS borradas no referenciadas.
- a11y: labels asociados, `aria-describedby`/`aria-invalid` presentes en los
  campos migrados.

## Decisiones abiertas para TASKS / IMPLEMENT

- ¿SelectDropdown forwardea aria (extender API) o asociación sólo por id? →
  default id; reevaluar si el smoke a11y lo pide.
- AoisStep: migrar su label o conservar `.rfield__label`. → decide al implementar
  según si tiene control real.
- ¿Split en sub-commits por fase? Sí: cada fase = 1 commit pusheado al draft PR
  (la fundación primero).

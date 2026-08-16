# SPECIFY — `refactor/fe-form-skins` (PR #4 del audit FE)

> Rama hija de la umbrella `docs/fe-component-audit`. Cierra el hallazgo **B1**
> del audit (`docs/audits/2026-05-25-fe-component-audit.md`): inputs/textareas
> "crudos" que no usan la capa editorial de form del DS.

## Contexto

El audit asumió que los `<textarea>`/`<input>` del FE eran **crudos** (shadcn sin
editorializar) y que migrarlos al skin sería visual-neutro. Al inventariar el
código real, la premisa no se sostiene: **casi ninguno está crudo**. Están
estilados por **dos subsistemas de diseño propios**:

- **CSS bespoke** (clases en `index.css`): `.rinput`/`.rselect` (inputs
  _underline_, sin borde, sólo `border-bottom`), `.rtextarea` (serif 16px,
  fondo `--card`), `.pc-name`/`.pc-role` (inputs inline del CharacterBlock:
  título display 24px + mono uppercase), `.note-card__note` (sticky-note serif
  con `line-clamp` + hover-expand atado a `.note-stack`).
- **Tailwind ad-hoc**: MarkBubble ×4 + gen-notes (MisGen Detail) — lo más
  cercano al skin, pero igual difiere (fondo, sombra, foco, padding, tamaño).

El skin editorial (`inputSkin`/`textareaSkin` en `components/Field.tsx`) es lo
opuesto a esos diseños (fondo `surface-raised`, `shadow-inset`, radio, foco
warm/accent). **Migrar al skin es un cambio visual deliberado, no un refactor
visual-neutro.**

### Decisión del usuario (autoriza el cambio visual + scope ampliado)

> "Convergencia total" + "Debe quedar **todo migrado y lindo usando los
> componentes**" + "**no importa que sea grande el PR, tenemos que ajustar todo
> lo que deba ser ajustado y sea relativo a esto**" + "**todo en una**".

Esta PR **sobre-escribe explícitamente** la regla por defecto "refactor = visual
idéntico" para estas superficies de formulario. Es una **decisión de diseño
consciente del usuario** registrada acá: se unifica el look de los forms sobre
la capa de componentes del DS. La palabra operativa es **"lindo"**: no es boxear
mecánicamente todo, es que el resultado se vea bien usando los componentes.

**Decisiones tomadas en la review del SPECIFY (lockeadas):**

1. **Tier B → bespoke.** CharacterBlock / note-cards / editores de historia
   quedan como están (boxearlos sería feo / rompería interacción). Confirmado.
2. **Consolidar los dos `Field` AHORA (S1/CO-14 entra en scope).** Se borra el
   `Field` legacy (`components/Field.tsx`), se migra Acceso al compound, y el
   skin + controles skinneados se reubican en el mundo `primitives`. "Ya que
   estamos tocando."
3. **Reskin de SelectDropdown + PresetSwitcher (Tier C entra en scope).**
4. **Todo en una sola PR #4**, sin importar el tamaño.

## Objetivo

Que **todos los campos de formulario** del FE se rendericen con la capa de
componentes del DS (scaffolding `primitives/Field` para a11y + skin
`Textarea`/`Input`/`Select` para el look), eliminando el markup inline y la CSS
bespoke que hoy los estiliza a mano. Resultado: un único lenguaje visual de
formulario, accesible y consistente.

## Hallazgos inventariados (superficie por superficie)

### Tier A — migrar a `Field` + control skinneado (el box-skin queda lindo)

| # | Superficie | Hoy | Acción |
|---|---|---|---|
| A1 | **Requerimiento / FormaStep** | `.rfield`+`.rinput` (genre) | `Field.Root`+`Label`+`Control(<Input>)`. `arc` ya es `SelectDropdown` (ver Tier C) |
| A2 | **Requerimiento / ConfigStep** | `.rfield`+`.rinput w-24` (temperature) + hints `.rfield__hint` largos abajo | `Field` con `Field.Description` para el hint largo |
| A3 | **Requerimiento / PlotStep** | `.rfield`+`.rtextarea` (plot) | `Field`+`Control(<Textarea>)` |
| A4 | **Requerimiento / PreviewPanel** | `.rfield`+`.rinput` (storyTitle) + hint | `Field`+`Control(<Input>)`+`Description` |
| A5 | **Evaluadores / index** | `.rsection`/`.rfield`+`.rtextarea` (plot) + `.rinput` (genre) + arc | igual que Requerimiento |
| A6 | **MarkBubble ×4** | Tailwind ad-hoc (`bg-surface p-2 text-[13px]`) | `<Textarea>` skinneada (+ `Field` si corresponde label) |
| A7 | **MisGen Detail / gen-notes** (1545) | Tailwind ad-hoc | `<Textarea>` skinneada |

> Nota CSS: tras migrar, `.rinput`/`.rtextarea`/`.rfield`/`.rfield__label`/
> `.rfield__hint`/`.rfield--inline` quedan potencialmente muertas. Se eliminan de
> `index.css` **sólo tras auditar consumidores restantes** (PresetSwitcher,
> AoisStep, wrappers de SelectDropdown usan `.rfield`/`.rfield__label` para el
> label-only). No romper esos.

### Tier B — superficies bespoke donde "boxear" sería **feo** o rompería interacción

Recomendación: **NO** convertirlas al box-skin; documentarlas como diseños
intencionales. (A confirmar en la review de este spec.)

| # | Superficie | Por qué NO boxear |
|---|---|---|
| B1 | **CharacterBlock** `pc-name`/`pc-role` (91/98) | Inputs inline dentro de una "player card" (título display 24px + rol mono uppercase, sin borde, integrados al chrome de la card). Un input boxeado dentro de la card se ve pesado y rompe el diseño de ficha. |
| B2 | **note-card__note** (Evaluacion 754, MisGen Detail 1599) | Sticky-note con `line-clamp:2` + hover/focus-expand atado a `.note-stack`, con overrides dark. Boxearla rompe la **interacción** (disclosure progresivo) y la estética post-it. No es un campo de form plano. |
| B3 | **Editores serif de historia** (Evaluacion 611, MisGen Detail 1404) | No son campos de form: son el **editor de lectura** del cuento (serif 17px, full-height, selection-bubble). El skin de input (14px, `min-h-96px`, surface-raised) lo haría ilegible. |

### Tier C — selects del r-form (EN SCOPE: reskin)

| # | Superficie | Hoy | Acción |
|---|---|---|---|
| C1 | **SelectDropdown** | Radix; trigger reseteado a `.rselect` (underline, chevron oculto) | Reskin del trigger al **box-skin** (`inputSkin` + chevron), coherente con los inputs migrados. Mantiene la API (`value`/`options`/`onChange`/`hint`). Usado en FormaStep (arc) + ConfigStep (mode/model/judge/genMethod/strategy). |
| C2 | **PresetSwitcher** | `.rfield`/`.rfield__label`/`.rfield__hint` + `<select>` nativo ad-hoc + flechas ‹ › | Migrar el scaffold a `Field` + select skinneado nativo. **Las flechas ‹ › son `<button>` nativos → quedan para CO-25/#6** (separación de responsabilidades). |

### Tier D — consolidación de `Field` (EN SCOPE: S1 / CO-14)

| # | Acción |
|---|---|
| D1 | Reubicar el skin (`inputSkinBase`/`inputSkin`/`textareaSkin`) y los controles skinneados (`Input`/`Textarea`/`Select`/`PasswordInput`) al mundo `primitives` (junto al compound). |
| D2 | **Editorializar el compound** `primitives/Field` (tokens `text-muted-foreground`→`text-ink-mute`, `text-destructive`→`text-[var(--color-danger)]`/`accent-ink`). |
| D3 | **Borrar `components/Field.tsx`** y actualizar `components/index.ts`. |
| D4 | **Migrar Acceso.tsx** (único consumer real del wrapper legacy: `Field` + `Input` + `PasswordInput` ×3) al compound + controles reubicados. Visual idéntico en Acceso (no es un r-form; ya usaba el skin). |
| D5 | Cerrar CO-14 (de "diferido" a "hecho") en `docs/process/carry-over.md`. |

## Fuera de alcance

- Tier B (CharacterBlock `pc-*`, note-cards, editores de historia) — bespoke,
  confirmado por el usuario.
- Las flechas ‹ › de PresetSwitcher y demás `<button>` nativos → **CO-25 / #6**.
- Reskin de superficies que no sean campos de formulario.

## Criterios de aceptación

1. Los campos Tier A se renderizan vía `primitives/Field` + control skinneado; no
   queda `.rinput`/`.rtextarea` ni Tailwind ad-hoc en esas superficies.
2. CSS muerta (`.rinput`/`.rtextarea`/`.rfield*` sin consumidores) eliminada de
   `index.css`; los consumidores restantes (PresetSwitcher/AoisStep/SelectDropdown
   labels) siguen intactos visualmente.
3. a11y: cada campo migrado tiene `label` asociado (`htmlFor`/`id`),
   `aria-describedby` al hint y `aria-invalid`+`role="alert"` al error donde aplica
   (lo da el compound automáticamente).
4. El compound `primitives/Field` queda editorializado (sin tokens shadcn crudos).
5. RHF: el registro/Controller de cada form sigue funcionando idéntico (mismos
   `name`, validaciones, valores).
6. Tier B documentado (no migrado) con su rationale.
7. **Tier C:** SelectDropdown y PresetSwitcher reskineados al box-skin, coherentes
   con los inputs migrados; APIs intactas; las flechas de PresetSwitcher sin tocar.
8. **Tier D (consolidación):** `components/Field.tsx` borrado, skin+controles
   reubicados en `primitives`, `components/index.ts` actualizado, Acceso migrado
   al compound con **visual idéntico**, CO-14 cerrado en carry-over.
9. `tsc` limpio, `vitest` verde, `pnpm build` OK, `prettier` limpio sobre tocados.
   Tests del compound `Field` siguen verdes (y se extienden si hace falta).
10. Smoke visual: Requerimiento (todos los steps), Evaluadores, MarkBubble (refine
    + note), gen-notes, **Acceso (login/registro)** — coherentes y "lindos".

## Riesgos

- **Blast radius grande**: toca `index.css` compartido + 6-8 archivos de pages.
  Mitigación: tasks faseadas por superficie; verificar consumidores CSS antes de
  borrar.
- **RHF wiring**: los inputs usan `register`/`Controller`; el `Field.Control`
  clona el child e inyecta `id`/`aria-*` — verificar que no pisa props de RHF.
- **Hints abajo vs help a la derecha**: cambio de layout de los hints (van a
  `Field.Description`, debajo) — es parte del cambio visual autorizado.
- Posible necesidad de **split en sub-PRs** si crece demasiado (Requerimiento /
  Evaluadores / MarkBubble+notes). A evaluar en PLAN.

## Verificación

```bash
cd frontend && npx tsc --noEmit && npx vitest run && pnpm build
npx prettier --check <archivos tocados>
```
+ smoke manual de las superficies Tier A.

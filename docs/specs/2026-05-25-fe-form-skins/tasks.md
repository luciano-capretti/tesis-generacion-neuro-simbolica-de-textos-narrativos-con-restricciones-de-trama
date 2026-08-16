# TASKS — `refactor/fe-form-skins` (PR #4)

> Cada fase = 1 commit pusheado al draft PR. Dependency-first (F0 habilita el
> resto). Tras cada fase: `tsc` + `vitest` + `prettier` sobre tocados; build al
> cierre de bloques grandes.

## Gate transversal (aplica a TODO commit)

- [ ] Sigue `vercel-react-best-practices` (composición, sin estado/efecto
      innecesario, keys estables, memo donde aporta).
- [ ] **a11y**: label asociado (`htmlFor`/`id`), `aria-describedby` al hint,
      `aria-invalid` + `role="alert"` al error (lo da el compound).
- [ ] Tokens del DS (nada de hex/paleta cruda); `cn` correcto (`@/lib/cn` en
      primitives).
- [ ] **Sin `<button>` nativo nuevo** (los pre-existentes fuera de scope = CO-25).
- [ ] Comentarios sólo donde el *porqué* no es obvio.
- [ ] `prettier` limpio sobre los archivos tocados.

---

## Fase 0 — Fundación: consolidación `Field` + skin (Tier D)

- [ ] **T0.1** Crear `primitives/Field/controls.tsx`: mover `inputSkinBase`/
      `inputSkin`/`textareaSkin` + `Input`/`Textarea`/`Select`/`PasswordInput`
      desde `components/Field.tsx` (1:1, sin cambios de clases). `cn` de
      `@/lib/cn`. `ref` como prop (React 19, sin forwardRef). Disable eslint
      `react-refresh/only-export-components` en los exports de constantes.
- [ ] **T0.2** Exportar controles + tipos (`PasswordInputLabels`, etc.) desde
      `primitives/Field/index.ts`. Confirmar que `primitives/index.ts` los
      re-exporta (`export * from "./Field"`).
- [ ] **T0.3** Editorializar el compound `primitives/Field/Field.tsx`:
      - `Field.Label` → `text-[13px] font-medium text-ink`
      - `Field.Description` → `text-xs text-ink-mute`
      - `Field.Error` → `text-[12px] font-medium text-accent-ink`
- [ ] **T0.4** Actualizar/extender tests del compound (`Field.test.tsx`) si los
      cambios de token o un control nuevo lo ameritan; mantener verdes.
- [ ] **T0.5** Migrar `pages/Acceso.tsx`: `<Field label help error>` →
      `Field.Root/Label/Control/Description?/Error`; `Input`/`PasswordInput`
      importan de `@/components/primitives`. **Visual idéntico** (mismas clases
      efectivas, mismo error `accent-ink`). Conservar RHF (`Controller`/error).
- [ ] **T0.6** Borrar `components/Field.tsx`; actualizar `components/index.ts`
      (quitar el re-export desde `./Field`; re-exportar controles desde
      `./primitives` sólo si algún consumer aún los importa del barrel).
- [ ] **T0.7** Grep de regresión: 0 imports de `components/Field`. `tsc` + build.
- [ ] **T0.8** ✅ Smoke Acceso: login + registro, 3 `PasswordInput`, toggle
      show/hide, errores de validación RHF. Commit F0.

## Fase 1 — Requerimiento r-forms → `Field`

- [ ] **T1.1** `FormaStep`: genre (`.rinput`→`Field`+`Input`).
- [ ] **T1.2** `ConfigStep`: temperature (`.rinput w-24`→`Field`+`Input`
      `type=number`, conservar ancho acotado); hints largos→`Field.Description`;
      SelectDropdowns (mode/model/judge/genMethod/strategy) envueltos en
      `Field.Root`+`Field.Label` (asociación por `id`).
- [ ] **T1.3** `PlotStep`: plot (`.rtextarea`→`Field`+`Textarea`).
- [ ] **T1.4** `PreviewPanel`: storyTitle (`.rinput`→`Field`+`Input`) +
      hint→`Description`.
- [ ] **T1.5** `AoisStep`: decidir label (`.rfield__label`→`Field.Label` si tiene
      control real; si es label-only de grupo, conservar). Documentar la decisión.
- [ ] **T1.6** `tsc` + smoke Requerimiento (todos los steps por modo). Commit F1.

## Fase 2 — Evaluadores r-form → `Field`

- [ ] **T2.1** `Evaluadores/index.tsx`: plot (`.rtextarea`), genre (`.rinput`),
      arc (SelectDropdown en `Field`), y demás campos del bloque. Conservar la
      chrome `.rsection*`.
- [ ] **T2.2** `tsc` + smoke Evaluadores. Commit F2.

## Fase 3 — Reskin selects (Tier C)

- [ ] **T3.1** `SelectDropdown`: trigger `.rselect` (underline) → **box-skin**
      (`inputSkin` + chevron). Mantener API (`value`/`options`/`onChange`/`hint`/
      `panelWidth`), sentinel `__default__`, items con hint. Quitar la clase
      `rselect` del trigger.
- [ ] **T3.2** `PresetSwitcher`: scaffold `.rfield*`→`Field`; `<select>` nativo→
      `Select` skinneado. **Flechas ‹ › sin tocar** (CO-25).
- [ ] **T3.3** `tsc` + smoke (selects de Requerimiento/Evaluadores + preset
      switcher prev/next). Commit F3.

## Fase 4 — Tailwind ad-hoc → `Textarea` skinneada

- [ ] **T4.1** `MarkBubble` ×4 (101/167/242/305): `<Textarea>` skinneada;
      envolver en `Field` donde el `id="mark-bubble-*"` tiene label/uso a11y.
      Preservar `disabled`/`spellCheck`/`rows`/`resize`.
- [ ] **T4.2** `MisGeneraciones/Detail.tsx` gen-notes (1545): `<Textarea>`
      skinneada (+ `Field` si aplica label).
- [ ] **T4.3** `tsc` + smoke (MarkBubble refine+note en /mis-generaciones,
      gen-notes). Commit F4.

## Fase 5 — Limpieza CSS

- [ ] **T5.1** Re-grep consumidores de `.rinput`/`.rselect`/`.rtextarea`/
      `.rfield`/`.rfield__label`/`.rfield__hint`/`.rfield--inline`.
- [ ] **T5.2** Borrar de `index.css` SÓLO las clases sin consumidores (incluye
      `:hover`/`:focus`/`::placeholder`/overrides dark). **No tocar `.rsection*`**
      ni clases aún referenciadas (AoisStep si quedó).
- [ ] **T5.3** `tsc` + build. Commit F5.

## Fase 6 — Cierre

- [ ] **T6.1** `docs/process/carry-over.md`: marcar **CO-14 cerrado** por esta PR
      (resumen de qué se movió a primitives y qué se borró).
- [ ] **T6.2** Verificación final: `tsc --noEmit` + `vitest run` + `pnpm build` +
      `prettier --check` sobre tocados.
- [ ] **T6.3** `gh pr ready`. Reportar al usuario: superficies migradas, Tier B
      conservado, CO-14 cerrado, carry-over nuevo (si surgió).

---

## Estrategia de commits (recordatorio SDD)

- **Commit 1 (ahora):** `docs/specs/2026-05-25-fe-form-skins/{spec,plan,tasks}.md`
  juntos → `git push -u` + `gh pr create --draft --base docs/fe-component-audit`.
- **Commits 2–7:** una por fase (F0…F6), pusheadas al draft PR.
- `gh pr ready` al terminar (T6.3).

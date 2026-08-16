# Tasks: Label inset (caja única) en inputs del FE

Deriva del [plan](./plan.md). Verificación transversal:
```bash
cd frontend && pnpm build
cd frontend && npx vitest run
cd frontend && npx prettier --write <archivos tocados>
```

## F0 — Core: variante inset en `Field`

- [x] **T0.1 — `variant="inset"` en `FieldRoot`** (partición de children: label+
  control en la caja; Description/Error debajo; caja con skin editorial +
  `focus-within` + desnudado del control por selector descendiente). Files:
  `Field/Field.tsx`.
- [x] **T0.2 — `FieldLabel` inset** (`block px-2.5 pt-1.5 text-xs`). Files:
  `Field/Field.tsx`.
- [x] **T0.3 — Tests + story.** Tests: a11y preservada, label+control en caja /
  Error fuera, default stacked sin caja. Story `Inset`. Files:
  `Field/Field.test.tsx`, `Field/Field.stories.tsx`.
- [x] **T0.4 — Validar generación Tailwind** del selector de desnudado (build de
  prod + grep `:is(...,[role=combobox]){border-width:0}`).

## F1 — Acceso (6 campos)

- [x] **T1.1** — login + registro a `variant="inset"`; hints de password →
  `Field.Description`. Files: `pages/Acceso.tsx`.

## F2 — ConfigStep + FormaStep

- [x] **T2.1** — ConfigStep (mode/model/judge/genmethod/temperature/strategy) a
  inset; `temperature` con `max-w-48` en el `Field.Root`. Files:
  `pages/Requerimiento/parts/ConfigStep.tsx`.
- [x] **T2.2** — FormaStep (genre + arc) a inset. Files:
  `pages/Requerimiento/parts/FormaStep.tsx`.

## F3 — PlotStep + PreviewPanel

- [x] **T3.1** — PlotStep a inset; contador a span debajo dentro de la caja
  (`px-2.5 pb-1.5`). Files: `pages/Requerimiento/parts/PlotStep.tsx`.
- [x] **T3.2** — PreviewPanel a inset; hint → `Field.Description`. Files:
  `pages/Requerimiento/parts/PreviewPanel.tsx`.

## F4 — Evaluadores

- [x] **T4.1** — ev-genre / ev-arc / ev-plot a inset; contador reubicado. Files:
  `pages/Evaluadores/index.tsx`.

## F5 — PresetSwitcher

- [x] **T5.1** — EXCLUIDO (control compuesto `‹ select ›`); queda stacked.
  Documentado en `notas.md`.

## F6 — MarkBubble

- [x] **T6.1** — las 4 `<label>` crudas (2 placements × refine/note) a `Field`
  inset. Files: `components/story/MarkBubble.tsx`.

## F7 — Verificación + cierre

- [x] **T7.1** — `pnpm build` + `npx vitest run` verdes; `prettier` aplicado.
- [ ] **T7.2** — Recorrido visual headed (validación del usuario en :8000).
- [ ] **T7.3** — Commit único SDD + código, push, PR contra `main`.

## Exclusiones (no se tocan)

- `CharacterBlock` (pc-name, pc-role), `MyGenerationsToolbar` (search, mode):
  label `sr-only`.
- checkbox / radio / switch / toggles: label inline.
- `PresetSwitcher`: control compuesto.

# PLAN — `refactor/fe-button-migration` (PR #6)

> Implementa el SPECIFY. Una sola PR; commits por zona. Decisiones de review del
> SPECIFY: borderline (refine-menu + selection-bubble) → **dejar**; A1 → **agregar
> variante `shape="round"` al Button** (formal, "lindo").

## F1 — `Button`: variante `shape="round"`

En `components/ui/button.tsx` (cva), agregar al objeto `variants`:
```ts
shape: { default: "", round: "rounded-full" },
```
+ `defaultVariants: { ..., shape: "default" }`. `VariantProps` la toma sola → no
hace falta tocar `ButtonProps`. `shape` se define **después** de `size` para que
`rounded-full` gane sobre el `rounded-md` de la base (twMerge). No se usa junto a
variantes con radio propio (letterpress/editorial-ghost).
- Story/test: agregar un caso `shape="round"` si el Button tiene stories (verificar).

## F2 — Componentes compartidos

- `GenerationProgress.tsx:131` (retry) → `<Button variant="link">` + `className`
  para el `decoration-dotted underline-offset-2` + color (`onFooter`/accent). Link
  subraya en hover; el retry estaba siempre subrayado → preservar por className.
- `AppTop.tsx:130` (menú mobile) → `<Button variant="ghost" size="icon">` con
  `aria-expanded`/`aria-controls`/`aria-label`/`onClick`. Revisar `.app-top__menu-btn`
  (si sólo aporta geometría/`lg:hidden`, conservar `lg:hidden` por className y
  evaluar borrar la clase CSS).
- `PresetSwitcher.tsx:59,82` (‹ ›) → `<Button variant="outline" size="icon">`
  (box bordeado, coherente con el reskin del select de #4) + `disabled`/`aria-*`.
  Conservar el `h-9` y el layout en fila.
- `BookToolbar.tsx:40,43` (‹ › page nav) → `<Button variant="ghost" size="icon">`
  (revisar la const `BTN`).

## F3 — MisGeneraciones

- `index.tsx:366` (limpiar búsqueda) → `<Button variant="ghost">` (o link).
- `index.tsx:404,419` (paginación) → `<Button variant="outline">` + `disabled`.
- `MyGenerationsToolbar.tsx:94` (filtro favoritos, pill `aria-pressed`) → `<Button>`
  + `className` pill + `aria-pressed` (preservar estado/estilo activo).
- `MyGenerationListItem.tsx:62` (favorito ♥ `h-6 w-6 rounded-full`) →
  `<Button variant="ghost" size="icon" shape="round" className="h-6 w-6">` +
  `aria-pressed`. Preservar el `onClick` con `preventDefault/stopPropagation`.
- `Detail.tsx:1129` (favorito) → idem ♥.
- `Detail.tsx:1273` (localizar, `underline`) → `<Button variant="link">`.
- `Detail.tsx:1564` (pin marks `h-7 w-7 rounded-full aria-pressed`) →
  `<Button variant="ghost" size="icon" shape="round" className="h-7 w-7">` +
  `aria-pressed` (preservar estilo `aria-pressed:*`).

## F4 — Requerimiento + Evaluadores

- `CharactersStep.tsx:55` + `Evaluadores/index.tsx:526` (`.pc-add`) →
  `<Button variant="outline">` + texto i18n. (2 usos del mismo patrón.)
- `Requerimiento/index.tsx:648` ("siguiente experimento", dev) → `<Button variant="link">`.

## F5 — Evaluacion

- `Evaluacion.tsx:722` (pin notas `h-7 w-7 rounded-full aria-pressed`) →
  `<Button variant="ghost" size="icon" shape="round" className="h-7 w-7">` +
  `aria-pressed` (mismo patrón que Detail:1564).

## F6 — Limpieza CSS + cierre

- Borrar de `index.css` las clases que queden sin consumidores tras migrar
  (candidatas: `.app-top__menu-btn`, `.pc-add`; `BTN` de BookToolbar es const TS,
  no CSS). **Re-grep antes de borrar.** No tocar las clases de Cat B (`.pc-star`,
  `.pc-del`, `.aoi-card`, `.note-card__*`, etc.).
- Cerrar **CO-25** en `docs/process/carry-over.md` (queda saldado el grueso; los
  Cat B documentados como "no son botones del DS, se quedan").
- Verificación final.

## DEJAR (no tocar) — Cat B + borderline

CharacterBlock (ticks/`.pc-star`/`.pc-del`), DotsRating, MonthPicker, post-its
(`note-card__*`), AOI cards, FlowCard (`role=radio`), HistoryTimeline, RevisionDiff
minimap, StoryDetail tabs (`role=tab`), SortableHead (`aria-sort`), PasswordInput
toggle, refine-floating-menu (`Detail:1341,1355`), selection-bubble (`Detail:1608`).

## Verificación

```bash
cd frontend && npx tsc --noEmit && npx vitest run && pnpm build
npx prettier --write <tocados>
```
- Grep: 0 `<button` nativo nuevo en archivos migrados; Cat B sin diff.
- Smoke por zona (Home radiogroup intacto, Requerimiento, MisGen list+detail,
  Evaluacion, Evaluadores, book viewer, preset switcher, paginación, AppTop mobile).
- a11y: toggles conservan `aria-pressed`; menú conserva `aria-expanded`/`controls`.

## Archivos tocados (estimado)
`ui/button.tsx` (+story), `GenerationProgress.tsx`, `AppTop.tsx`, `PresetSwitcher.tsx`,
`story-book/BookToolbar.tsx`, `MisGeneraciones/index.tsx`, `MisGeneraciones/Detail.tsx`,
`misGeneraciones/MyGenerationsToolbar.tsx`, `misGeneraciones/MyGenerationListItem.tsx`,
`Requerimiento/parts/CharactersStep.tsx`, `Requerimiento/index.tsx`,
`Evaluadores/index.tsx`, `Evaluacion.tsx`, `index.css`, `docs/process/carry-over.md`.

## Commits (SDD)
Commit 1 = spec+plan+tasks → draft PR. Commits 2-7 = F1…F6. `gh pr ready` al final.

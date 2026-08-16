# TASKS — `refactor/fe-button-migration` (PR #6)

> Una sola PR. Commit 1 = spec+plan+tasks → draft PR. Luego F1…F6, un commit c/u.

## Gate transversal (todo commit)

- [ ] Skills del repo: `vercel-react-best-practices`, a11y, tokens del DS, `cn`.
- [ ] **Preservar a11y exacta**: `aria-pressed`/`aria-label`/`aria-expanded`/
      `aria-controls`/`disabled`/`type`/`title`/`onClick` de cada botón.
- [ ] **Sin `<button>` nativo nuevo** ([[feedback_no_native_button]]); usar `Button`.
- [ ] Convergencia visual a variantes del DS; los redondos via `shape="round"`.
- [ ] Cat B + borderline **no se tocan**.
- [ ] `prettier` limpio en tocados.

---

## F1 — `Button`: variante `shape="round"`

- [ ] **T1.1** En `ui/button.tsx` cva: agregar `shape: { default: "", round: "rounded-full" }`
      (después de `size`) + `defaultVariants.shape = "default"`.
- [ ] **T1.2** Si hay `button.stories.tsx`, agregar un caso `shape="round"` (icon).
      `tsc` + build.

## F2 — Componentes compartidos

- [ ] **T2.1** `GenerationProgress.tsx:131` retry → `Button variant="link"` +
      className (dotted + color onFooter/accent, siempre subrayado).
- [ ] **T2.2** `AppTop.tsx:130` menú mobile → `Button variant="ghost" size="icon"`
      (conservar `aria-expanded`/`aria-controls`/`aria-label`/`lg:hidden`).
- [ ] **T2.3** `PresetSwitcher.tsx:59,82` ‹ › → `Button variant="outline" size="icon"`
      (conservar `disabled`/`aria-controls`/`aria-label`, layout en fila).
- [ ] **T2.4** `BookToolbar.tsx:40,43` ‹ › → `Button variant="ghost" size="icon"`.
- [ ] **T2.5** `tsc` + smoke (AppTop mobile, preset switcher, book viewer). Commit F2.

## F3 — MisGeneraciones

- [ ] **T3.1** `index.tsx:366` limpiar búsqueda → `Button variant="ghost"`.
- [ ] **T3.2** `index.tsx:404,419` paginación → `Button variant="outline"` + `disabled`.
- [ ] **T3.3** `MyGenerationsToolbar.tsx:94` filtro favoritos → `Button` + pill className + `aria-pressed`.
- [ ] **T3.4** `MyGenerationListItem.tsx:62` favorito ♥ → `Button variant="ghost" size="icon" shape="round" className="h-6 w-6"` + `aria-pressed` (preservar preventDefault/stopPropagation).
- [ ] **T3.5** `Detail.tsx:1129` favorito → idem ♥.
- [ ] **T3.6** `Detail.tsx:1273` localizar → `Button variant="link"`.
- [ ] **T3.7** `Detail.tsx:1564` pin marks → `Button variant="ghost" size="icon" shape="round" className="h-7 w-7"` + `aria-pressed`.
- [ ] **T3.8** `tsc` + smoke (lista, detail, toolbar, paginación). Commit F3.

## F4 — Requerimiento + Evaluadores

- [ ] **T4.1** `CharactersStep.tsx:55` + `Evaluadores/index.tsx:526` `.pc-add` →
      `Button variant="outline"`.
- [ ] **T4.2** `Requerimiento/index.tsx:648` siguiente experimento → `Button variant="link"`.
- [ ] **T4.3** `tsc` + smoke (agregar personaje en req/eval, dev next-experiment). Commit F4.

## F5 — Evaluacion

- [ ] **T5.1** `Evaluacion.tsx:722` pin notas → `Button variant="ghost" size="icon" shape="round" className="h-7 w-7"` + `aria-pressed`.
- [ ] **T5.2** `tsc` + smoke (pin de notas en evaluación). Commit F5.

## F6 — Limpieza CSS + cierre

- [ ] **T6.1** Re-grep consumidores de `.app-top__menu-btn`, `.pc-add` (y cualquier
      clase que haya quedado huérfana); borrar de `index.css` sólo las sin uso. No
      tocar clases de Cat B.
- [ ] **T6.2** Cerrar **CO-25** en `docs/process/carry-over.md` (grueso saldado;
      Cat B documentado como "no son botones del DS").
- [ ] **T6.3** Verificación final: `tsc` + `vitest run` + `pnpm build` + `prettier`.
      Grep: 0 `<button` nativo nuevo en archivos migrados.
- [ ] **T6.4** `gh pr ready`. Reportar: migrados (~17), Cat B/borderline dejados,
      CO-25 cerrado, carry-over si surge ([[feedback_carryover_threshold]]).

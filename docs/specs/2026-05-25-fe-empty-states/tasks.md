# TASKS — `refactor/fe-empty-states` (PR #5)

> PR chica. Commit 1 = spec+plan+tasks → draft PR. Commit 2 = implementación.

## Gate transversal

- [ ] `vercel-react-best-practices` + tokens del DS + `cn` (`@/lib/cn`).
- [ ] **a11y**: `role="status"` en el empty (lo aporta `EmptyState.Inline`).
- [ ] Clases de escala TW, no arbitrarios ([[feedback_tw_scale_classes]]): `text-xs`.
- [ ] Sin `<button>` nativo nuevo.
- [ ] `prettier` limpio en tocados.

---

## T1 — Primitivo `EmptyState.Inline`

- [ ] **T1.1** Agregar `EmptyStateInline` a `primitives/EmptyState/EmptyState.tsx`
      (`role="status"`, `cn("py-8 text-center font-mono text-xs text-ink-3", className)`,
      `ref` como prop).
- [ ] **T1.2** Exportar `Inline: EmptyStateInline` en `primitives/EmptyState/index.ts`.
- [ ] **T1.3** Test en `EmptyState.test.tsx`: `Inline` rinde `role="status"` + children
      (+ story opcional). Mantener verdes los tests existentes.

## T2 — i18n de Pairs

- [ ] **T2.1** Agregar `admin.pairs.empty` a `locales/es.json` ("Todavía no hay pares.")
      y `locales/en.json` ("No pairs yet.").

## T3 — Migrar los 7

- [ ] **T3.1** `admin/Pairs.tsx`: `emptyState` → `<EmptyState.Inline className="py-6">{t("admin.pairs.empty")}</EmptyState.Inline>`. Verificar/añadir `useTranslation`. Import de `EmptyState`.
- [ ] **T3.2** `BreakdownSection.tsx` (×2): `<p>` → `<EmptyState.Inline className="py-6">`.
- [ ] **T3.3** `StoriesTab.tsx` + `EndpointsTab.tsx`: `<p>` → `<EmptyState.Inline>` (py-8 default).
- [ ] **T3.4** `UsersTab.tsx` + `ActivityTab.tsx`: empty dentro de `<TableCell colSpan>` →
      `<TableCell colSpan={N}><EmptyState.Inline>{…}</EmptyState.Inline></TableCell>`;
      quitar las clases de empty del cell (cuidar doble padding).
- [ ] **T3.5** Imports de `EmptyState` en cada archivo (barrel `@/components` o `@/components/primitives`).

## T4 — Verificación + cierre

- [ ] **T4.1** `tsc --noEmit` + `vitest run` + `pnpm build` + `prettier --check` tocados.
- [ ] **T4.2** Smoke admin: tablas vacías/filtradas (Users/Stories/Activity/Endpoints),
      Pairs vacío, charts sin datos (Breakdown).
- [ ] **T4.3** Commit implementación + push + `gh pr ready`. Reportar: variante + 7 migrados,
      fix i18n Pairs, carry-over (si surge — recordar [[feedback_carryover_threshold]]).

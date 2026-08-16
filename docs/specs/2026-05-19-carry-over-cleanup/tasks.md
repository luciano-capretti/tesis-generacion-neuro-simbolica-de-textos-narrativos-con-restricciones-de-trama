# Tasks: Cierre de carry-overs pendientes (batch mayo 2026)

Referencia: [`./spec.md`](./spec.md), [`./plan.md`](./plan.md).

Cada tarea es completable en una sesión enfocada. Las tareas dentro de un sub-PR pueden hacerse en paralelo salvo dependencia explícita. Los sub-PRs son secuenciales (A → B → C).

---

## PR-A — Docs + Nav + Decisiones (CO-16 + CO-11 + CO-15)

Branch: `chore/co-cleanup-docs` desde `chore/carry-over-cleanup`.

- [ ] **T-A1 — CO-16: Documentar excepciones de CSS global en DESIGN.md**
  - Aceptación: `frontend/DESIGN.md` tiene sección "Excepciones documentadas" listando `pipeline.*` (líneas 1109-1199 de `index.css`) y `docs-cta.*` (1201-1278) con justificación: layout editorial con SVG arrows inline, no aporta dividir en utilidades Tailwind.
  - Verificar: lectura del MD renderizado; link cruzado desde `Home.tsx` (comment 1-liner) opcional.
  - Files: `frontend/DESIGN.md`.

- [ ] **T-A2 — CO-15: Decidir sobre BreadcrumbsAuto (grep + acción)**
  - Aceptación: ejecutar `grep -rn "BreadcrumbsAuto" frontend/src/` excluyendo el propio archivo + su story. Si 0 consumers en runtime → **borrar** `BreadcrumbsAuto.tsx` + su story + cualquier test asociado. Si hay consumer → documentar en `carry-over.md`.
  - Verificar: `cd frontend && npx tsc --noEmit` y `npx vitest run` clean.
  - Files: posiblemente `frontend/src/components/BreadcrumbsAuto.tsx` (+ `.stories.tsx` + `.test.tsx`), `docs/process/carry-over.md`.

- [ ] **T-A3 — CO-11: Agregar Link a /admin/pairs**
  - Aceptación: en el header / tabs de `pages/admin/Dashboard.tsx` (o el equivalente que monte el shell del admin) hay un Link "Pairs" visible que navega a `/admin/pairs`. La ruta ya existe en `App.tsx`; sólo falta el entry.
  - Verificar: `docker compose up` → login admin → navegar a `/admin` → ver el Link "Pairs" → click → llegar a `/admin/pairs` con datos cargados.
  - Files: `frontend/src/pages/admin/Dashboard.tsx` (o el shell admin equivalente), posiblemente `lib/constants/routes.ts` si falta el path.

- [ ] **T-A4 — Marcar CO-11, CO-15, CO-16 como ✅ en carry-over.md**
  - Aceptación: las 3 secciones tienen título prefijado con `✅` y un párrafo "Cerrado: ..." apuntando al PR-A (la URL se completa cuando se crea el PR).
  - Verificar: lectura del MD.
  - Files: `docs/process/carry-over.md`.

- [ ] **T-A5 — Commit + push + crear PR-A → umbrella**
  - Aceptación: rama `chore/co-cleanup-docs` pusheada; PR creado apuntando a `chore/carry-over-cleanup` con descripción listando los 3 CO cerrados + link al spec.
  - Verificar: `gh pr view <num>` muestra el PR abierto contra la umbrella.

---

## PR-B — Tests defensivos backend (CO-10 + CO-3)

Branch: `chore/co-cleanup-tests` desde `chore/carry-over-cleanup` **después de mergear PR-A**.

- [ ] **T-B1 — CO-10: Tests de round-trip de migrations**
  - Aceptación: nuevo archivo `tests/unit/db/test_migrations_round_trip.py` con 2 tests:
    1. `test_upgrade_head_from_base_is_clean` — corre `alembic upgrade head` sobre DB efímera y verifica que termina sin error y que las tablas críticas existen.
    2. `test_upgrade_downgrade_upgrade_round_trip` — corre `upgrade head → downgrade base → upgrade head` y verifica que la final converge al mismo schema que la inicial.
  - Verificar: `docker compose exec web pytest tests/unit/db/test_migrations_round_trip.py -v` → 2 tests verde.
  - Edge case esperado: si algún `downgrade` está roto, el test rompe; **NO** lo arreglamos acá — abrimos `CO-25` en `carry-over.md` y marcamos el test con `pytest.xfail(strict=False)` apuntando a CO-25.
  - Files: `tests/unit/db/test_migrations_round_trip.py`, posiblemente `docs/process/carry-over.md` si emerge CO-25.

- [ ] **T-B2 — CO-3: Tests edge cases del Mode 4 generation**
  - Aceptación: nuevo archivo `tests/unit/stories/test_mode4_edge_cases.py` con 4 tests usando `mock_llm_client`:
    1. `test_num_candidates_1_skips_judge` — mode 4 con `num_candidates=1` no invoca al juez.
    2. `test_judge_invalid_json_falls_back_to_null_rationale` — judge responde con JSON inválido → rationale queda `null`, flow no rompe.
    3. `test_llm_timeout_in_one_candidate_cancels_fanout` — uno de los N candidates levanta `LLMTimeoutError` → resto se cancela, error se propaga al caller.
    4. `test_weighted_selection_zero_weights_defensive` — `selection="weighted"` con pesos sumando 0 → o raise explícito o fallback a uniforme (lo que sea que haga el código actual; el test documenta el behavior).
  - Verificar: `docker compose exec web pytest tests/unit/stories/test_mode4_edge_cases.py -v` → 4 tests verde.
  - Si algún test destapa un bug real (probable en #2 y #4), fixearlo en el mismo PR-B salvo que el fix supere ~50 LOC. En ese caso parar y discutir.
  - Files: `tests/unit/stories/test_mode4_edge_cases.py`, posiblemente `src/domains/stories/services/story/generation_service.py` si emerge un fix.

- [ ] **T-B3 — Marcar CO-3, CO-10 como ✅ en carry-over.md**
  - Aceptación: las 2 secciones marcadas ✅ con párrafo de cierre apuntando a PR-B.
  - Files: `docs/process/carry-over.md`.

- [ ] **T-B4 — Commit + push + crear PR-B → umbrella**
  - Aceptación: PR-B creado apuntando a `chore/carry-over-cleanup`, descripción lista los 2 CO + posibles fixes incidentales + link al spec.

---

## PR-C — FE cleanup (CO-14 + CO-13)

Branch: `chore/co-cleanup-fe` desde `chore/carry-over-cleanup` **después de mergear PR-B**.

- [ ] **T-C1 — CO-14: Migrar errores de form de /Acceso a Field.Error compound**
  - Aceptación previa: leer `pages/Acceso.tsx` y `primitives/Field/*`; decidir D4 del plan (extender Field o usar tal cual).
  - Aceptación principal: los 5 bloques inline `<p className="mt-1 text-[12px] font-medium text-accent-ink" role="alert">...</p>` de Login + Register reemplazados por `<Field.Error>{...}</Field.Error>`. Visual idéntico al anterior (mismo color, mismo spacing, mismo `role="alert"`).
  - Verificar: `npx tsc --noEmit`, `npx vitest run`, smoke manual en `/Acceso` (forzar 5 errores: email vacío, email mal formado, password corto, password vacío en register, confirmación que no matchea).
  - Files: `frontend/src/pages/Acceso.tsx`, posiblemente `frontend/src/primitives/Field/*` si D4 requiere extensión.

- [ ] **T-C2 — CO-13: Migrar components/ui/* a ref-as-prop (batches)**
  - Aceptación: los 37 archivos `frontend/src/components/ui/*.tsx` migrados de `React.forwardRef<React.ElementRef<typeof X>, React.ComponentPropsWithoutRef<typeof X>>` a `function Name({ ref, ...props }: React.ComponentProps<typeof X>) { ... }`. Visual y API públicas idénticas. `displayName` preservado donde aplique.
  - Procedimiento (D3 del plan):
    - Batch 1 (~10 archivos triviales): `button`, `input`, `label`, `badge`, `card`, `separator`, `skeleton`, `aspect-ratio`, `avatar`, `progress`. Después: `tsc --noEmit` + `vitest run`.
    - Batch 2 (~10): `accordion`, `alert`, `alert-dialog`, `checkbox`, `collapsible`, `command`, `context-menu`, `dialog`, `drawer`, `dropdown-menu`.
    - Batch 3 (~10): `hover-card`, `menubar`, `navigation-menu`, `popover`, `radio-group`, `scroll-area`, `select`, `sheet`, `slider`, `switch`.
    - Batch 4 (~7): `table`, `tabs`, `textarea`, `toggle`, `toggle-group`, `tooltip`, `calendar`.
    - **`form.tsx` aparte**: si la migración rompe el context, excluir y documentar como sub-item de CO-13.
  - Verificar después de cada batch: `tsc --noEmit` clean + `vitest run` clean. Si rompe, parar y revertir el batch.
  - Files: 37 archivos en `frontend/src/components/ui/*.tsx`.

- [ ] **T-C3 — Marcar CO-13, CO-14 como ✅ en carry-over.md**
  - Aceptación: las 2 secciones marcadas ✅ con párrafo de cierre apuntando a PR-C. Si `form.tsx` quedó fuera, agregar nota explícita "form.tsx pendiente — patrón compound con useFormField context, revisar cuando shadcn actualice templates oficiales".
  - Files: `docs/process/carry-over.md`.

- [ ] **T-C4 — Commit + push + crear PR-C → umbrella**
  - Aceptación: PR-C creado apuntando a `chore/carry-over-cleanup`, descripción lista los 2 CO + nota sobre el manejo de `form.tsx` si quedó deferido + link al spec.

---

## Cierre — Umbrella → main

- [ ] **T-Z1 — Rebase + PR final umbrella → main**
  - Pre-requisito: PR-A, PR-B, PR-C ya mergeados a `chore/carry-over-cleanup`.
  - Aceptación: `git fetch origin && git rebase origin/main` en la umbrella sin conflictos (o resueltos manualmente). PR umbrella → main creado con descripción consolidada de los 7 CO cerrados + link al spec + smoke instructions.
  - Verificar: CI verde (pytest full + tsc + vitest + ruff).

---

## Workflow del commit inicial (antes de arrancar tareas)

Antes de tocar código, ejecutar:

1. `git add docs/specs/2026-05-19-carry-over-cleanup/`
2. `git commit -m "docs(sdd): spec+plan+tasks para batch de carry-overs (CO-3/10/11/13/14/15/16)"`
3. `git push -u origin chore/carry-over-cleanup`
4. `gh pr create --base main --head chore/carry-over-cleanup --draft --title "chore: batch de carry-overs (CO-3/10/11/13/14/15/16)" --body "..."` con link al spec.

A partir de ese punto, las sub-ramas A/B/C salen de la umbrella.

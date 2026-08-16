# Tasks: CO-18 — Refactor de `MisGeneraciones.tsx`

Referencia: [`./spec.md`](./spec.md), [`./plan.md`](./plan.md).

Cada tarea es completable en una sesión enfocada. Tareas dentro de un sub-PR pueden hacerse en paralelo salvo dependencia explícita. Los sub-PRs son secuenciales (A → B → C).

---

## Fase 0 — SDD + umbrella PR

- [x] **T-0.1 — Crear rama umbrella + carpeta spec**
  - Branch: `chore/co-18-misgen-refactor` desde `main` actualizado.
  - Crear `docs/specs/2026-05-19-co-18-misgen-refactor/`.

- [x] **T-0.2 — Escribir spec.md + plan.md + tasks.md**
  - Idioma español (override del repo).

- [ ] **T-0.3 — Commit + push + crear PR umbrella draft**
  - `git add docs/specs/2026-05-19-co-18-misgen-refactor/`
  - Commit: `docs(sdd): spec+plan+tasks CO-18 refactor MisGen`
  - Push: `git push -u origin chore/co-18-misgen-refactor`
  - PR draft: `gh pr create --base main --head chore/co-18-misgen-refactor --draft --title "chore: CO-18 refactor MisGen (items 1+2+3)" --body "..."`

---

## PR-A — Split mecánico (CO-18 item 1)

Branch: `chore/co-18-split` desde `chore/co-18-misgen-refactor` actualizado.

- [ ] **T-A.1 — Move a carpeta: `MisGeneraciones.tsx` → `MisGeneraciones/index.tsx`**
  - Aceptación: `frontend/src/pages/MisGeneraciones/index.tsx` existe; `MisGeneraciones.tsx` ya no; imports relativos actualizados (`../components` → `../../components`).
  - Verificar: `pnpm tsc --noEmit` clean.
  - Files: `frontend/src/pages/MisGeneraciones.tsx` → `MisGeneraciones/index.tsx`; `App.tsx` (path en `lazy()` se mantiene apuntando a la carpeta — Vite resuelve `index.tsx`).
  - Commit: `refactor(misgen): move a carpeta como index.tsx (no functional change)`.

- [ ] **T-A.2 — Extraer `shared.ts` con helpers puros + tipos + constantes**
  - Aceptación: nuevo archivo `frontend/src/pages/MisGeneraciones/shared.ts` con los 11 helpers puros + 6 tipos + 6 constantes listados en plan.md. `index.tsx` importa desde `./shared`.
  - Verificar: `pnpm tsc --noEmit` + `pnpm vitest run` clean.
  - Files: nuevo `shared.ts`, modificado `index.tsx`.
  - Commit: `refactor(misgen): extract shared.ts con helpers puros y tipos`.

- [ ] **T-A.3 — Crear `Detail.tsx` con el bloque de detalle + eliminar branch de `index.tsx`**
  - Aceptación previa: grep de cada `useState`/`useRef` de detalle para confirmar que ningún ref se lee en JSX de lista. Si aparece acoplamiento, pausar.
  - Aceptación principal: nuevo `Detail.tsx` con default export, contiene los ~22 useState + 8 refs + 3 hooks de detalle + fetch imperativo + hidratación inline. `index.tsx` ya no tiene el branch `if (generationId) return <detail UI>`.
  - Verificar: `pnpm tsc --noEmit` clean. Smoke manual: `/mis-generaciones` lista carga sin errores (todavía no probamos detail porque App.tsx no se actualizó aún).
  - Files: nuevo `Detail.tsx`, modificado `index.tsx`.
  - Commit: `refactor(misgen): split Detail.tsx como componente separado`.

- [ ] **T-A.4 — Actualizar `App.tsx` con 2 lazy imports independientes**
  - Aceptación: `/mis-generaciones` → `lazy(() => import("./pages/MisGeneraciones"))`; `/mis-generaciones/:generationId` → `lazy(() => import("./pages/MisGeneraciones/Detail"))`. Bundle build muestra 2 chunks separados.
  - Verificar: `pnpm build` muestra `MisGeneraciones-XYZ.js` y `Detail-ABC.js` (o nombres equivalentes). Smoke manual: lista → click row → detail carga (chunk se descarga en DevTools network la primera vez).
  - Files: `frontend/src/App.tsx`.
  - Commit: `refactor(misgen): rutas con 2 lazy imports independientes`.

- [ ] **T-A.5 — Push + crear PR-A → umbrella**
  - Aceptación: branch pusheado; PR creado contra `chore/co-18-misgen-refactor` con descripción mencionando T-A.1 a T-A.4 + smoke checks.
  - Verificar: `gh pr view <num>` muestra PR abierto contra umbrella, mergeable CLEAN.

---

## PR-B — Lista a `useMyGenerations` (CO-18 item 2)

Branch: `chore/co-18-list-tq` desde `chore/co-18-misgen-refactor` actualizado (con PR-A mergeado).

- [ ] **T-B.1 — Reemplazar `loadList` + state imperativo por `useMyGenerations`**
  - Aceptación: en `MisGeneraciones/index.tsx`, los 4 useState (`items`, `listLoading`, `listError`, `listTotal`) se eliminan; `loadList` y su `useEffect` se eliminan; `listQ = useMyGenerations(params, { keepPreviousData: true })` devuelve la data. `qInput`/`qDebounced` se mantienen.
  - Verificar: `pnpm tsc --noEmit` clean.
  - Files: `frontend/src/pages/MisGeneraciones/index.tsx`.

- [ ] **T-B.2 — Mover 401 redirect a `useEffect([listQ.error])`**
  - Aceptación: el catch viejo de `loadList` redirigía a `/login` con `status === 401`; ahora vive en un `useEffect`.
  - Verificar: smoke manual con sesión expirada (forzar 401 via cookie clearing en DevTools).
  - Files: `frontend/src/pages/MisGeneraciones/index.tsx`.

- [ ] **T-B.3 — Validar optimistic update de favorito**
  - Aceptación previa: leer el call site actual de `setGenerationFavorite` y ver si hay `useToggleFavorite` hook listo. Decidir entre `queryClient.setQueryData` o el hook.
  - Aceptación principal: toggle favorito sigue siendo instantáneo en UI; sin race conditions visibles.
  - Verificar: smoke manual — toggle 3 veces seguidas + recargar página.
  - Files: `frontend/src/pages/MisGeneraciones/index.tsx`.

- [ ] **T-B.4 — Push + crear PR-B → umbrella**
  - Aceptación: PR creado contra `chore/co-18-misgen-refactor`.
  - Descripción: cierra CO-18 item 2; lista los useState eliminados y mantiene saveQueue/refine/eval intactos.

---

## PR-C — Detail a `useMyGeneration` + hidratación (CO-18 item 3)

Branch: `chore/co-18-detail-tq` desde `chore/co-18-misgen-refactor` actualizado (con PR-B mergeado).

- [ ] **T-C.1 — Reemplazar fetch imperativo por `useMyGeneration` + alias `detail`**
  - Aceptación: en `MisGeneraciones/Detail.tsx`, el `useState<MyGenerationDetail | null>` desaparece; `detailQ = useMyGeneration(generationId)` lo reemplaza. Alias `const detail = detailQ.data ?? null;` para no tocar las 30+ referencias a `detail.xxx`.
  - Verificar: `pnpm tsc --noEmit` clean.
  - Files: `frontend/src/pages/MisGeneraciones/Detail.tsx`.

- [ ] **T-C.2 — Migrar hidratación a `useEffect([detailQ.data])`**
  - Aceptación: el `useEffect` con IIFE async desaparece; en su lugar hay un `useEffect` que escucha `detailQ.data` y reproduce los 7 setStates de hidratación (lead reckoning, marks remap, scores merge, baseline, reset UI).
  - Verificar: smoke manual obligatorio — cargar detalle con marks existentes y verificar que las posiciones están alineadas; scores vienen del `lastHumanEvaluation`.
  - Files: `frontend/src/pages/MisGeneraciones/Detail.tsx`.

- [ ] **T-C.3 — Migrar loading/error a `detailQ.isLoading`/`detailQ.error`**
  - Aceptación: los 2 useState `detailLoading`/`detailError` desaparecen; las condiciones de render usan `detailQ.isLoading` y `detailQ.error` con el mismo skeleton/banner que hoy.
  - Verificar: smoke manual — refresh forzado de la página de detail (debería mostrar skeleton); navegar a un ID inexistente (debería mostrar error banner).
  - Files: `frontend/src/pages/MisGeneraciones/Detail.tsx`.

- [ ] **T-C.4 — Smoke completo del flow de save + refine + eval**
  - Aceptación: editar texto + agregar mark + agregar nota + cambiar scores → guardar; toast correcto según `diffAuxVsBaseline`; offline funciona; refine accept + reject funcionan; back-nav preserva caché.
  - Verificar: Playwright manual o smoke en docker rebuild.

- [ ] **T-C.5 — Push + crear PR-C → umbrella**
  - Aceptación: PR contra umbrella con descripción detallada del smoke realizado.

---

## Cierre — Umbrella → main

- [ ] **T-Z.1 — Marcar CO-18 items 1+2+3 como ✅ en `carry-over.md`**
  - Aceptación: bloque CO-18 actualizado con prefijo ✅ y referencia al PR umbrella. Items 4-10 se mantienen como pendientes con su redacción actual.
  - Files: `docs/process/carry-over.md`.

- [ ] **T-Z.2 — Verificación end-to-end pre-merge**
  - `cd frontend && pnpm tsc --noEmit && pnpm vitest run && pnpm build`
  - `docker compose exec web pytest tests/unit/ -q` (regresión backend, 295 verde).
  - `git merge-tree origin/main chore/co-18-misgen-refactor` sin conflictos.

- [ ] **T-Z.3 — PR umbrella ready-for-review + esperar OK + merge**
  - `gh pr ready 64` (o el número que sea).
  - Esperar "mergealo" explícito del usuario (regla `feedback_merge_authorization`).
  - `gh pr merge <num> --squash` (o `--merge`, lo que prefiera el usuario).

---

## Workflow del commit inicial (Fase 0)

```bash
git checkout main && git pull
git checkout -b chore/co-18-misgen-refactor
mkdir -p docs/specs/2026-05-19-co-18-misgen-refactor
# (escribir spec.md, plan.md, tasks.md)
git add docs/specs/2026-05-19-co-18-misgen-refactor/
git commit -m "docs(sdd): spec+plan+tasks CO-18 refactor MisGen (items 1+2+3)"
git push -u origin chore/co-18-misgen-refactor
gh pr create --base main --head chore/co-18-misgen-refactor --draft \
  --title "chore: CO-18 refactor MisGen (items 1+2+3)" \
  --body "..."
```

A partir de ese punto, las sub-ramas A/B/C salen de la umbrella.

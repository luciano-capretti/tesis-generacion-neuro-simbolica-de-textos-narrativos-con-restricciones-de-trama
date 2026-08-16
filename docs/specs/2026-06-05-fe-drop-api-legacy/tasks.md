# Tasks: Eliminar `api.legacy.ts` y tipar respuestas desde OpenAPI

Referencia: [`./spec.md`](./spec.md), [`./plan.md`](./plan.md).
Decisiones (gate): wire en **snake_case** nativo; **un PR por dominio** (auth → evaluador/options →
stories → admin → limpieza); **ahora** (pre-launch, riesgo asumido); alcance = capa de API del front
**+** barrido legacy FE-facing (NO compat de shapes de DB).

> **Criterio de aceptación transversal a TODA tarea:** cero cambios de comportamiento de negocio
> (solo tipos + naming snake_case); `response_model` que espeja **exacto** lo que el endpoint ya
> devuelve; `tsc --noEmit` + `eslint` limpios en el front tocado; `ruff` limpio en el `.py` tocado;
> codegen **idempotente** (diff de `api.gen.ts` solo del dominio del PR); commits Conventional **sin
> `Co-Authored-By`**. Ningún consumidor puede quedar importando de `@/lib/api` tras migrar su dominio.

Comandos de verificación:
```bash
docker compose up                                            # backend para codegen
pnpm --dir frontend codegen                                  # regenerar tipos
docker compose exec -T web python -m pytest tests/unit -q
pnpm --dir frontend exec tsc --noEmit && pnpm --dir frontend lint
cd tests/e2e && npx playwright test                          # red de seguridad
docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff check --fix .
```

---

## PR-1 · auth (valida el patrón end-to-end) — ✅ HECHO (PR #117, review aplicada)

> **Desviaciones respecto del plan original (para mejor, registradas en review):**
> - Los 4 schemas listados en T1.1 (`LoginResponse`/`LogoutResponse`/`RegisterResponse`/
>   `ChangePasswordResponse`) se colapsaron en un único `OkResponse` (shape idéntico `{"ok": true}`),
>   ubicado en **`src/api/global_schemas.py`** (cross-cutting: lo reusa evaluator_public en PR-2),
>   no en `auth/schemas.py`. `RegistrationStatusResponse` sí quedó en `auth/schemas.py`.
> - `UserMeResponse` ya existía (lo usaba `/api/me`); no hubo que crear `MeResponse`.
> - Convención fijada: response_model por **annotation de retorno** (sin `response_model=` en el
>   decorador). Aplicada a auth.py y alineado me.py.
> - El drift acumulado de `api.gen.ts` se aisló en un commit propio sobre la paraguas
>   (`chore(fe): sync api.gen.ts ...`), para que el diff de auth quede acotado.

- [x] **T1.1 · BE schemas**: `OkResponse` (global_schemas) + `RegistrationStatusResponse` (auth).
- [x] **T1.2 · BE response_model**: los 5 endpoints de auth.py tipados por annotation de retorno.
- [x] **T1.3 · codegen**: `api.gen.ts` con `OkResponse`/`RegistrationStatusResponse`; idempotente.
- [x] **T1.4 · FE fetchers + consumidores**: `getMe`/`getRegistrationStatus` en `queries/auth.ts`,
      `postAuth*` en `mutations/auth.ts`; `AuthContext`/`RequireAdmin` usan `UserMeResponse`.
      (Auth ya era snake_case → sin rename de campos en este PR.)
- [x] **T1.5 · borrar rebanada auth** de `api.legacy.ts`.

**Checkpoint PR-1**: ✅ unit auth (23) + e2e `02-auth` (2) + `tsc`/`eslint`/`ruff` + codegen idempotente.

---

## PR-2 · evaluador público (`evaluator_public.py`) — ✅ HECHO (PR #118, review aplicada)

> **Refinamiento de scope (decidido en la implementación):** el PR-2 original agrupaba
> "evaluador + options + public". Se **partió**: PR-2 = solo el **flujo público anónimo**
> (`/api/public/*`). `/api/options`, `/api/experiments`, `/api/aois`, `/api/config`,
> `getEvaluatorPresets` y `postHumanEvaluation` se **difieren a PR-3** porque sus consumidores son
> Requerimiento/Evaluadores (stories) — tiparlos acá obligaría a doble-tocar esos archivos.

- [x] **T2.1 · BE schemas + response_model** (`evaluator_public.py`): `health`/`evaluation`/`survey`
      → `OkResponse`; `/presets` → `PublicPresetsResponse`; `/presets/next` →
      `PublicNextPresetResponse`. `PublicPairOut.debug`: `dict` → `PublicPairDebug` (modelos
      anidados; `mode: Literal["0","3","4"]`). `health` se tipó (wire idéntico `{ok:true}`).
- [x] **T2.2 · codegen + tipos**: alias en `types/api.ts` (incl. `PairType` generado).
- [x] **T2.3 · FE**: `queries/mutations/evaluator.ts` con fetchers inline + tipos generados;
      `types/evaluator.ts` re-exporta los generados; `EvaluatorApp`/`helpers`/`useEvaluatorFlow`
      renombrados (`PublicPairResponse`→`PublicPairOut`, etc.). (Sin rename de campos: el BE espejó
      el wire.)
- [x] **T2.4 · borrar rebanada pública** de `api.legacy.ts` (1295 → 1107 LOC). Se conservan
      `EvaluatorTiming` (PR-4), rúbrica/encuesta + `RUBRIC_KEYS`/`SURVEY_KEYS` (PR-3) y
      `getEvaluatorPresets` (PR-3).
- [x] **Review aplicada**: `PublicPairType` aliasa el `PairType` generado (no copia a mano);
      `debug.mode` narrowed; test de contrato del debug sin LLM.

**Checkpoint PR-2**: ✅ pytest 623 + contrato debug, vitest 122, e2e `13`, smoke live, codegen
idempotente.

> **Heredado por PR-3** (del scope original de PR-2): tipar `/api/options`, `/api/experiments`,
> `/api/aois`, `/api/config`, `getEvaluatorPresets`/`EvaluatorPreset` y `postHumanEvaluation` +
> migrar sus consumidores (Requerimiento/Evaluadores/Evaluacion).

---

## PR-3 · stories / mis-generaciones (el más grande)

- [x] **T3.0 · GATE sync endpoint** (RESUELTO 2026-06-05): se **tipa `POST /api/story` con
      `response_model` y se deja**. NO se eliminan ni reescriben los 7 e2e (`03,04,05,06,07,09,10`).
- [ ] **T3.1 · BE schemas + response_model**: schemas de respuesta para los ~17 endpoints
      (`story`/`jobs`, `my/stats`, `my/counters`, `my/generations`(+detail, modes, favorite,
      export), `my/evaluations`, `my/documents`(+revisions), `refine`, `suggestions`); snake_case.
  - Verify: `pytest tests/unit/stories -q` verde.
- [ ] **T3.2 · codegen + tipos**: `pnpm codegen`; alias en `types/api.ts`.
- [ ] **T3.3 · FE**: migrar `MisGeneraciones/*`, `Requerimiento/*`, `Evaluacion.tsx`, `CommandPalette`,
      componentes `story-book/*`, `library/*`, `misGeneraciones/*`, `story/*`, `hooks/useToggleFavorite`,
      `note-colors`; mover fetchers a `api/queries|mutations/stories.ts`; renombrar campos
      (`StoryMark`, `MyGenerationItem`, `DocumentRevision*`, etc.).
  - Acceptance: 0 imports de `@/lib/api` en stories/mis-generaciones.
  - Verify: `tsc`/`eslint` limpios; `pnpm test` (vitest de componentes story) verde.
- [ ] **T3.4 · borrar rebanada** stories de `api.legacy.ts`.

> **Avance (2026-06-05)** — se trabaja PR-3 por áreas, con commits incrementales:
> 1. opciones (`options`/`aois`/`experiments`/`config`) ✅
> 2. generación (`story`/`jobs`, `StoryGenerationResponse`, `candidates`) ✅
> 3. mis-generaciones:
>    - parte 1: `my/stats`/`my/counters`/`my/generations/modes` ✅
>    - parte 2: `my/generations` (list+detail+favorite) y `my/evaluations` ✅
>      — schemas snake_case + `response_model`; el endpoint admin
>      `users/{id}/generations` comparte `MyGenerationsPage`; `response_json`
>      queda como `dict` (blob crudo, no valida como `StoryGenerationResponse`);
>      `StoryMark`/`StoryBodyAux` siguen como tipos FE (relocalización → PR-5).
>      Borrada la rebanada list/detail/favorite/evaluations de `api.legacy.ts`.
>
> 4. documentos (`my/documents` PATCH, `.../revisions[/{rev}]`, `refine`,
>    `suggestions`) ✅ — schemas snake_case (DocumentRevisionItem/Detail/Pair,
>    RevisionLinkedSuggestion, DocumentPatchResponse, RefineSpanResponse,
>    SuggestionResolveResponse); `author_kind`/`status` como `Literal`;
>    `aux_json`/`change_summary` tolerantes; fetchers movidos a
>    `queries|mutations/stories.ts`; consumidores (HistoryTimeline, RevisionDiff,
>    Detail.tsx) renombrados. Borrada la rebanada de `api.legacy.ts`.
> 5. `evaluator-presets` ✅ — `EvaluatorPreset`/`EvaluatorPresetsResponse` en
>    `stories/schemas.py` (wire ya snake: `interleaving_aois`); `getEvaluatorPresets`
>    inline en `queries/evaluator.ts`; consumidores (shared.ts ×2, PlotStep,
>    PresetSwitcher) re-tipados a `@/types/api`.
> 6. `human-evaluation` ✅ — `HumanEvaluationSaveResponse` en `global_schemas.py`;
>    `postHumanEvaluation` canónico en `mutations/evaluator.ts` (eliminado un hook
>    duplicado muerto); request usa el `HumanRubricEvaluationRequest` generado.
>
> Con esto **toda la cobertura de endpoints de PR-3 quedó tipada y sin legacy**.
> Pendiente: el pase de request types (`StoryRequestPayload` → `StoryRequest`,
> acoplado al form-building) y el cierre final (borrar `api.legacy.ts`/`api.ts` en PR-5).

**Checkpoint PR-3**: e2e `03..10` verdes (según decisión T3.0) →
commit `refactor(stories): response_model + FE tipado, sin legacy`.

---

## PR-4 · admin (23 endpoints)

- [x] **T4.1 · BE schemas (nuevo archivo)**: `src/domains/admin/schemas.py` con los schemas de
      respuesta de los 23 endpoints (overview, timeseries, breakdown, experiment/*, collection/*,
      system/*, recent-activity, users(+summary, generations), generations(+detail), top-endpoints,
      pairs(+detail), patch rol, evaluator/balance get+put); snake_case. Blobs crudos
      (`request_json`/`response_json`/`comparison_payload`/`payload`/`payload_overrides`) como `dict`.
  - Verify: `mypy src/domains/admin` limpio (incluye 3 errores pre-existentes corregidos).
- [x] **T4.2 · BE repos camelCase→snake_case**: solo `metrics_repository.py`
      (`list_generations_with_metrics`, `get_generation_detail`) y `collection_repository.py`
      (`surveys`) armaban camelCase; el resto ya era snake_case.
  - Acceptance: ningún `"userEmail"`/`"modeId"`/`"createdAt"`/`"pairId"` en los repos admin.
  - Verify: `pytest tests/unit/admin` 64 verde (asserts de shape a snake_case).
- [x] **T4.3 · BE response_model**: anotación de retorno + `model_validate` en los 23 endpoints
      (patrón PR-3, no `response_model=`). Bonus: fix openapi 500 heredado de PR-3
      (`export_generation_pdf -> Response` con import solo bajo TYPE_CHECKING).
  - Verify: smoke contra DB real 492/492 OK; `/openapi.json` 200.
- [x] **T4.4 · codegen + tipos**: `pnpm codegen` (idempotente); alias en `types/api.ts`.
- [x] **T4.5 · FE**: migrado todo `pages/admin/*` + `api/queries|mutations/admin.ts` a tipos
      generados + fetchers inline; `ApiError` desde `@/api/client`; renombrados los campos camelCase
      en `StoriesTab`/`StoryDetail`/`SurveyList`; tipos interpretativos de blobs (comparison/judge)
      relocalizados como locales en `StoryDetail`.
  - Acceptance: 0 imports de `@/lib/api` en `pages/admin/*`.
  - Verify: `tsc`/`eslint` limpios; vitest 189 verde.
- [x] **T4.6 · borrar rebanada** admin de `api.legacy.ts` (650 → 192 LOC).

**Checkpoint PR-4**: ✅ mypy admin + pytest 64 + smoke 492 + tsc/eslint + vitest 189 + codegen
idempotente → commit `refactor(admin): response_model + repos snake_case + FE tipado, sin legacy`.

---

## PR-5 · limpieza final + blindaje

> **Implementación (2026-06-05)** — además del borrado, se completó el **pase de
> request-types** pendiente de PR-3: `StoryRequestPayload`/`Character*Payload` →
> `StoryRequest`/`Character*Schema` generados (builders de Requerimiento/
> Evaluadores castean al boundary los enums que el form deja como string + fijan
> `num_candidates: 1`). Detalle en [`./notas.md`](./notas.md).

- [x] **T5.1 · borrar legacy core**: eliminados `api.legacy.ts` y `api.ts`. Símbolos FE-only
      relocalizados (story-marks, rúbrica/encuesta, EvaluacionLocationState, storage del draft).
  - Acceptance: `grep -rn "lib/api" frontend/src` → **vacío** (sólo el guard en `eslint.config.js`). ✅
  - Verify: `tsc`/`eslint` limpios. ✅
- [x] **T5.2 · reapuntar tipos**: `types/evaluator.ts` hace canónicos `RUBRIC_KEYS`/`SURVEY_KEYS` y
      tipos (eran re-export del legacy); se quitaron las notas "hasta que el backend agregue Pydantic"
      de `types/api.ts` y `last-story-request.ts`.
- [x] **T5.3 · barrido shims FE**: borrados los 4 shims `lib/use*.ts` (5 importadores → `@/hooks/*`);
      quitados los 2 re-exports `@deprecated` de `components/index.ts` (ambos sin consumidores;
      `FieldGroup` huérfano se eliminó, `SelectDropdown` se conserva — lo usa `Field.test`).
  - Acceptance: 0 `@deprecated` "se elimina en PR 2" en `frontend/src/lib` ni en `components/index.ts`. ✅
- [x] **T5.4 · anti-regresión**: regla `eslint` `no-restricted-imports` para `**/lib/api*`.
  - Verify: importar `@/lib/api` dispara error de lint (probado con archivo temporal). ✅
- [x] **T5.5 · notas**: [`./notas.md`](./notas.md) con decisiones de implementación (sync endpoint,
      request-types/casts, num_candidates, CharacterGender, draft zod, relocalizaciones, blindaje).
- [ ] **T5.6 · cierre**: PR contra paraguas abierta; mergear paraguas → main y cerrar/referenciar los
      5 PRs. Criterios 1–5 y 7 del spec ✅.
  - **Gate DURO de paraguas → main (NO skippeable): criterio 6.** Los casts al boundary del pase de
    request-types son honestos pero ciegos a tsc; la única red de seguridad de TODO el pase es esta
    corrida. Antes del merge a main: `docker compose up --build` + e2e `13` (incl. stories `03..10`)
    + smoke manual de generación por flujo (Requerimiento mode 0 y 3/4, Evaluadores).

**Checkpoint PR-5**: `tsc`/`eslint`/vitest (189) verdes, `grep "lib/api" frontend/src` vacío, sin
cambios de backend (codegen idempotente trivial) → commits
`chore(fe): borrar api.legacy.ts/api.ts + tipar requests desde OpenAPI + blindaje` y
`chore(fe): barrido de shims FE`.

---

## Notas de dependencia

- Orden estricto entre PRs por reviewabilidad, pero auth/evaluador/stories/admin son independientes
  a nivel backend (routers separados); el orden es por tamaño/riesgo creciente.
- `api.legacy.ts` y `api.ts` **solo** se borran en PR-5 (antes conviven; cada PR borra su rebanada).
- T3.0 (decisión sync endpoint) es **bloqueante** del PR-3.
- Cero migraciones / cero columnas nuevas / cero cambios de negocio en todo el spec.
- Cada PR: regenerar `api.gen.ts` y verificar que el diff sea solo del dominio del PR.

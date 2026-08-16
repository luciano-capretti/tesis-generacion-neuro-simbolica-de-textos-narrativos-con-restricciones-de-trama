# Tasks: Encuesta post-evaluación en el evaluador público

> Derivado de [`./plan.md`](./plan.md). Orden por dependencia: backend primero
> (testeable aislado), luego frontend. Cada task compila/verifica antes de la
> siguiente. ≤5 archivos por task.

---

- [x] **T1: Modelo `PairSurveyResponse`**
  - En `src/core/db/models/pairing_models.py` agregar la clase
    `PairSurveyResponse` (PK compuesta `(pair_evaluation_id, question_key)`,
    `answer_text` Text NOT NULL, `survey_version` SmallInteger server_default
    "1", `created_at`). Opcional: relationship `survey_responses` en
    `PairEvaluation` (cascade delete-orphan, passive_deletes). Exportar el modelo
    donde se exporten los demás (`src/core/db/models/__init__.py` si aplica).
  - Acceptance: el modelo importa sin error; `Base.metadata` incluye
    `pair_survey_responses`.
  - Verify: `docker compose exec -e PYTHONPATH=/app web python -m py_compile src/core/db/models/pairing_models.py`.
  - Files: `src/core/db/models/pairing_models.py` (+ `__init__.py` si exporta).

- [x] **T2: Migración `20260526_0045_create_pair_survey_responses`**
  - Nueva migración con `down_revision = "20260526_0044"`. `upgrade` crea la
    tabla (PK compuesta, FK CASCADE a `pair_evaluations`, CHECK
    `char_length(answer_text) <= 4000`, defaults). `downgrade` dropea la tabla.
    Schema-only, sin backfill.
  - Acceptance: `alembic upgrade head` corre limpio y crea la tabla; round-trip
    `downgrade -1` + `upgrade head` limpio.
  - Verify: `docker compose exec web alembic upgrade head` →
    `alembic downgrade -1` → `alembic upgrade head` sin errores; tabla presente
    (`\d pair_survey_responses` o equivalente).
  - Files: `alembic/versions/20260526_0045_create_pair_survey_responses.py`.

- [x] **T3: Schema Pydantic `PublicPairSurveyIn`**
  - En `src/domains/evaluation/schemas.py` agregar `PublicPairSurveyIn` con
    `q1..q5: Annotated[str, Field(max_length=4000)] | None = None`. Agregar a
    `__all__`.
  - Acceptance: importable; valida (rechaza >4000 chars).
  - Verify: `py_compile` del archivo; `ruff check` limpio.
  - Files: `src/domains/evaluation/schemas.py`.

- [x] **T4: Servicio `submit_pair_survey`**
  - En `src/domains/stories/services/story/pairs.py`: constante
    `SURVEY_VERSION = 1` y función `submit_pair_survey(db, *, pair_id, answers,
    client_fingerprint=None)`. Busca la `PairEvaluation` por `pair_id` (404 si no
    existe), borra respuestas previas (idempotente), inserta solo las no vacías
    (`.strip()`), commit. Importar `PairSurveyResponse` y `delete`.
  - Acceptance: persiste filas no vacías con `survey_version=1`; vacías no
    generan fila; re-submit reemplaza; sin evaluación → `HTTPException(404)`.
  - Verify: `py_compile` + `ruff check`. (Cobertura real en T6.)
  - Files: `src/domains/stories/services/story/pairs.py`.

- [x] **T5: Endpoint `POST /pairs/{id}/survey`**
  - En `src/api/routers/evaluator_public.py` agregar `submit_survey` (mismos
    rate limits que eval: `[_EVAL_RATE_MINUTE, _EVAL_RATE_DAY]`). Importa
    `PublicPairSurveyIn` y `submit_pair_survey`. Lee `x-client-fingerprint`.
    Llama `submit_pair_survey(..., answers=body.model_dump(exclude_none=True))`.
    Devuelve `{"ok": True}`.
  - Acceptance: endpoint registrado; responde 200 con par+evaluación existentes;
    404 sin evaluación previa.
  - Verify: `py_compile` + `ruff check`; (curl/test en T6).
  - Files: `src/api/routers/evaluator_public.py`.

- [x] **T6: Tests backend del survey**
  - Test (DB ephemeral + AsyncClient ASGI) en `tests/unit/stories/` o
    `tests/unit/evaluation/`: (a) crear par + evaluar scores + POST survey con
    algunas respuestas → filas correctas, `survey_version=1`; (b) todas vacías →
    200, 0 filas; (c) re-submit → reemplaza; (d) `pair_id` sin evaluación → 404;
    (e) sanity: el POST de scores existente sigue funcionando.
  - Acceptance: todos verdes; suite completo sin regresiones.
  - Verify: `docker compose exec web pytest tests/unit/ -q`.
  - Files: `tests/unit/<domain>/test_pair_survey.py` (nuevo).

- [x] **T7: FE cliente HTTP + mutation**
  - `frontend/src/lib/api.legacy.ts`: `postPublicPairSurvey(pairId, body)` con
    `publicEvaluatorFingerprintHeaders()` (POST a `/api/public/pairs/{id}/survey`).
  - `frontend/src/api/mutations/evaluator.ts`: `useSubmitPublicPairSurvey`
    análogo a `useSubmitPublicPairEvaluation`.
  - Acceptance: ambas exportadas y tipadas.
  - Verify: `cd frontend && npx tsc --noEmit`.
  - Files: `frontend/src/lib/api.legacy.ts`, `frontend/src/api/mutations/evaluator.ts`.

- [x] **T8: FE tipos + hook (`survey`/`skip`)**
  - `frontend/src/types/evaluator.ts`: `Phase` += `"survey"`; `SURVEY_KEYS`,
    `SurveyKey`, `SurveyAnswers`.
  - `frontend/src/hooks/useEvaluatorFlow.ts`: estado `surveyAnswers` +
    `setSurveyAnswer`; `submit()` éxito → `setPhase("survey")` (reset answers),
    sin mover el bloque 409/error; `submitSurvey()` (POST best-effort → siempre
    `submitted` + count + toast) y `skipSurvey()` (→ `submitted` + count + toast);
    `again()` resetea `surveyAnswers`. Mover el incremento de count + toast
    "gracias" de `submit()` al paso `submitted`. Exponer en `state`/`actions`.
  - Acceptance: el flujo tipa; `submit` ya no transiciona directo a `submitted`.
  - Verify: `npx tsc --noEmit`.
  - Files: `frontend/src/types/evaluator.ts`, `frontend/src/hooks/useEvaluatorFlow.ts`.

- [x] **T9: FE pantalla `SurveyForm` + render por fase (nudge)**
  - En `frontend/src/pages/EvaluatorApp.tsx`: subcomponente inline `SurveyForm`
    (eyebrow "Último paso", título, lead, hilera I–V + contador "N de 5", 5
    `textarea` con auto-focus en el primero, CTA accent "Enviar y terminar", link
    discreto "Prefiero no responder"). Botones con primitive `Button` +
    `type="button"`; textarea con el patrón editorial ya usado en el evaluador.
    Render `{phase === "survey" && pair && <SurveyForm .../>}` **antes** del
    bloque `phase === "submitted"`. Cablear `actions.submitSurvey/skipSurvey/
    setSurveyAnswer` + `state.surveyAnswers`.
  - Acceptance: tras enviar la rúbrica aparece la encuesta; "Enviar y terminar" y
    "Prefiero no responder" llevan a `ThankYou`; el contador se llena al escribir.
  - Verify: `npx tsc --noEmit` + smoke visual.
  - Files: `frontend/src/pages/EvaluatorApp.tsx`.

- [x] **T10: i18n es/en**
  - `frontend/src/locales/{es,en}.json`: bloque `evaluator.survey` (`eyebrow`,
    `title`, `lead`, `progress` con `{n}`, `q1`..`q5`, `placeholder`, `cta`,
    `skip`, toast de error suave). Sin texto hardcodeado en `SurveyForm`.
  - Acceptance: `t("evaluator.survey.*")` resuelve en ambos idiomas; no quedan
    strings literales user-facing.
  - Verify: `npx tsc --noEmit`; revisar en runtime es/en.
  - Files: `frontend/src/locales/es.json`, `frontend/src/locales/en.json`.

- [~] **T11: Verificación final + smoke**
  - Backend: `pytest tests/unit/ -q` + `ruff check`/`format` limpios + round-trip
    de migración. FE: `npx tsc --noEmit` + `npm run build`.
  - Smoke manual: generar par → puntuar → encuesta (responder algunas / vacío /
    saltar) → verificar filas en `pair_survey_responses` (consulta read-only) →
    `ThankYou` → `Farewell`. Confirmar `/requerimiento` intacto.
  - Acceptance: todos los criterios de éxito del spec cumplidos.
  - Verify: gates verdes + checklist de smoke.
  - Files: — (solo verificación).

---

## Cierre

- Un solo commit final con spec + plan + tasks + código (convención SDD del repo).
- Conventional Commit `feat(evaluator): ...`, **sin `Co-Authored-By`**, author
  `Luciano Capretti <lucho.capretti@gmail.com>`.
- `git push` + abrir PR contra `main` referenciando este spec.
- Carry-over: si en IMPLEMENT aparece algo que deba diferirse (p.ej. exponer las
  respuestas en el admin de pares), anotarlo en `docs/process/carry-over.md`.

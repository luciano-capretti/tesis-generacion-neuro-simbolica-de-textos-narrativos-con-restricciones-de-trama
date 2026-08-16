# Spec: Encuesta post-evaluación en el evaluador público

## Objetivo

Insertar una **pantalla intermedia de encuesta** en el flujo del evaluador
público (`/`, `EvaluatorApp`): después de que el evaluador humano puntúa la
rúbrica (5 dimensiones) del par de cuentos y la envía, aparece una pantalla
breve con **5 preguntas de texto libre** (un `textarea` por pregunta), cuyas
respuestas se **guardan en la base**, y **recién después** se muestran las
pantallas de agradecimiento (`ThankYou` → `Farewell`) que ya existen.

El propósito de tesis es capturar feedback cualitativo del evaluador (por qué
prefirió un cuento, qué notó, etc.) que complemente las puntuaciones
cuantitativas de la rúbrica.

### User stories / criterios de aceptación (alto nivel)

1. Como evaluador del piloto, después de enviar mis puntuaciones veo una
   pantalla con 5 preguntas, cada una con un campo de texto para responder.
2. Puedo **dejar respuestas vacías** y avanzar igual (todas opcionales).
3. Al continuar, mis respuestas se guardan en la base asociadas a **mi
   evaluación de ese par**, y luego veo la pantalla de agradecimiento de
   siempre.
4. Si no guardo la encuesta (cierro/recargo), **mi evaluación de rúbrica sigue
   siendo válida** — la encuesta es un guardado independiente y opcional.
5. Todo el texto user-facing está en i18n (es/en).

### Decisiones ya tomadas con el usuario (SPECIFY)

- **Formato**: 5 preguntas, **un `textarea` por pregunta** → 5 respuestas
  separadas. Las preguntas son placeholders "por ahora" (las redacto yo, se
  pueden cambiar después sin tocar el schema).
- **Obligatoriedad**: **todas opcionales**. Se puede avanzar con todo vacío.
- **Persistencia**: los scores se guardan **como hoy** (POST de evaluación sin
  cambios; el par queda evaluado). La encuesta es un **segundo guardado
  independiente** vía endpoint propio; si se pierde, la evaluación es válida.
- **Alcance**: **solo evaluador público**. `/requerimiento` queda intacto.

## Stack

- **Frontend**: React 18 + TS + Vite (SPA). State machine del flujo en
  `frontend/src/hooks/useEvaluatorFlow.ts` (tipo `Phase` en
  `frontend/src/types/evaluator.ts`). Render por fase en
  `frontend/src/pages/EvaluatorApp.tsx` (subcomponentes inline, cf. CO-17).
  Mutations TanStack Query en `frontend/src/api/mutations/evaluator.ts`; cliente
  HTTP en `frontend/src/lib/api.legacy.ts`. i18n con `react-i18next`
  (`frontend/src/locales/{es,en}.json`). Botones: primitive `Button`; campos:
  primitive `Textarea`/`Field` (a confirmar en PLAN).
- **Backend**: FastAPI + SQLAlchemy + PostgreSQL. Router público sin auth en
  `src/api/routers/evaluator_public.py` (persistencia con `user_id=NULL`).
  Schemas Pydantic en `src/domains/evaluation/schemas.py`. Servicio de
  persistencia en `src/domains/stories/services/story/pairs.py`
  (`submit_pair_evaluation`). Modelos en
  `src/core/db/models/pairing_models.py` (`StoryPair`, `PairEvaluation`,
  `PairDimensionScore`).
- **DB / migraciones**: Alembic en `alembic/versions/`, naming
  `YYYYMMDD_NNNN_<slug>.py`, encadenadas por `down_revision`.

## Comandos

```bash
# Backend (en docker; ver memoria workflow_docker_verify para el override dev)
docker compose exec web pytest tests/unit/ -v
docker compose exec web ruff check . && docker compose exec web ruff format .
docker compose exec -e PYTHONPATH=/app web python -m py_compile <archivo.py>
# Migración: aplicar y verificar round-trip
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -1 && docker compose exec web alembic upgrade head

# Frontend
cd frontend && npx tsc --noEmit       # gate de tipos
cd frontend && npm run build          # build de prod
cd frontend && npx vitest run         # unit/component tests si aplica
```

## Estructura del proyecto (propuesta — se detalla en PLAN)

```
src/
  core/db/models/pairing_models.py     # + modelo PairSurveyResponse (o similar)
  domains/evaluation/schemas.py        # + PublicPairSurveyIn (5 campos opcionales)
  domains/stories/services/story/pairs.py  # + submit_pair_survey(...)
  api/routers/evaluator_public.py      # + POST /pairs/{id}/survey
alembic/versions/
  YYYYMMDD_NNNN_create_pair_survey...  # NUEVA migración (tabla survey)
frontend/src/
  types/evaluator.ts                   # Phase + "survey"
  hooks/useEvaluatorFlow.ts            # fase survey + acción submitSurvey/skip
  pages/EvaluatorApp.tsx               # + subcomponente SurveyForm + render de fase
  api/mutations/evaluator.ts           # + useSubmitPublicPairSurvey
  lib/api.legacy.ts                    # + postPublicPairSurvey
  locales/{es,en}.json                 # + claves survey.* (5 preguntas + UI)
```

## Estilo de código

- Componentes funcionales, props tipadas con `interface`; `cn()` desde `@/lib/cn`.
- **Nunca `<button>` nativo**: usar el primitive `Button` con `type="button"`.
- Campos de texto: usar el primitive de textarea del repo (no `<textarea>`
  crudo) — confirmar cuál en PLAN.
- Texto user-facing siempre con `t()` (claves en `es` + `en`).
- Schemas Pydantic: longitudes con `Field(max_length=...)`; reusar el patrón de
  `PublicPairEvalIn`.
- Comentarios solo cuando el **porqué** no es obvio.
- El render de la encuesta sigue el patrón **inline** de los demás subcomponentes
  de `EvaluatorApp.tsx` (`ThankYou`, `Farewell`) por consistencia (CO-17 difiere
  la extracción de todos juntos).

## Estrategia de testing

- **Backend**: test unitario del nuevo servicio + endpoint en
  `tests/unit/stories/` o `tests/unit/evaluation/` (DB ephemeral, AsyncClient
  ASGI): guardar encuesta para una evaluación existente; respuestas vacías; par
  inexistente / sin evaluación previa (cómo responde). Round-trip de migración.
- **Frontend**: gate `npx tsc --noEmit` + `npm run build`. Si hay tests de
  componente del flujo, agregar/ajustar; si no, verificación manual.
- **Verificación manual (smoke)**: generar par → puntuar → ver encuesta →
  responder (y caso vacío) → confirmar persistencia en DB → ver ThankYou.

## Límites

- **Siempre:**
  - El POST de evaluación de scores (`/pairs/{id}/evaluation`) **no cambia**: el
    par queda evaluado igual que hoy; la encuesta es independiente.
  - Respuesta del endpoint del evaluador **blindada** (no leak de mode/preset/
    judge), consistente con el resto del router público.
  - i18n completo (es/en) de las 5 preguntas y la UI de la pantalla.
  - `tsc --noEmit` limpio y `ruff` limpio sobre lo tocado antes de commitear.
  - Migración con `upgrade`/`downgrade` reversible (round-trip verificado).
- **Preguntar primero:**
  - Cambiar el texto/cantidad de preguntas respecto de los placeholders.
  - Hacer la encuesta obligatoria o agregar validación de longitud mínima.
  - Tocar el flujo de `/requerimiento` o de scores existente.
- **Nunca:**
  - Romper el flujo actual (scores → ThankYou → Farewell) ni el caso 409
    (ya evaluado).
  - Tirar/alterar datos existentes de `pair_evaluations` /
    `pair_dimension_scores`.
  - `<button>`/`<textarea>` nativos donde existe primitive.
  - Tocar backend de auth/admin u otros dominios.

## Criterios de éxito

1. Tras enviar la rúbrica en el evaluador público aparece una pantalla con 5
   preguntas, cada una con su `textarea`, todas opcionales.
2. Al continuar (con o sin respuestas) se guarda en DB lo respondido y luego se
   muestra `ThankYou`; con todo vacío también avanza (se guarda vacío o no se
   guarda, según se defina en PLAN).
3. Existe una tabla nueva en DB que asocia las respuestas a la evaluación del
   par; la migración corre `upgrade`/`downgrade` limpio.
4. El POST de scores y las pantallas de agradecimiento/farewell siguen
   funcionando idénticos (incluido el caso 409).
5. `npx tsc --noEmit`, `npm run build`, `ruff check` y el suite de tests pasan.
6. `/requerimiento` sin cambios.

## Preguntas abiertas (a resolver en PLAN)

1. **Shape de almacenamiento**: ¿tabla normalizada `pair_survey_responses` (una
   fila por (evaluación, pregunta) — consistente con `pair_dimension_scores`), o
   una fila única con 5 columnas de texto, o JSONB? Propuesta inicial:
   normalizada con `question_key` + `answer_text`, alineada con la preferencia
   del repo (memoria `feedback_no_field_loss`). Decidir si se guardan las 5
   filas siempre (con `answer_text` nullable) o solo las respondidas.
2. **Identificación de la pregunta**: `question_key` estable (ej. `q1`..`q5`) con
   el texto en i18n del FE. ¿Guardar además el texto mostrado y/o un
   `survey_version` para análisis si las preguntas cambian? (Propuesta: solo
   `question_key` para el piloto; anotar versión como mejora futura.)
3. **Cómo asociar al endpoint**: el survey llega por `pair_id`; el backend
   busca la `PairEvaluation` de ese par (UNIQUE por `pair_id`) y cuelga las
   respuestas. ¿Qué hacer si no existe evaluación previa (orden inesperado) o
   si ya hay encuesta cargada (idempotencia/upsert)?
4. **Skip explícito**: hoy quedó "todas opcionales" sin botón de saltar. ¿El CTA
   es solo "Continuar", o conviene un secundario "Saltar"? (Funcionalmente
   equivalentes; decisión de copy/UX.)
```
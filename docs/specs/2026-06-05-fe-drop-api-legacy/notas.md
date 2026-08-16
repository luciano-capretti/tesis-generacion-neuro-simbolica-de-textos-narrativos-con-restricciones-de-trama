# Notas de implementación

Decisiones tomadas durante la implementación que no estaban en el plan/spec o
que lo refinan. Una entrada por decisión, en orden cronológico grueso.

## Sync endpoint `POST /api/story` (T3.0)

Se **tipa con `response_model` y se deja** el endpoint síncrono (no se migra a
jobs ni se reescriben los 7 e2e que lo usan). El flujo de jobs ya existe en
paralelo (`/api/story/jobs`); el front usa jobs, pero el endpoint sync queda
tipado para no romper la red de seguridad e2e.

## Convención `response_model` por annotation de retorno

En vez de `@router.post(..., response_model=Xxx)` se usa la **annotation de
retorno** (`-> XxxResponse`) + `Schema.model_validate(...)` en el cuerpo. Más
legible, falla en mypy si el cuerpo no matchea, y evita el doble-source-of-truth
del decorador. Aplicado en auth/stories/admin.

## Blobs crudos como `dict[str, Any]`

`request_json`, `response_json`, `comparison_payload`, `payload`,
`payload_overrides` se tipan como `dict` (no schema estricto): son blobs
persistidos histórica/parcialmente que no validan contra los schemas nuevos.
Tiparlos estricto rompería con datos viejos (500 en runtime).

## Canario mypy admin (PR-4)

`src/domains/admin` ya estaba bajo `strict` en `mypy.ini` al tocarlo; el
carry-over de expandir el canario quedó cerrado de facto.

## PR-5 — pase de request-types (`StoryRequestPayload` → `StoryRequest`)

Los builders de Requerimiento/Evaluadores devolvían un `StoryRequestPayload`
mantenido a mano. Se migran al `StoryRequest` generado desde OpenAPI:

- El form (zod `storyRequestSchema`) deja `mode`/`generationMethod`/
  `strategyBase` como `z.string()` **a propósito** (un `z.enum` haría divergir
  `z.input` de `z.output` y rompería el typing de `zodResolver` vs `useForm<T>`).
  El wire los estrecha a enums, así que el builder **castea al boundary**
  (`as StoryRequest["mode"]`, etc.). Es honesto: la UI sólo ofrece opciones
  válidas y el BE valida.
- `num_candidates` es **requerido** en el tipo generado (tiene default en el
  Pydantic pero openapi-typescript lo marca required). Los builders fijan
  `num_candidates: 1`, que es wire-equivalente a omitirlo (default del BE = 1).
- `CharacterGender` se define como `"m" | "f"` (subset que usa la UI), no como
  el `"m" | "f" | "x"` del wire: los forms (`z.enum(["m","f"])`) sólo producen
  m/f y derivar el tipo ancho rompía la asignación form↔builder.

## PR-5 — draft del último pedido (`loadLastStoryRequest`)

`loadLastStoryRequest` ahora valida con el schema zod ya preparado
(`@/schemas/last-story-request`, antes "listo pero sin consumer") en vez de un
`JSON.parse(...) as StoryRequestPayload`. Beneficios: valida el draft, migra
estrategias removidas (`parallel` → `round_robin`) y un draft corrupto cae a
null (form limpio) en lugar de romper el render. Se ajustó el sub-schema
`characterAttributes` para espejar `CharacterWithAttributes` (los consumers leen
`ca.attributes.*` tipado) y `characters` pasó a opcional.

`saveLastStoryRequest` acepta `StoryRequest | LastStoryRequest`: sólo serializa
a `sessionStorage`, y `StoryRequest` no es estrictamente asignable a
`LastStoryRequest` (su `source` incluye `evaluator_public`).

## PR-5 — relocalización de tipos FE-only

Salieron del legacy a módulos dedicados:

| Símbolo | Nuevo hogar |
|---|---|
| `StoryMark` / `StoryMarkColor` / `StoryBodyAux` | `@/types/story-marks` |
| `RUBRIC_KEYS` / `SURVEY_KEYS` / `RubricKey` / `SurveyKey` / `SurveyAnswers` | `@/types/evaluator` (canónico) |
| `EvaluacionLocationState` | `@/hooks/useDelayedEvalNavigation` (co-locado) |
| `save/load/getLastStorySource` + `StoryRequestSource` | `@/lib/storyRequestStorage` |
| `EvaluatorTiming` (legacy, muerto) | borrado (ya había alias generado) |

## PR-5 — anti-regresión

Regla eslint `no-restricted-imports` contra `**/lib/api*` (+ `@/lib/api`). Un
import de `@/lib/api` dispara error de lint con mensaje que apunta a
`@/api/client` / `@/api/queries|mutations` / `@/types/api`.

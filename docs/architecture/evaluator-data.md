# Evaluator-public — Qué se guarda en DB (y qué se pregunta)

Documento de referencia de **todos los datos que se persisten** cuando un
evaluador anónimo usa el flujo público (`/api/public/...`). Cubre los tres
momentos del flujo: **generar** el par, **puntuar** la rúbrica y **comentar**
(encuesta). Incluye las preguntas exactas que se le hacen al evaluador.

> Para el detalle de los **prompts** que se le mandan al LLM en la generación
> (system + user, instanciados), ver
> [`../prompts/prompts-evaluador-publico.md`](../prompts/prompts-evaluador-publico.md).

Trazabilidad en código:

- Router: `src/api/routers/evaluator_public.py`
- Generación del par: `src/domains/stories/services/story/pairs.py::generate_evaluator_pair`
- Envío de puntajes: `src/domains/stories/services/story/pairs.py::submit_pair_evaluation`
- Envío de la encuesta: `src/domains/stories/services/story/pairs.py::submit_pair_survey`
- Balanceo / reserva: `src/domains/stories/services/story/balancing.py`
- Modelos ORM: `src/core/db/models/{story_models,pairing_models,evaluator_balance_models,admin_models}.py`
- Middleware de audit: `src/api/middleware/audit.py`

---

## Resumen del flujo

```
┌─ Momento 0 · Landing: reserva balanceada ─────────────────────┐
│   GET /api/public/presets/next                                 │
│   └─→ evaluator_preset_reservations (terna con TTL)            │
└─────────────────────────────────────────────────────────────────┘

┌─ Momento 1 · Generar el par ──────────────────────────────────┐
│   POST /api/public/pairs                                        │
│   ├─→ story_generations          (cuento A, source=evaluator_public)
│   ├─→ story_generations          (cuento B)                    │
│   ├─→ story_generation_prompts   (prompts A: system+user+raw)  │
│   ├─→ story_generation_prompts   (prompts B)                   │
│   ├─→ story_pairs                (vincula A+B; modos reales)    │
│   └─→ api_request_audit          (middleware)                  │
│   Total: 5 filas nuevas + 1 audit   (sin juez ni features)     │
└─────────────────────────────────────────────────────────────────┘

┌─ Momento 2 · Puntuar (rúbrica) ───────────────────────────────┐
│   POST /api/public/pairs/{id}/evaluation                        │
│   ├─→ pair_evaluations           (1 por par, UNIQUE)           │
│   ├─→ pair_dimension_scores      (10 filas = 5 dims × 2 lados) │
│   ├─→ story_pairs.is_evaluated = true                          │
│   └─→ api_request_audit          (middleware)                  │
│   Total: 11 filas nuevas + 1 actualizada + 1 audit            │
└─────────────────────────────────────────────────────────────────┘

┌─ Momento 3 · Comentar (encuesta) ─────────────────────────────┐
│   POST /api/public/pairs/{id}/survey                            │
│   ├─→ pair_surveys               (1 por evaluación; opcional)  │
│   └─→ api_request_audit          (middleware)                  │
│   Total: 1 fila nueva/actualizada (o 0 si todo vacío) + 1 audit│
└─────────────────────────────────────────────────────────────────┘
```

**Tamaño aproximado por par + evaluación + encuesta completos**: ~25–35 KB.

---

## Momento 0 — landing: reserva balanceada (`GET /api/public/presets/next`)

Al entrar a la landing, el FE pide una **reserva** de la terna `(preset_id,
pair_type, generation_model)` que se le asignará al evaluador. La selección:

- Corre bajo un **advisory lock de Postgres** (`pg_advisory_xact_lock`) que
  serializa solo la sección crítica (conteos + insert de la reserva) y se libera
  al commitear — **nunca** envuelve la generación LLM. Evita que dos requests
  concurrentes reciban la misma terna.
- Es un **balanceo ponderado** por dimensión independiente (preset / pair_type /
  modelo): elige la opción con mayor déficit `objetivo − actual` (tie-break
  random). El conteo suma `story_pairs` committeados **+ reservas abiertas**
  (`consumed_at IS NULL AND expires_at > now()`). La distribución objetivo sale
  de `evaluator_balance_config` (default uniforme).

La reserva se inserta en `evaluator_preset_reservations` con `expires_at = now +
TTL` (`EVALUATOR_RESERVATION_TTL_MINUTES`, default 15). Al generar el par
(Momento 1) el FE manda el `reservation_id`: si sigue abierta, fija la terna y se
marca `consumed_at` + `pair_id`; si venció/ausente, fallback al sorteo on-the-fly.

La distribución objetivo se edita en caliente desde el panel admin
**`/admin/evaluator-balance`** (`GET/PUT /api/admin/evaluator/balance`).

### Tabla · `evaluator_preset_reservations` (`evaluator_balance_models.py`)

| Columna | Tipo | Null | Valor |
|---|---|:--:|---|
| `id` | UUID PK | no | Generado |
| `preset_id` | String(64) | no | Preset reservado |
| `pair_type` | enum `pair_type` | no | `0v3` / `0v4` / `3v4` |
| `generation_model` | String(120) | no | Modelo sorteado para el par |
| `client_fingerprint` | Text | sí | Huella del cliente (opcional) |
| `created_at` | timestamptz | no | `now()` |
| `expires_at` | timestamptz | no | `created_at + TTL` |
| `consumed_at` | timestamptz | sí | NULL mientras está abierta; se setea al generar el par |
| `pair_id` | UUID FK → story_pairs | sí | Se linkea al crear el par |

### Tabla · `evaluator_balance_config` (singleton `id = 1`)

| Columna | Tipo | Valor |
|---|---|---|
| `id` | SmallInt PK | Siempre `1` (CHECK) |
| `presets_target_json` | JSONB | `{preset_id: pct}` objetivo por preset (NULL = uniforme) |
| `pair_types_target_json` | JSONB | `{pair_type: pct}` objetivo por tipo de par |
| `models_target_json` | JSONB | `{model: pct}` objetivo por modelo |
| `updated_by` | UUID FK → users | Quién editó (NULL = sistema) |
| `updated_at` | timestamptz | `now()` on update |

---

## Momento 1 — `POST /api/public/pairs` (generación)

Genera dos cuentos en paralelo con **dos modos distintos** (`0v3`, `0v4` o `3v4`,
sorteado al azar). El **modelo generador se sortea 50/50** por par entre los dos
del pool (`settings.evaluator_public_model_pool` — un modelo OpenAI y uno Gemini;
prod: `gpt-5.5` / `gemini-3.5-flash`); el **mismo modelo genera ambos cuentos**,
para que la comparación cross-modo solo varíe el modo.

Persiste **5 filas nuevas** (2 `story_generations` + 2 `story_generation_prompts`
+ 1 `story_pairs`) + 1 fila de audit.

> **El juez LaaJ y la extracción de features NO corren en este flujo.** Se corren
> **a posteriori** sobre los `story_generations` ya guardados (ver sección
> "Juez LaaJ"). En runtime, el flujo público **no** escribe `judge_evaluations`,
> `judge_dimension_scores` ni `story_features`.

### Tabla 1 · `story_generations` (×2, una por cuento) — `story_models.py`

| Columna | Tipo | Null | Valor en evaluator-public |
|---|---|:--:|---|
| `id` | UUID PK | no | Generado |
| `user_id` | UUID FK → users | sí | **NULL** (anónimo, público) |
| `run_id` | String(220) UNIQUE | no | `YYYYMMDD-HHMMSS-{slug-trama}-{a\|b}-m{modo}-{token8}` |
| `request_json` | JSONB | no | Dump del `StoryRequest`: `plot`, `genre`, `arc`, `mode`, `source`, `temperature`, `max_tokens`, y según modo `interleaving_aois`/`interleaving_strategy`/`generation_method` + `characters` (mode 3: `character_descriptions`; mode 4: `character_attributes`) |
| `llm_response_json` | JSONB | no | Resultado normalizado del LLM (texto, modelo, `finish_reason`, usage, latencia). Liviano: los blobs pesados van a `story_generation_prompts` |
| `story_text` | Text | sí | El cuento completo en texto plano (~3–4k chars) |
| `prompt_tokens` / `completion_tokens` / `total_tokens` | Integer | sí | Contadores de uso del LLM |
| `finish_reason` | String(32) | sí | `stop`, `length`, etc. |
| `plot_schema_json` | JSONB | sí | Plot Schema estructurado (modos 3/4 lo producen; mode 0 → NULL) |
| `mode_id` | enum `story_mode` | sí | `0`, `3` o `4` — **modo real, no se expone al cliente** |
| `generation_model` | String(120) | sí | Modelo sorteado 50/50 (igual en ambos cuentos del par) |
| `temperature` | Numeric(5,4) | sí | Temperatura efectiva, del preset (`0.6666` / `1.3333`) — promovida a columna para filtrar sin parsear el JSON |
| `source` | enum `story_source` | sí | `evaluator_public` |
| `is_favorite` | Bool | no | `false` |
| `comparison_payload` | JSONB | sí | NULL (no se usa en público) |
| `created_at` / `updated_at` | timestamptz | no | `now()` |
| `deleted_at` | timestamptz | sí | NULL (soft-delete) |

### Tabla 2 · `story_generation_prompts` (×2, satélite 1:1) — `story_models.py`

Guarda el **prompt exacto** que se mandó al LLM + la respuesta cruda del provider.
Vive aparte de `story_generations` porque son blobs pesados de auditoría que se
consultan rara vez.

| Columna | Tipo | Null | Valor |
|---|---|:--:|---|
| `id` | UUID PK | no | Generado |
| `story_generation_id` | UUID FK → story_generations | no | **UNIQUE** (1:1), `ON DELETE CASCADE` |
| `system_prompt` | Text | sí | SYSTEM completo enviado al LLM |
| `user_prompt` | Text | sí | USER ya ensamblado (rules/context/structure/task/…) |
| `generation_method` | String(32) | sí | modos 3/4: `aoi_directo`; **NULL en mode 0** |
| `interleaving_strategy` | String(32) | sí | modos 3/4: `round_robin` / `random`; NULL en mode 0 |
| `llm_raw_response_json` | JSONB | sí | `model_dump()` del SDK del provider (usage detallado, ids, system_fingerprint, safety ratings…) |
| `created_at` | timestamptz | no | `now()` |
| `deleted_at` | timestamptz | sí | NULL |

### Tabla 3 · `story_pairs` (×1) — `pairing_models.py`

Vincula los dos cuentos como un par evaluable. Su `id` es el `pair_id` que ve el
cliente público.

| Columna | Tipo | Null | Valor |
|---|---|:--:|---|
| `id` | UUID PK | no | Generado — es el `pair_id` del cliente |
| `preset_id` | String(64) | no | ej. `exp_t1_03` |
| `pair_type` | enum `pair_type` | no | `0v3` / `0v4` / `3v4` |
| `story_a_id` | UUID FK → story_generations | sí | Cuento A (`ON DELETE SET NULL`) |
| `story_b_id` | UUID FK → story_generations | sí | Cuento B (`ON DELETE SET NULL`) |
| `a_mode` | String(8) | no | Modo real de A — **server-side, no público** |
| `b_mode` | String(8) | no | Modo real de B — **server-side, no público** |
| `generation_model` | String(120) | sí | Modelo del par (uno solo para ambos lados). Denormalizado acá para que el balanceo consulte la dimensión modelo sin JOIN |
| `plot_override` | Text | sí | Trama editada por el evaluador en el pliego (NULL si dejó el preset) |
| `characters_override_json` | JSONB | sí | Personajes editados (NULL si dejó el preset). El `@property payload_overrides` reconstruye el shape legacy `{plot_override, characters_override}` |
| `client_fingerprint` | Text | sí | Huella del header `x-client-fingerprint` al crear el par |
| `is_evaluated` | Bool | no | `false` al crear; pasa a `true` al insertar la fila en `pair_evaluations` |
| `created_at` | timestamptz | no | `now()` |

> **Aleatorización**: el orden A/B se mezcla al azar en `_modes_for_pair_type()`
> para que el evaluador no pueda inferir el modo por la posición del cuento.
>
> **Histórico**: hasta migration 0025 el par guardaba la eval del juez duplicada
> en columnas `judge_eval_a/judge_eval_b` (JSONB). Esas columnas **ya no existen**:
> la eval del juez se accede vía JOIN a `judge_evaluations` por `story_a_id/b_id`.

### Tabla 4 · `api_request_audit` (×1, middleware automático) — `admin_models.py`

| Columna | Tipo | Valor |
|---|---|---|
| `id` | UUID PK | Generado |
| `user_id` | UUID FK | NULL (anónimo) |
| `method` | String(16) | `POST` |
| `path` | String(512) | `/api/public/pairs` |
| `query_json` | JSONB | NULL o querystring |
| `body_json` | JSONB | Body sanitizado (`{preset_id, reservation_id, plot_override, characters_override}`); passwords/tokens → `"***"` |
| `status_code` | Integer | `200` (o error) |
| `duration_ms` | Integer | Latencia total (~30–60s por las 2 generaciones en paralelo) |
| `client_ip` | String(64) | IP del cliente |
| `request_id` | String(64) | ID de correlación |
| `created_at` | timestamptz | `now()` |

---

## Momento 2 — `POST /api/public/pairs/{pair_id}/evaluation` (puntajes)

El evaluador completa las **5 rúbricas × 2 cuentos = 10 valores** (enteros
`SCORE_MIN..SCORE_MAX` = **1..10**) y los envía. UNIQUE por `pair_id`: solo se
permite **una** evaluación por par.

> El rango `[1, 10]` está centralizado en `src/core/db/enums.py`
> (`JUDGE_SCORE_MIN`/`JUDGE_SCORE_MAX`, re-exportados como `SCORE_MIN`/`SCORE_MAX`
> en `evaluation/judge_dimensions.py`). Lo consumen tanto los schemas pydantic de
> la API como el `CHECK` a nivel DB.

Persiste **1 fila en `pair_evaluations`** + **10 filas en `pair_dimension_scores`**,
**actualiza** `story_pairs.is_evaluated = true` y **1 fila de audit**.

### Tabla 5 · `pair_evaluations` (×1, UNIQUE por pair_id) — `pairing_models.py`

| Columna | Tipo | Null | Valor |
|---|---|:--:|---|
| `id` | UUID PK | no | Generado |
| `pair_id` | UUID FK → story_pairs | no | **UNIQUE** (un eval por par), `ON DELETE CASCADE` |
| `submitted_at` | timestamptz | no | `now()` — ancla server-side confiable |
| `client_fingerprint` | Text | sí | Huella del header `x-client-fingerprint` (sanitizada, máx. 512) |
| `client_ip` | **INET** | sí | **PII**. IP del evaluador, server-side. **Nunca** se expone en respuestas públicas |
| `time_init_config` | timestamptz | sí | *Client-reported*: aparece la pantalla de config (Landing) |
| `time_finish_config` | timestamptz | sí | *Client-reported*: click en "Generar" |
| `time_init_readevaluate` | timestamptz | sí | *Client-reported*: aparecen los 2 cuentos (lectura + puntuación) |
| `time_finish_readevaluate` | timestamptz | sí | *Client-reported*: click en "Enviar" |

Los 4 timestamps son **telemetría best-effort**: el browser los captura con un
mismo reloj y los manda en el body del submit. Si faltan, quedan `NULL` y el
guardado de scores no se ve afectado. `submitted_at` queda como ancla server-side.

### Tabla 6 · `pair_dimension_scores` (×10 = 5 dims × 2 lados) — `pairing_models.py`

Los puntajes se guardan **normalizados** en filas relacionales (ya no como JSONB
`scores_a`/`scores_b`, dropeados en migration 0028).

| Columna | Tipo | Valor |
|---|---|---|
| `pair_evaluation_id` | UUID FK → pair_evaluations | PK compuesta · `ON DELETE CASCADE` |
| `side` | enum `pair_side` | PK compuesta · `A` o `B` |
| `dimension` | enum `judge_dimension` | PK compuesta · una de las 5 dimensiones |
| `score` | SmallInt | Entero **1–10** (`CHECK score BETWEEN 1 AND 10`) |

PK compuesta `(pair_evaluation_id, side, dimension)` → exactamente 10 filas por
evaluación.

#### Las 5 rúbricas (idénticas a las dimensiones del juez LaaJ)

| Clave (`judge_dimension`) | Qué mide |
|---|---|
| `sensicality` | ¿El cuento tiene sentido lógico/narrativo, sin contradicciones? |
| `novelty` | ¿Es original, no formulaico, sin clichés? |
| `pragmaticality` | ¿Fluye natural? ¿Las partes encajan entre sí? |
| `desarrollo_personajes` | ¿Los personajes tienen profundidad/arco? |
| `cierre_resolucion` | ¿Cierra bien? ¿Resuelve la trama? |

> **Alineación humano↔LaaJ:** humano y juez miden **las mismas 5 dimensiones** en
> la **misma escala entera 1–10**, lo que habilita correlación directa sin mapear
> rúbricas.

### Tabla 7 · `api_request_audit` (×1 adicional)

Igual que en el momento 1, con `path = /api/public/pairs/{uuid}/evaluation` y
`body_json = {scores_a, scores_b, timing}`.

---

## Momento 3 — `POST /api/public/pairs/{pair_id}/survey` (encuesta / comentarios)

Después de puntuar, el evaluador puede responder una **encuesta de 3 preguntas
abiertas**. Es **opcional y salteable**: en la UI el "Saltar" es un link discreto
(el diseño empuja a completarla, pero no obliga).

### Qué se le pregunta al evaluador

Las 3 preguntas (texto exacto del FE, `frontend/src/locales/es.json` →
`evaluator.survey`):

| Clave | Pregunta (es) | Columna DB |
|---|---|---|
| `liked` | **"¿Qué te gustó?"** | `pair_surveys.liked` |
| `disliked` | **"¿Qué no te gustó?"** | `pair_surveys.disliked` |
| `comments` | **"Comentarios"** | `pair_surveys.comments` |

Encabezado de la pantalla: eyebrow "Último paso", título "Una última cosa antes de
terminar", bajada "Tres preguntas rápidas sobre tu experiencia. Nos ayudan a
mejorar la herramienta." Placeholder de cada campo: "Escribí lo que se te
ocurra…". CTA "Enviar y terminar" / link "Saltar".

### Comportamiento de guardado

- Las 3 respuestas son **opcionales** (cada una `str | None`, máx. **4000 chars**,
  `CHECK` a nivel DB). El schema de entrada es `PublicPairSurveyIn`.
- **Requiere evaluación previa**: si el par no fue puntuado (`pair_evaluations`
  inexistente), el POST devuelve **404**. La encuesta cuelga de la evaluación, no
  del par directamente.
- **Idempotente (upsert)**: reenviar reemplaza las respuestas. Si las 3 quedan
  **vacías**, la fila se **borra** (o no se crea) — no se persiste una encuesta vacía.
- `survey_version` queda registrado para trazabilidad si en el futuro cambian las
  preguntas.

### Tabla 8 · `pair_surveys` (×1, 1:1 con la evaluación) — `pairing_models.py`

| Columna | Tipo | Null | Valor |
|---|---|:--:|---|
| `pair_evaluation_id` | UUID FK → pair_evaluations | no | **PK** (1:1), `ON DELETE CASCADE` |
| `liked` | Text | sí | Respuesta a "¿Qué te gustó?" (≤ 4000) |
| `disliked` | Text | sí | Respuesta a "¿Qué no te gustó?" (≤ 4000) |
| `comments` | Text | sí | Respuesta a "Comentarios" (≤ 4000) |
| `survey_version` | SmallInt | no | Versión del set de preguntas (default `1`) |
| `created_at` | timestamptz | no | `now()` |

### Tabla 9 · `api_request_audit` (×1 adicional)

Igual que arriba, con `path = /api/public/pairs/{uuid}/survey` y
`body_json = {liked, disliked, comments}`.

---

## Juez LaaJ — se corre a posteriori (NO en runtime del flujo público)

El juez LLM (LaaJ, `gemini-3.1-pro-preview`) **no** corre cuando se genera el par.
Se aplica después sobre los `story_generations` ya guardados, escribiendo en sus
propias tablas (1:1 con la generación):

- **`judge_evaluations`** — una por `story_generation_id`: `run_id`, `source`,
  `mode_id`, `generation_model`, `judge_model`, `payload_json` (eval completa),
  `schema_version`.
- **`judge_dimension_scores`** — 5 filas por eval: `(judge_evaluation_id,
  dimension)` con `score` (SmallInt 1–10), `explanation` y
  `missing_for_excellence`.

Esto permite correr el juez con distintos modelos y las veces que haga falta sin
congelar nada en tiempo de generación, y comparar humano↔LaaJ en las mismas 5
dimensiones.

---

## Qué NO se guarda en runtime de este flujo

| Tabla | Por qué no |
|---|---|
| `judge_evaluations`, `judge_dimension_scores` | El juez corre a posteriori, no en la generación pública. |
| `story_features`, `corpus_features` | Features lingüísticas: se calculan offline con scripts. |
| `story_documents`, `story_revisions`, `story_annotations`, `llm_text_suggestions` | Solo el flujo del taller (usuarios logueados editando). |
| `human_evaluation_records` | Evaluación humana single-story (otro flujo). |
| `story_jobs` | Cola de generación async; este flujo es síncrono. |
| `users`, `sessions` | El evaluador público es anónimo. |

---

## Datos personales / privacidad

El flujo es **anónimo**: no se guarda usuario, email ni nombre. Lo único que liga
una evaluación a una persona:

1. **`client_ip`** — en `api_request_audit` (String, por request) y en
   `pair_evaluations` (columna **INET**, IP completa del evaluador al enviar
   scores). **Nunca** se expone en respuestas públicas. Útil para detectar
   abuso/bots y dedup del piloto.
2. **`client_fingerprint`** — en `story_pairs` (al crear el par) y en
   `pair_evaluations` (al puntuar). Huella estable por navegador (localStorage);
   no sustituye login, permite enlazar acciones del mismo browser.
3. **`is_evaluated`** en `story_pairs` — filtra abandonos (`false`) vs evaluados
   (`true`).
4. **Timestamps** (`created_at` / `submitted_at` + los 4 `time_*`
   client-reported) — reconstrucción temporal del comportamiento del evaluador.

Para privacidad estricta, considerar ofuscar `client_ip` (en `api_request_audit`
y `pair_evaluations`) o purgar esas filas tras N días.

---

## Consultas de inspección (psql)

Desde la raíz del repo `tesis/`:

### Último par + scores (pivot de `pair_dimension_scores`)

```bash
docker compose exec -T db psql -U tesis -d tesis -c "
SELECT sp.id AS pair_id, sp.preset_id, sp.pair_type, sp.a_mode, sp.b_mode,
       sp.generation_model, sp.is_evaluated,
       pds.side, pds.dimension, pds.score
FROM story_pairs sp
LEFT JOIN pair_evaluations pe ON pe.pair_id = sp.id
LEFT JOIN pair_dimension_scores pds ON pds.pair_evaluation_id = pe.id
WHERE sp.id = (SELECT id FROM story_pairs ORDER BY created_at DESC LIMIT 1)
ORDER BY pds.side, pds.dimension;"
```

### Prompts instanciados de los 2 lados del último par

```bash
docker compose exec -T db psql -U tesis -d tesis -c "
SELECT CASE WHEN sg.id = sp.story_a_id THEN 'A' ELSE 'B' END AS side,
       sg.mode_id, sgp.generation_method, sgp.interleaving_strategy,
       sgp.system_prompt, sgp.user_prompt
FROM story_pairs sp
JOIN story_generations sg ON sg.id IN (sp.story_a_id, sp.story_b_id)
JOIN story_generation_prompts sgp ON sgp.story_generation_id = sg.id
WHERE sp.id = (SELECT id FROM story_pairs ORDER BY created_at DESC LIMIT 1);"
```

### Encuesta del último par evaluado

```bash
docker compose exec -T db psql -U tesis -d tesis -c "
SELECT ps.liked, ps.disliked, ps.comments, ps.survey_version, ps.created_at
FROM story_pairs sp
JOIN pair_evaluations pe ON pe.pair_id = sp.id
JOIN pair_surveys ps ON ps.pair_evaluation_id = pe.id
ORDER BY sp.created_at DESC LIMIT 1;"
```

### Conteos totales

```bash
docker compose exec -T db psql -U tesis -d tesis -c "
SELECT 'story_pairs' AS tbl, count(*) FROM story_pairs
UNION ALL SELECT 'story_generations (evaluator_public)', count(*) FROM story_generations WHERE source='evaluator_public'
UNION ALL SELECT 'pair_evaluations', count(*) FROM pair_evaluations
UNION ALL SELECT 'pair_surveys', count(*) FROM pair_surveys;"
```

### Scores humanos en formato ancho (cuando haya volumen)

```bash
docker compose exec -T db psql -U tesis -d tesis -c "
SELECT sp.preset_id, sp.pair_type, sp.a_mode, sp.b_mode, pds.side,
       max(score) FILTER (WHERE dimension='sensicality')          AS sens,
       max(score) FILTER (WHERE dimension='novelty')              AS nov,
       max(score) FILTER (WHERE dimension='pragmaticality')       AS prag,
       max(score) FILTER (WHERE dimension='desarrollo_personajes') AS pers,
       max(score) FILTER (WHERE dimension='cierre_resolucion')    AS cierre
FROM story_pairs sp
JOIN pair_evaluations pe ON pe.pair_id = sp.id
JOIN pair_dimension_scores pds ON pds.pair_evaluation_id = pe.id
GROUP BY sp.id, sp.preset_id, sp.pair_type, sp.a_mode, sp.b_mode, pds.side, sp.created_at
ORDER BY sp.created_at DESC;"
```

### Humano vs LaaJ (requiere haber corrido el juez a posteriori)

```bash
docker compose exec -T db psql -U tesis -d tesis -c "
WITH hum AS (
  SELECT sp.id AS pair_id, pds.side, pds.dimension, pds.score AS hum_score,
         CASE WHEN pds.side='A' THEN sp.story_a_id ELSE sp.story_b_id END AS story_id
  FROM story_pairs sp
  JOIN pair_evaluations pe ON pe.pair_id = sp.id
  JOIN pair_dimension_scores pds ON pds.pair_evaluation_id = pe.id
)
SELECT hum.pair_id, hum.side, hum.dimension,
       hum.hum_score, jds.score AS laaj_score
FROM hum
JOIN judge_evaluations je ON je.story_generation_id = hum.story_id
JOIN judge_dimension_scores jds ON jds.judge_evaluation_id = je.id AND jds.dimension = hum.dimension
ORDER BY hum.pair_id, hum.side, hum.dimension;"
```

> Para correlación (Pearson por dimensión) usar `corr(hum_score, laaj_score)`
> sobre el resultado anterior agrupado por `dimension`. Sirve con ≥10 pares
> evaluados y juzgados; con 1–2 da NULL o ruido.

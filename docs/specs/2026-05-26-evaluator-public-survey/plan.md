# Plan: Encuesta post-evaluación en el evaluador público

> Implementación de [`./spec.md`](./spec.md). Inserta una fase `survey` entre el
> envío de la rúbrica y las pantallas de agradecimiento, con persistencia propia.

## Resolución de las preguntas abiertas del spec

1. **Shape**: tabla normalizada **`pair_survey_responses`** (1 fila por
   `(pair_evaluation, question_key)`), igual patrón que `pair_dimension_scores`.
   **Solo se persisten las respuestas no vacías** (sin filas vacías). Las que el
   usuario deja en blanco no generan fila.
2. **Identificación**: `question_key` estable (`q1`..`q5`, el texto vive en i18n)
   **+ columna `survey_version`** (SMALLINT, default 1) para poder cambiar las
   preguntas más adelante sin perder trazabilidad del análisis. Constante
   `SURVEY_VERSION = 1` en backend.
3. **Asociación / idempotencia**: el survey llega por `pair_id`; el backend
   busca la `PairEvaluation` de ese par (UNIQUE por `pair_id`). Si **no existe** →
   `404` ("evaluación no encontrada" — no debería pasar en el flujo normal porque
   los scores se acaban de guardar). Si **ya hay respuestas** → se **reemplazan**
   (delete + insert dentro de la misma transacción): re-submit idempotente.
4. **Skip + hack de diseño** (ver sección dedicada abajo): la encuesta sigue
   siendo opcional, pero el diseño empuja a completarla con *completion bias* +
   jerarquía visual. El "saltar" existe pero es un link discreto y deliberado, no
   un botón primario.

## Preguntas placeholder (generales, no por-cuento) — i18n `evaluator.survey.q{1..5}`

Redactadas en clave **general de la experiencia**, revisables después sin tocar
schema (el `question_key` es estable):

1. `q1` — ¿Qué tuviste más en cuenta para decidir tus puntuaciones?
2. `q2` — ¿Hubo algo que te resultó difícil de evaluar o ambiguo?
3. `q3` — En general, ¿qué hace que un cuento te parezca "bueno"?
4. `q4` — ¿Notaste algo que te gustó o te molestó del estilo de los cuentos?
5. `q5` — ¿Algún comentario libre sobre la experiencia de evaluar?

## Diseño del "nudge" de completado (pantalla `SurveyForm`)

Objetivo: maximizar respuestas **sin volverla obligatoria ni usar dark patterns**
(nada de countdowns falsos ni culpa). Palancas honestas:

- **Framing de cierre**: eyebrow "Último paso" + título que enmarca la encuesta
  como completar el aporte (no "encuesta opcional"). El usuario siente que está a
  un paso de terminar.
- **Completion bias visible**: una hilera de 5 marcas tipo folio (I–V, mismo
  lenguaje visual que `ThankYou`) + contador "**N de 5 respondidas**" que se
  llena a medida que cada `textarea` tiene texto no vacío. El vacío "incompleto"
  motiva a llenarlo (efecto Zeigarnik).
- **Auto-focus** en el primer `textarea` al montar (camino de menor resistencia).
- **CTA primario** accent grande: copy positivo de finalización
  ("Enviar y terminar ›"). Es el botón obvio.
- **Skip subordinado**: un link de texto chico y `text-ink-mute` debajo del CTA
  ("Prefiero no responder"), sin borde ni peso — requiere un gesto deliberado.
  Igual usa el primitive `Button variant="link"`/`editorial-ghost` (no `<a>`/
  `<button>` nativo).
- **Copy de bajo costo percibido**: "Dos minutos. Nos ayuda a interpretar tus
  puntuaciones." Sin obligar.

Boceto:

```
            ── ÚLTIMO PASO ──
        Una última cosa antes de terminar
   Dos minutos. Nos ayuda a interpretar tus puntuaciones.

   I · II · III · IV · V        (2 de 5 respondidas)

   01  ¿Qué tuviste más en cuenta…?
       [ textarea                              ]
   02  ¿Hubo algo difícil de evaluar…?
       [ textarea                              ]
   …  (q3, q4, q5)

            [  Enviar y terminar  ›  ]   ← accent, primario
              Prefiero no responder       ← link discreto, ink-mute
```

> El render es **inline** en `EvaluatorApp.tsx` (como `ThankYou`/`Farewell`),
> consistente con CO-17 (la extracción de todos los subcomponentes es un PR
> aparte). Reusa los tokens editoriales y el patrón de `textarea` ya usado en el
> evaluador (no el `ui/textarea` shadcn sin editorializar; ver audit B2). Se
> confirma el primitive exacto en IMPLEMENT.

## Backend

### Modelo — `src/core/db/models/pairing_models.py`

Nuevo `PairSurveyResponse` (después de `PairDimensionScore`):

```python
class PairSurveyResponse(Base):
    __tablename__ = "pair_survey_responses"
    pair_evaluation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("pair_evaluations.id", ondelete="CASCADE"),
        primary_key=True,
    )
    question_key: Mapped[str] = mapped_column(String(32), primary_key=True)
    answer_text: Mapped[str] = mapped_column(Text, nullable=False)
    survey_version: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="1")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
```

PK compuesta `(pair_evaluation_id, question_key)` → 1 respuesta por pregunta,
idempotencia natural, mismo patrón que `pair_dimension_scores`. Opcional: añadir
`relationship` `survey_responses` en `PairEvaluation` (cascade delete-orphan).

### Migración — `alembic/versions/20260526_0045_create_pair_survey_responses.py`

`down_revision = "20260526_0044"` (head actual). Schema-only (sin backfill):

```python
def upgrade() -> None:
    op.execute("""
        CREATE TABLE pair_survey_responses (
            pair_evaluation_id UUID NOT NULL
                REFERENCES pair_evaluations(id) ON DELETE CASCADE,
            question_key VARCHAR(32) NOT NULL,
            answer_text TEXT NOT NULL,
            survey_version SMALLINT NOT NULL DEFAULT 1,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            PRIMARY KEY (pair_evaluation_id, question_key),
            CONSTRAINT ck_pair_survey_answer_len CHECK (char_length(answer_text) <= 4000)
        )
    """)

def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS pair_survey_responses")
```

### Schema Pydantic — `src/domains/evaluation/schemas.py`

```python
_SurveyAnswer = Annotated[str, Field(max_length=4000)]

class PublicPairSurveyIn(BaseModel):
    """POST /api/public/pairs/{id}/survey — 5 respuestas opcionales de texto."""
    q1: _SurveyAnswer | None = None
    q2: _SurveyAnswer | None = None
    q3: _SurveyAnswer | None = None
    q4: _SurveyAnswer | None = None
    q5: _SurveyAnswer | None = None
```

`q{n}` como campos explícitos (type-safe, mypy-friendly). El servicio descarta
las vacías/`None`. Agregar a `__all__`.

### Servicio — `src/domains/stories/services/story/pairs.py`

```python
SURVEY_VERSION = 1

def submit_pair_survey(
    db: Session, *, pair_id: uuid.UUID, answers: dict[str, str],
    client_fingerprint: str | None = None,
) -> None:
    """Guarda/reemplaza las respuestas de encuesta de la evaluación del par.
    Solo persiste respuestas no vacías. Idempotente (reemplaza si ya hay)."""
    ev = db.scalar(select(PairEvaluation).where(PairEvaluation.pair_id == pair_id))
    if ev is None:
        raise HTTPException(status_code=404, detail="Evaluación no encontrada")
    # idempotencia: borrar respuestas previas de esta evaluación
    db.execute(delete(PairSurveyResponse).where(
        PairSurveyResponse.pair_evaluation_id == ev.id))
    for key, raw in answers.items():
        text = (raw or "").strip()
        if not text:
            continue
        db.add(PairSurveyResponse(
            pair_evaluation_id=ev.id, question_key=key,
            answer_text=text[:4000], survey_version=SURVEY_VERSION))
    db.commit()
```

(Si todas vienen vacías: borra previas y no inserta nada — válido, 200 OK.)

### Endpoint — `src/api/routers/evaluator_public.py`

Hermano de `submit_evaluation`, mismos rate limits de eval:

```python
@router.post("/pairs/{pair_id}/survey",
    dependencies=[Depends(rate_limit_dependency([_EVAL_RATE_MINUTE, _EVAL_RATE_DAY]))])
def submit_survey(pair_id: uuid.UUID, body: PublicPairSurveyIn,
                  request: Request, db: Session = Depends(get_db)) -> dict:
    client_fp = request.headers.get("x-client-fingerprint")
    submit_pair_survey(db, pair_id=pair_id,
                       answers=body.model_dump(exclude_none=True),
                       client_fingerprint=client_fp)
    return {"ok": True}
```

Importar `PublicPairSurveyIn` y `submit_pair_survey`.

## Frontend

### Tipos — `frontend/src/types/evaluator.ts`

- `Phase`: agregar `"survey"` → `"idle" | "generating" | "evaluating" | "submitting" | "survey" | "submitted"`.
- `export const SURVEY_KEYS = ["q1","q2","q3","q4","q5"] as const;`
- `export type SurveyKey = (typeof SURVEY_KEYS)[number];`
- `export type SurveyAnswers = Record<SurveyKey, string>;`

### Cliente HTTP — `frontend/src/lib/api.legacy.ts`

```ts
export function postPublicPairSurvey(
  pairId: string,
  body: Partial<Record<SurveyKey, string>>,
): Promise<{ ok: true }> {
  return fetchJson(`/api/public/pairs/${pairId}/survey`, {
    method: "POST",
    headers: publicEvaluatorFingerprintHeaders(),
    body: JSON.stringify(body),
  });
}
```

### Mutation — `frontend/src/api/mutations/evaluator.ts`

`useSubmitPublicPairSurvey` análogo a `useSubmitPublicPairEvaluation` (sin
invalidaciones críticas; opcional invalidar `qk.evaluator.pair`).

### Hook — `frontend/src/hooks/useEvaluatorFlow.ts`

- Estado nuevo: `surveyAnswers: SurveyAnswers` (init "" en las 5) + `setSurveyAnswer(key, value)`.
- `submit()`: tras el `await submitEval.mutateAsync(...)` **OK**, en vez de
  `setPhase("submitted")` + count + toast → **`setPhase("survey")`** y resetear
  `surveyAnswers`. El bloque 409/error queda **idéntico**. El `pair` se mantiene
  (se necesita `pair.pair_id` para el survey).
- `submitSurvey()` (async): POST survey con las respuestas no vacías; al terminar
  (éxito **o** error best-effort) → `setPhase("submitted")` + incrementar
  `evaluatedCount` + toast thanks. Si el POST falla, toast suave y **igual**
  avanza a `submitted` (la encuesta es opcional; no bloquea el agradecimiento).
- `skipSurvey()`: `setPhase("submitted")` + incrementar count + toast (sin POST).
- `again()`: además resetear `surveyAnswers`.
- Exponer en `actions`: `setSurveyAnswer`, `submitSurvey`, `skipSurvey`; en
  `state`: `surveyAnswers`.

> El incremento del contador + el toast "gracias" se mueven de `submit()` al paso
> `submitted` (survey/skip), para que ocurran una sola vez al final real del flujo
> — `ThankYou` se sigue viendo con el count correcto.

### Pantalla — `frontend/src/pages/EvaluatorApp.tsx`

- Nuevo subcomponente inline `SurveyForm({ answers, onChange, onSubmit, onSkip, submitting })` con el diseño del nudge (sección arriba). Botones con primitive `Button` + `type="button"`; textareas con el patrón editorial del evaluador.
- En el render por fase: agregar bloque `{phase === "survey" && pair && (<SurveyForm .../>)}` **antes** del bloque `phase === "submitted"`. Cablear `actions.submitSurvey` / `actions.skipSurvey` / `actions.setSurveyAnswer` / `state.surveyAnswers`.

### i18n — `frontend/src/locales/{es,en}.json`

Bloque `evaluator.survey`: `eyebrow`, `title`, `lead`, `progress` (con `{n}`),
`q1`..`q5`, `placeholder`, `cta`, `skip`, y toast de error suave si aplica.
Las 5 preguntas en es (placeholders de arriba) + traducción al en.

## Estrategia de testing

- **Backend** (`tests/unit/` — DB ephemeral, AsyncClient ASGI):
  - Guardar encuesta para una evaluación existente → filas correctas (solo no
    vacías), `survey_version=1`.
  - Todas vacías → 200, 0 filas.
  - Re-submit → reemplaza (idempotente).
  - `pair_id` sin `PairEvaluation` → 404.
  - El POST de scores existente sigue verde (no se tocó).
- **Migración**: `upgrade`/`downgrade` round-trip (el test genérico CO-10 cubre
  el ciclo; verificar que la tabla nueva entra/sale limpia).
- **Frontend**: `npx tsc --noEmit` + `npm run build` limpios; ajustar/crear test
  de componente del flujo si existe; smoke manual del recorrido completo.

## Orden de implementación

Secuencial; backend primero (testeable aislado), luego FE:

1. **Modelo** `PairSurveyResponse` + (opcional) relationship.
2. **Migración** 0045 (+ `alembic upgrade head`, round-trip).
3. **Schema** `PublicPairSurveyIn`.
4. **Servicio** `submit_pair_survey` + import.
5. **Endpoint** `POST /pairs/{id}/survey`.
6. **Tests backend** + ruff + pytest verdes.
7. **FE cliente** `postPublicPairSurvey` + **mutation** hook.
8. **FE tipos** (`Phase`, `SurveyAnswers`) + **hook** (`survey`/`skip`, mover
   count/toast).
9. **FE pantalla** `SurveyForm` + render por fase (el nudge).
10. **i18n** es/en.
11. **Verificación final**: `tsc` + `build` + `ruff` + `pytest` + smoke.

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Romper el flujo de scores o el caso 409 | `submit()` solo cambia su rama de éxito (→ `survey`); 409/error idénticos. Test del POST de scores sigue verde. |
| Perder el agradecimiento si falla el POST de survey | `submitSurvey` avanza a `submitted` aun en error (best-effort); el agradecimiento nunca se bloquea. |
| `pair` se pierde antes del survey | No se resetea `pair` al pasar a `survey`; recién `again()`/`skip` limpian. |
| El nudge cae en dark pattern | Solo *framing* + completion bias + jerarquía; sin countdowns/culpa; skip siempre disponible. |
| Migración no reversible | `downgrade` dropea la tabla; round-trip verificado. |
| i18n incompleto | Claves en es **y** en; gate de revisión en T10. |

## Verificación final

- `docker compose exec web pytest tests/unit/ -q` verde (incl. tests nuevos).
- `docker compose exec web ruff check .` + `ruff format` limpios sobre lo tocado.
- `alembic upgrade head` + `downgrade -1` + `upgrade head` limpio.
- `cd frontend && npx tsc --noEmit` + `npm run build` ok.
- Smoke: par → rúbrica → **encuesta** (responder algunas / dejar vacío / saltar)
  → verificar filas en `pair_survey_responses` → `ThankYou` → `Farewell`.
- `/requerimiento` sin cambios.
```
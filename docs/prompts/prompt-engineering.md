# Prompt Engineering — Inventario y plan de mejora

> Doc de trabajo para retomar la iniciativa de auditar y mejorar todos los prompts
> que la app manda a un LLM. Se referencian best practices de OpenAI
> (<https://developers.openai.com/api/docs/guides/prompt-engineering>) y Anthropic
> (<https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices>).

## Objetivo

Revisar todos los prompts de la app, identificar qué se les está pasando, y
aplicar prompt engineering sistemático para:

1. **Calidad del cuento generado** — más coherente, menos clichés, longitud
   estable, cierre real.
2. **Calidad del juicio LaaJ** — scores más reproducibles, mejor calibrados,
   con rúbrica explícita y few-shot anchors.
3. **Costo / tokens** — no concatenar bloques de contexto redundantes en
   prompts que no los necesitan.
4. **Seguridad** — extender la defensa de prompt-injection (spotlighting con
   nonce) a todos los prompts que reciben free-text del usuario.
5. **Consistencia** — unificar voz (tú/vos), reglas de longitud, dominio de
   scores, y formato de salida.

---

## Decisiones cerradas (2026-05-15)

- **Voz unificada:** vos/sos (rioplatense).
- **Dominio LaaJ:** **entero 1–10** (no decimal). Backends alineados:
  `global_schemas.HumanRubricEvaluationRequest` (admin) y
  `evaluator_public.RubricScores` (público) ambos validan `1 ≤ score ≤ 10`.
- **5 dimensiones unificadas humano↔LaaJ** (Paso 4, scope nuevo
  2026-05-15): `sensicality`, `novelty`, `pragmaticality`,
  `desarrollo_personajes`, `cierre_resolucion`. El LaaJ, el evaluador
  humano público (`evaluator_public.RubricScores`) y la rúbrica humana
  admin (`global_schemas.HumanRubricEvaluationRequest`) miden exactamente
  las mismas 5 dimensiones. Esto habilita correlación directa humano↔LaaJ
  sin tener que mapear entre rúbricas. La rúbrica admin previa
  (`coherencia`, `aois`, `personajes`, `estilo`, `cierre`) queda en
  filas legacy de `human_evaluation_records`: el lector genérico de
  admin las sigue exponiendo, pero los `scores` nuevos usan las keys
  alineadas. Cohorte de `judge_evaluations` previa al 2026-05-15 sólo
  tiene las primeras 3 dimensiones; los consumidores (admin, exports,
  ranking) toleran `None` en las dos nuevas.
- **Scratchpad:** sí, opcional antes del JSON en el judge (Anthropic style).
  Se descarta al parsear.
- **Few-shot en judge:** **no** por ahora. Empezamos con rúbrica explícita +
  scratchpad. Si los tests de reproducibilidad fallan (>±1 punto entre runs),
  recién ahí agregamos few-shot calibrado.
- **Anti-injection (Modo 0):** **fuera de scope** de esta iteración. Se
  pospone para una iteración futura.
- **Comparabilidad entre modos:** los prompts de generación de **los 5 modos
  (0, 1, 2, 3 y 4)** deben compartir **el mismo scaffolding** (system
  prompt, voz, reglas de longitud, reglas de aislamiento, formato de
  salida, instrucciones de cierre). La **única** diferencia legítima entre
  modos es la **forma del `<input>` creativo** que cada uno aporta:
    - Modo 0 → trama directa (texto libre del usuario)
    - Modo 1 → `plot_schema`
    - Modo 2 → `plot_schema` (rama `aoi_directo`) **o** `texto_gramatica` (rama `gramatica`)
    - Modo 3 → composición por ejes (AOIs + ambiente + género + personajes)
    - Modo 4 → composición por atributos (AOIs + ambiente + género + personajes con atributos 1–5)
  Esto es requisito para que los cuentos generados sean comparables a la
  hora de evaluar — si cambia más que el `<input>`, cualquier diferencia en
  el cuento podría atribuirse al prompt y no al modo.

---

## Inventario de prompts (a la fecha 2026-05-14)

### A. Generación de cuento

| # | Modo | Archivo:línea | System | Plantilla user | Notas |
|---|---|---|---|---|---|
| 1 | Modo 0 — Directa | `story_engine/modes/mode0.py:4` | `"Eres un escritor que crea cuentos breves en español, con tono claro y atractivo."` | Concatenación plana (`Trama:`, `Género:`, `Arco:`, `Personajes:`, regla de salida) | **Sin spotlighting** sobre `trama`. Regla de longitud distinta para `evaluator_public` (450–650) vs otros. |
| 2 | Modo 1 — Schema asistido | `story_engine/modes/mode1.py:15` | mismo "Eres un escritor…" | `template_prompt_generate_cuento` con solo `{plot_schema}` reemplazado | **Bug:** `{ambiente}`, `{genero_section}`, `{characters_section}` quedan literales. Además llama a `get_bests_aoi()` que dispara prompt extra. |
| 3 | Modo 2 — Pipeline neuro-simbólico | `story_engine/modes/mode2.py:43` | `None` | `_gramatica` (con solo `{texto_gramatica}` reemplazado, resto literal) o `_cuento` (todos reemplazados) | **Bug:** placeholders sin reemplazar en rama gramática. System ausente. |
| 4 | Modo 3 — Composición por ejes | `story_engine/modes/modes.py:245` | implícito de plantilla | `template_prompt_generate_cuento` o `_gramatica` con todos los placeholders rellenos + sufijo de longitud si `evaluator_public` | OK estructuralmente. |
| 5 | Modo 4 — Composición por atributos | `story_engine/modes/modes.py:340` | idem | idem Modo 3, sección de personajes incluye atributos 1–5 | OK estructuralmente. |

### B. Plantillas base (en `story_engine/aois/prompts.py`)

| Nombre | Línea | Placeholders | Usada por |
|---|---|---|---|
| `prompt_contexto_axis_of_interest` | 1 | — | Concatenada en B-1, B-3, B-4, B-5 (preámbulo común) |
| ~~`template_prompt_generate_plot_schema`~~ | — | — | **Borrada 2026-05-15** junto con el notebook `experiments/presentar.ipynb` que la importaba. |
| `template_prompt_generate_cuento` | 102 | `{nonce}`, `{plot_schema}`, `{ambiente}`, `{genero_section}`, `{characters_section}` | Modos 1, 2 (`aoi_directo`), 3, 4 |
| `template_prompt_generate_cuento_gramatica` | 164 | `{texto_gramatica}`, `{ambiente}`, `{genero_section}`, `{characters_section}` | Modos 2 (`gramatica`), 3 (`gramatica`), 4 (`gramatica`) |
| `template_prompt_interleave_llm` | 208 | `<<SPANS_JSON>>` | `schema_generator.py:235` (strategy `llm`) |
| `tenplate_prompt_generar_axis_of_interest` | 229 *(typo en el nombre)* | `{data}`, `{axis_of_interest}` | `mode1.get_bests_aoi()` |

### C. LaaJ — judge de creatividad (3 dimensiones)

- **Archivo:** `evaluation/judge_dimensions.py:7` (`JUDGE_DIMENSIONS_PROMPT`).
- **Input:** un solo `{story_text}`.
- **Output esperado:** JSON con `novelty`, `sensicality`, `pragmaticality` (1–10, admite decimales), `rationales.{dim}.{explanation, missing_for_excellence}`, `justification` global.
- **Llamada:** `temperature=0.2`, **sin** `system_prompt`.
- **Usado por:** `story_generation_service.generate_evaluator_pair` (doble LaaJ por par) y flujos admin.

### D. Refinamiento de fragmento (admin)

- **Archivo:** `infrastructure/services/story_refinement_service.py:22` (`refine_story_span`).
- **System:** voz "editor/a literario/a", "escribí solo el texto nuevo".
- **User:** cuento completo + fragmento exacto + instrucciones del lector.
- **Params:** `temperature=0.55`, `max_tokens=2048`.

---

## Hallazgos / problemas detectados

1. **Bug latente — placeholders sin sustituir** en Modo 1 (`mode1.py:31`) y Modo 2/gramática (`mode2.py:99`). El modelo recibe `{ambiente}`, `{genero_section}`, `{characters_section}` literales.
2. **System prompt duplicado inline** en `modes.py:110` y `mode0.py:5`.
3. **Inconsistencia de longitud:** las plantillas dicen 450–550, el sufijo `evaluator_public` y el Modo 0 evaluator dicen 450–650.
4. **Voz inconsistente** ("Eres un escritor" vs "Sos editor/a"). Sin criterio único.
5. **Costo de tokens:** `prompt_contexto_axis_of_interest` (~80 líneas con ejemplo `donor_fight`) se concatena en 5 prompts distintos, incluso en `interleave_llm` y `generar_axis_of_interest` donde no aplica.
6. **Judge sin system message** — todo va en user. Best practice: separar rol (system) de tarea (user).
7. **Cero few-shot examples** en cualquier prompt. La judge no tiene anclas calibradas ("esto sería 3", "esto sería 9").
8. **Spotlighting/anti-injection no aplicado al Modo 0** — la `trama` va concatenada plana.
9. ~~**`template_prompt_generate_plot_schema` muerto.**~~ **Resuelto 2026-05-15:** se borraron la plantilla y el notebook que la importaba.
10. **Judge produce decimales 1–10** vs rúbrica humana 0–10 entera. Dominio inconsistente.
11. **Reglas de longitud y aislamiento adentro de la plantilla** (modos 3/4 ok), **pero la longitud del evaluator se concatena como sufijo aparte** (`EVALUATOR_PUBLIC_MODE34_LENGTH_SUFFIX`) → dos fuentes de verdad para "cuánto debe medir".
12. **`get_bests_aoi`** corre un prompt extra al modelo "main" (no a un modelo barato) sin caché — costo y latencia adicional cada vez que entra a Modo 1 sin AOIs.

---

## Principios a aplicar (sacados de OpenAI + Anthropic)

1. **Separar roles claramente:** todo lo de "vos sos X, esto es lo que hacés siempre" va en `system`; la tarea concreta y los datos del usuario, en `user`.
2. **Estructura con tags XML/headers explícitos** para Claude (`<context>`, `<rules>`, `<input>`, `<output_format>`).
3. **Especificar formato de salida con ejemplo concreto**, no descripción abstracta.
4. **Few-shot examples** donde la tarea es subjetiva (judge sobre todo): 2–3 ejemplos calibrados por dimensión.
5. **Chain-of-thought explícito** opcional en la judge (`<scratchpad>` antes del JSON) — Anthropic recomienda esto cuando se pide score numérico.
6. **Una única fuente de verdad** para reglas de longitud / formato. Parametrizable, no duplicada.
7. **Defensa anti-injection en todos los prompts** que reciben free-text del usuario (spotlighting con nonce ya existe — extenderla).
8. **Dominios numéricos consistentes** entre judge y rúbrica humana.
9. **Prompts componibles:** no concatenar el bloque de contexto AOI completo donde no aplica.
10. **Scaffolding compartido entre modos** (decisión 2026-05-15): system,
    voz, reglas de longitud, reglas de aislamiento, formato de salida y
    cierre son **idénticos** entre los 5 modos (0, 1, 2, 3 y 4). Solo
    cambia la sección de `<input>` (lo que el modo aporta como insumo
    creativo). Esto se traduce en una única plantilla parametrizable
    (`build_story_prompt(input_block, source)`) reusada por todos los modos.

---

## Plan de implementación

> Orden pensado para minimizar churn y poder validar cada paso antes de
> seguir. Cada paso queda commiteable solo.

### Paso 1 — Fix bugs latentes (sin cambio de comportamiento)
- Reemplazar todos los placeholders en Modo 1 (`mode1.py`) y Modo 2/gramática (`mode2.py`). Reusar `_build_gramatica_prompt` / lógica de `modes.py`.
- Borrar `template_prompt_generate_plot_schema` muerta.
- Unificar voz (recomendado: **vos/sos**, ya que el contexto es español rioplatense y la mayor parte del repo usa esa voz).

**Verificación:** generar un cuento con cada modo y revisar el `[LLM PROMPT]` impreso en logs — ningún `{placeholder}` debe quedar literal.

### Paso 2 — Refactor de plantillas (componibilidad + tags estructurados + scaffolding compartido)

> **Principio rector (decisión 2026-05-15):** todos los modos comparten el
> mismo scaffolding. Solo difiere el contenido de `<input>`. Por lo tanto el
> objetivo de este paso es construir **una única función**
> `build_story_prompt(input_block: str, source: str | None) -> str` que se
> use desde Modo 0, 1, 2, 3 y 4.

- Extraer el bloque "reglas de aislamiento" a una constante reusable (`PROMPT_ISOLATION_RULES`).
- Extraer el bloque "objetivo creativo + cierre + longitud" a un componente parametrizable (`build_length_rules(min_words, max_words)`).
- Construir `build_story_prompt(input_block, source)` que arme el prompt
  completo con el mismo scaffolding para todos los modos.
- Adaptar Modo 0/1/2/3/4 para que cada uno solo aporte su `input_block`
  (trama directa, plot_schema, gramática, composición por ejes,
  composición por atributos) y deleguen el armado del resto.
- Re-escribir el scaffolding compartido con estructura XML-tagged:
  ```
  <role>...</role>
  <context>...</context>
  <rules>...</rules>
  <input>
    <plot_schema>...</plot_schema>
    <theme>...</theme>
    <genre>...</genre>
    <characters>...</characters>
  </input>
  <output_format>...</output_format>
  ```
- Quitar el preámbulo AOI completo de `interleave_llm` y `generar_axis_of_interest` — dejar solo lo mínimo que necesitan.
- Reglas de longitud: **una sola fuente** parametrizada por `source` (público vs admin).

**Verificación:** golden test — generar un cuento con cada modo y revisar
manualmente que (a) el prompt impreso en logs tenga el scaffolding
compartido sin placeholders sueltos y (b) el cuento generado tenga la
longitud y forma esperada.

### Paso 2.5 — Fixes derivados de la validación end-to-end (2026-05-15)

> Validación post-Paso 2: se generaron 4 cuentos manualmente desde
> `/dashboard` (modos 0, 3, 4 aoi_directo, 4 gramática) con la misma
> trama y se inspeccionó la DB. Resultado: scaffolding funciona como se
> esperaba (longitud, personajes, género, comparabilidad), pero
> aparecieron dos problemas que merecen fixearse antes de seguir.

#### Hallazgos de la validación

| Modo | Variante | Palabras | Score juez | Cierre |
|---|---|---:|---:|---|
| 0  | directa     | 549 | (no eval) | ✅ completo |
| 3  | aoi_directo | 517 | 8.67 | ⚠️ abrupto |
| 4  | gramática   | 522 | 8.33 | ⚠️ truncado a media palabra |
| 4  | aoi_directo | 521 | 8.0  | ⚠️ truncado en coma |

**Lo que SÍ funciona del scaffolding compartido:**
- Longitud uniforme dentro del rango 450–550 (única fuente de verdad).
- Personajes (Aurelia/Teo) respetados en modos 3 y 4; Modo 0 inventa
  nombre porque no se le pasa lista (correcto).
- Género (realismo mágico) bien capturado.
- Trama no copiada literalmente (regla de aislamiento respetada).
- Voz vos/sos en system no contamina la voz narrativa.
- Comparabilidad: los 3 cuentos modos 3/4 con mismos inputs siguen
  historias muy parecidas, validando el principio de scaffolding único.

**Lo que NO funciona:**

1. **Cortes abruptos en 3 de 4 cuentos** (todos los modos con
   `<structure>`). Causa raíz identificada: cuando `data.max_tokens=None`
   se pasa tal cual al SDK; para `gpt-5*` (reasoning model),
   `max_completion_tokens` se reparte entre **reasoning tokens (ocultos)
   y output visible**. Sin default explícito, la API toma su propio cap,
   suficiente para Modo 0 (prompt liviano) pero **insuficiente** para
   modos 3/4 (prompt pesado por AOI background + plot_schema JSON).
2. **Modo 0 no recibe evaluación del juez** en el path single-candidate.
   `story_generation_service.py:265` tiene un guard
   `if mode_id in ("3", "4")` que excluye 0/1/2. Multi-candidate ya
   evalúa todos, así que es inconsistente.

#### Fixes acordados (2026-05-15)

**Fix 1 — Mode 0 con LaaJ.** Quitar el guard
`if mode_id in ("3", "4"):` en `story_generation_service.py:265` para
que el juez corra en los 5 modos del path single-candidate. 1 línea,
sin riesgo. *Decisión:* aplicar.

**Fix 2 — Default agresivo y único de `max_tokens` cuando viene `None`.**
Decisión 2026-05-15: **8000 tokens fijos** sin variantes por source. El
costo extra es aceptable; lo que NO se acepta es que el cuento salga
truncado. Cálculo: 600 palabras visibles ≈ 1000 tokens, + reasoning de
`gpt-5*` (puede gastar 2000–4000 ocultos), + ~50% de holgura. Crear
helper `resolve_max_tokens(requested)` en
`story_engine/aois/prompt_components.py`:
- `requested` no-`None` → respetar lo que mande el caller.
- `requested` is `None` → **8000**.

Aplicar en `_generate_mode_0`, `_generate_mode_3`, `_generate_mode_4` y
`generate_story_mode2`.

**Fix 2.b — Longitud única de salida 450–600 palabras (target ~525).**
Decisión 2026-05-15: eliminar la regla diferencial por `source`
(`evaluator_public` 450–650 vs default 450–550). Pasamos a **una única
regla 450–600 para todos los flujos**. `length_rules_for_source` queda
como función trivial (devuelve siempre la misma tupla) hasta que
aparezca un nuevo motivo para diferenciar.

**Fix 3 — Recortar `AOI_BACKGROUND` a la mitad.** Hoy son 8 renglones
explicando plot_span/atom; el JSON del schema ya transmite la
estructura. Recortar a 3 renglones esenciales libera ~150 tokens de
input → más margen de output. *Decisión:* aplicar (con review del
antes/después antes de mergear).

**Fix 4 — Persistir `finish_reason` y tokens en `response_json`** para
poder inspeccionar en SQL si un cuento se cortó por `length`. Cambio
chico en `story_generation_service.py`. *Decisión:* aplicar (bonus de
observabilidad).

#### Orden de implementación

1. Fix 1 (Mode 0 + LaaJ) — 1 línea.
2. Fix 2 + 2.b (default max_tokens 8000 + longitud única 450–600) —
   núcleo del problema.
3. Fix 4 (persistir finish_reason) — observabilidad para futuras
   regresiones.
4. Fix 3 (recortar AOI background) — discutir antes/después. **Nota:**
   con `max_tokens=8000` el corte deja de ser problema, así que Fix 3
   pasa a ser una optimización de costos (no urgente). Puede moverse a
   Paso 6.

#### Pendientes que quedan así por ahora (decisión 2026-05-15)

- **Novelty 6.5–7.5 estable.** El juez identifica "música ↔ plantas"
  como tropo de realismo mágico. Es contenido del input, no del prompt.
  No se ataca con prompt engineering.
- **Longitud real del cuento ~450–800 palabras** (3ª validación
  2026-05-15). El prompt sigue declarando `450-600 (target 525)` como
  *guía*, pero `gpt-5.4-mini` con `max_tokens=8000` se estira
  consistentemente entre 677 y 763 palabras (overshoot del 13–27%
  sobre el "máximo absoluto" del prompt). Los LLMs son notoriamente
  malos siguiendo límites duros de longitud, y apretar el prompt no
  garantiza nada y puede degradar la calidad narrativa. **Decisión:
  dejarlo así.** El prompt funciona como guía blanda; el cuento real
  cae en 450–800 y pasa la validación del lector porque cierra
  completo (`finish_reason='stop'` en los 4 casos validados, scores
  7.67–8.5). Si en el futuro el rango deja de ser aceptable, se
  reabre la discusión.

---

### Paso 3 — ~~Anti-injection en Modo 0~~ (POSPUESTO)

> Decidido 2026-05-15: fuera de scope de esta iteración. Se retoma más
> adelante. Nota 2026-05-15: como side-effect del scaffolding compartido
> de Paso 2, Modo 0 hereda el aislamiento (fence + nonce alrededor de
> trama y personajes) gratis. Queda pendiente sólo la verificación
> manual con tramas adversariales.

### Paso 4 — Mejorar el LaaJ (alto impacto en tesis)
- Mover el rol a `system_prompt` (en lugar de inlinearlo al user).
- **Dominio entero 1–10** (decisión 2026-05-15). Ajustar `_to_score` en
  `judge_dimensions.py` para forzar entero, y bajar el mínimo del backend
  humano (`global_schemas.py:125`) de `0` a `1`.
- **Sin few-shot por ahora** (decisión 2026-05-15). Solo rúbrica explícita +
  scratchpad. Re-evaluar después de medir reproducibilidad.
- Agregar **rúbrica explícita por dimensión** con anclas 1/4/7/10:
  ```
  NOVELTY:
    1-2: cliché total, sin ideas propias
    3-4: previsible, alguna imagen menor original
    5-6: combinaciones aceptables sin sorpresa
    7-8: ideas o imágenes claramente originales
    9-10: sorpresa genuina y bien integrada
  ```
- Permitir un `<scratchpad>` opcional antes del JSON (Anthropic style) para mejorar consistencia; lo descartamos al parsear. **(Confirmado 2026-05-15)**
- Re-validar `temperature=0.2` (probar 0.0 también para máxima reproducibilidad).

**Verificación:**
- Test de reproducibilidad: 5 runs sobre el mismo cuento → desviación de score por dimensión < ±1 punto.
- Test de discriminación: 3 cuentos curados (uno claramente malo, medio, bueno) → ranking estable.
- Correlación humano↔LaaJ sobre 20 evaluaciones reales del flujo público.

### Paso 5 — Iterar sobre scaffolding compartido (CUBIERTO + opciones residuales documentadas)

> Decisión 2026-05-15: Paso 5 quedó **cubierto en gran parte por Pasos
> 2.5 + 4** (longitud unificada, max_tokens 8000, system prompt
> enriquecido, cláusula de originalidad doble). Las opciones residuales
> A–E de iteración fina sobre el prompt de generación se documentan
> abajo para retomar **sólo si aparece un problema concreto que las
> justifique** (no se aplican proactivamente).

#### Opciones residuales de iteración (no implementadas)

**Opción A — Conteo por oraciones/párrafos en lugar de palabras.**
*Problema que ataca:* los LLMs son notoriamente malos contando
palabras. Por eso seguimos teniendo overshoot estable de 677–816
palabras vs el techo de 600 declarado en `<output_format>`.
*Solución posible:* cambiar la regla de longitud a una unidad que el
modelo cuenta mejor — "entre 8 y 12 párrafos de extensión normal" o
"entre 35 y 50 oraciones".
*Riesgo:* podríamos perder una guía concreta y obtener resultados aún
más dispersos. La decisión actual (aceptar 450–800 como rango real)
evita el riesgo. Sólo aplicar si el overshoot empieza a molestar de
verdad.

**Opción B — Voz narrativa explícita.**
*Problema que ataca:* hoy no decimos nada sobre POV (primera /
tercera persona) ni tiempo verbal (presente / pretérito). El modelo
elige por su cuenta y puede variar entre runs.
*Solución posible:* agregar al `<task>` o `<creative_objective>`:
"Narrá en tercera persona con tiempo verbal pretérito" (o lo que se
elija como default).
*Riesgo:* bajo. Pierde flexibilidad si en el futuro queremos cuentos
en primera persona, pero se puede parametrizar.

**Opción C — Estructura de 3 actos en `<task>`.**
*Problema que ataca:* algunos cuentos tienen el clímax en el final y
el cierre es apurado.
*Solución posible:* agregar al `<task>`: "Estructurá el cuento en
tres tramos — setup (primer tercio), conflicto y escalada (segundo
tercio), resolución (tercio final)".
*Riesgo:* bajo. El modelo puede ignorarlo en cuentos cortos donde
los actos colapsan.

**Opción D — Few-shot.**
*Decisión cerrada 2026-05-15:* NO por ahora. Sólo se reabre si los
tests de reproducibilidad del LaaJ fallan (>±1 punto entre runs sobre
el mismo cuento) — entonces se evalúa agregar 1 cuento ejemplar
embebido en el system o un par de calibración por dimensión.

**Opción E — Verificar que el LaaJ realmente mira las palabras.**
*Problema que ataca:* validar que el judge ejerce su rúbrica con
fidelidad y no se basa sólo en señales superficiales como longitud.
*Test propuesto:* tomar un cuento bueno, cortarlo al 70% (sin cierre)
y ver si la dimensión `cierre_resolucion` cae como esperamos. Si no
cae, el judge no está realmente leyendo la rúbrica.
*Riesgo:* es un test, no un cambio de prompt. Sin riesgo de regresión.

#### Cuándo retomar Paso 5

- **A:** si el overshoot supera 900 palabras consistentemente o un
  consumidor downstream rompe por longitud.
- **B / C:** si el cuento tiene problemas estructurales que el
  scaffolding actual no resuelve.
- **D:** si los tests de reproducibilidad del LaaJ fallan.
- **E:** próxima iteración de calidad del judge.

### Paso 6 — Optimizar costos (POSPUESTO 2026-05-15 — opciones documentadas)

> Decisión 2026-05-15: posponer hasta que el costo se vuelva
> preocupación. El sistema funciona y `gpt-5.4-mini` + `gemini-3-flash` no
> son carísimos para el volumen actual de tesis. Opciones quedan listadas
> abajo para retomar cuando convenga.

**Diagnóstico — dónde está el gasto innecesario hoy:**

1. Prompts pesados en tareas que no lo necesitan: el preámbulo
   `prompt_contexto_axis_of_interest` (~80 líneas con ejemplo
   `donor_fight` completo) se concatena en prompts donde no aporta nada
   directo a la tarea (ordenar spans, elegir AOIs).
2. Modelo creativo (`gpt-5.4-mini`) corriendo tareas de clasificación
   (elegir orden, elegir AOIs) que un modelo barato resolvería igual a
   fracción del costo.
3. Sin caché en `get_bests_aoi()` — re-evalúa la misma trama+género en
   cada generación si el usuario regenera.

#### Opciones de optimización (ordenadas por impacto y riesgo)

**Opción A — Recortar `AOI_BACKGROUND` del scaffolding compartido.**
Hoy son 6 renglones explicando plot_span/atom dentro de
`<background>` en modos 1-4. Probable que el JSON del plot_schema ya
transmita la estructura por sí solo. Recortar a 2-3 renglones
esenciales. **Ahorro:** ~150 tokens de input por generación de
modos 1-4. **Riesgo:** bajo (validable con verify script y una
generación de prueba).

**Opción B — Quitar `prompt_contexto_axis_of_interest` de los prompts secundarios.**
- `template_prompt_interleave_llm` (en `schema_generator` con
  strategy="llm"): pide ordenar spans. No necesita la teoría
  completa. Reemplazar por preámbulo mínimo: "ordená estos ids
  según mejor flujo narrativo".
- `tenplate_prompt_generar_axis_of_interest` (en
  `mode1.get_bests_aoi()`): pide elegir AOIs de una lista. No
  necesita el ejemplo `donor_fight`. Reemplazar por preámbulo mínimo
  con sólo la lista de AOIs candidatos.

**Ahorro:** ~600 tokens de input por cada llamada a estos 2 prompts
(varias por generación cuando el modo lo amerita). **Riesgo:** bajo,
mismo perfil que A.

**Opción C — Modelo barato para tareas de clasificación.**
Forzar `gemini-3-flash-preview` o `gpt-4o-mini` para
`interleave_llm` y `get_bests_aoi` — son decisiones simples (un
ranking, una selección de N items), no requieren el modelo creativo
del usuario. **Ahorro:** ~10x en costo de esas llamadas.
**Riesgo:** medio — hay que verificar que el modelo barato sigue las
reglas de output (JSON estricto). Probablemente sí, pero requiere
test live.

**Opción D — Caché en `get_bests_aoi`.**
La función corre cada vez que el usuario genera Modo 1 sin AOIs
explícitos. Caché en memoria por hash de `(trama, género, arco)`.
**Ahorro:** depende del patrón de uso (si hay regeneraciones con
mismo input). Bajo a medio. **Riesgo:** bajo — TTL corto, fácil de
invalidar.

**Opción E — `temperature=0` para los prompts secundarios.**
Son tareas determinísticas (orden, selección). `temperature=0` da
output reproducible → más caché-friendly y reduce la varianza entre
runs idénticos. **Ahorro:** indirecto vía D. **Riesgo:** ninguno.

#### Verificación cuando se retome

Medir tokens promedio por generación pre/post comparando
`response_json.llm_completion.{prompt_tokens, completion_tokens}` que
ya se persiste para todos los modos (Fix 4 de Paso 2.5).

#### Combinación recomendada

A + B + C juntos. Son cambios chicos pero acumulan ahorro grande.
D y E quedan como mejoras incrementales si el patrón de uso lo
amerita.

### Paso 7 — Doc y limpieza (COMPLETADO 2026-05-15)

Cambios aplicados:

1. **Rename typo** `tenplate_prompt_generar_axis_of_interest` →
   `template_prompt_generar_axis_of_interest` en `story_engine/aois/prompts.py`
   y todos los importadores (`story_engine/modes/mode1.py`).
2. **Voz unificada vos/sos en TODO el repo**: `src/story_engine/analysis/feature_extraction.py`,
   `src/story_engine/analysis/corpus_anonymize.py`, `tools/cli/evaluate_stories.py`. (El
   LaaJ y los prompts de generación ya estaban en vos/sos desde Pasos 1, 2 y 4.)
3. **`tools/cli/evaluate_stories.py` ampliado a 5 dimensiones**: ahora
   itera sobre `DIMENSIONS` (5) en lugar de la lista hardcodeada de 3.
   El `JUDGE_PROMPT` interno (paired evaluation original/generado) se
   reescribió para pedir las 5 dimensiones con la misma rúbrica que el LaaJ
   principal.
4. **Frontend i18n keys huérfanas borradas**: `req.fields.extension`,
   `req.preview.extension` y todo el bloque `req.extensions.{micro,breve,medio,largo}`
   en `es.json` y `en.json` (el selector "Extensión" se eliminó en Paso 2.5.b).
5. **Dead code confirmado**: `story_engine/aois/story_generator.py` ya
   estaba borrado desde Paso 1; verificado que no quedan referencias.
6. **`docs/architecture/evaluator-data.md` sincronizado**: refleja las 5 dimensiones
   del LaaJ (alineadas con la rúbrica humana), rango entero 1-10 (no
   más float 0-10), y nota explícita sobre la cohorte legacy
   pre-2026-05-15 que sólo tiene 3 dimensiones.

Verificación: `verify_paso1_prompts.py` sigue pasando los 4 chequeos
estructurales después de los renames.

---

## Decisiones pendientes

- **`get_bests_aoi`:** ¿lo mantenemos o lo deprecamos? (Modo 1 lo usa solo si
  no vienen AOIs; en evaluator_public siempre vienen del preset.) — definir
  durante Paso 6.

> Decisiones cerradas se movieron a la sección **"Decisiones cerradas"** arriba.

---

## Archivos críticos a tocar

**Modificados:**
- `story_engine/modes/mode0.py`, `mode1.py`, `mode2.py`, `modes.py`
- `story_engine/aois/prompts.py`
- `story_engine/aois/prompt_components.py` (Paso 2.5: agregar `resolve_max_tokens`, recortar `AOI_BACKGROUND`)
- `evaluation/judge_dimensions.py`
- `infrastructure/api/global_schemas.py` (rango humano 0–10 → 1–10)
- `infrastructure/services/story_generation_service.py` (Paso 2.5: quitar guard de modo 3/4 en juez, persistir finish_reason en `generate()` y `generate_interleaving_comparison()`)
- `frontend/src/pages/Requerimiento.tsx` (Paso 2.5.b: eliminar selector "Extensión" / `EXTENSIONS` const / state / preview; siempre manda `max_tokens=null`)
- `infrastructure/services/story_refinement_service.py` (opcional, baja prioridad)

**Nuevos sugeridos:**
- `story_engine/aois/prompt_components.py` — bloques reusables (`PROMPT_ISOLATION_RULES`, `build_length_rules`, `build_creative_objective`).
- ~~`evaluation/judge_fewshot.py`~~ — pospuesto (sin few-shot por ahora).
- `tests/prompts/test_no_unfilled_placeholders.py` — guard contra el bug recurrente de placeholders sueltos.

---

## Estado actual

- [x] Inventario completo
- [x] Hallazgos documentados
- [x] Plan paso-a-paso definido
- [x] Decisiones de voz / dominio / scratchpad / few-shot cerradas (2026-05-15)
- [x] Paso 1 — fix bugs latentes (2026-05-15)
- [x] Paso 2 — refactor de plantillas + scaffolding compartido (2026-05-15)
- [x] Paso 2.5 — fixes derivados de la validación (Mode 0+LaaJ, max_tokens=8000, longitud 450–600, finish_reason persistido). Fix 3 (recortar AOI background) movido a Paso 6. (2026-05-15)
- [x] Paso 2.5.b — segunda validación expuso 2 huecos extra: (a) el front mandaba `max_tokens=800` desde el selector "Extensión" (default "breve") que pisaba el default 8000 del backend → **selector eliminado**, ahora siempre se manda `max_tokens=null` y el backend resuelve a 8000; (b) Fix 4 sólo cubría `generate()` (modos 0/1/2) pero modos 3/4 corren por `generate_interleaving_comparison` → **plumbing de `llm_completion` extendido a esa función** para que también persista `finish_reason`+tokens del candidato ganador. (2026-05-15)
- [x] Paso 2.5.c — 3ª validación (4 corridas con `max_tokens=8000`): `finish_reason='stop'` en los 4, `llm_completion` poblado en los 4 modos, scores 7.67–8.5. Aparece overshoot de longitud (677–763 palabras vs 600 del prompt). **Decisión: aceptar 450–800 como rango real.** Ver "Pendientes que quedan así por ahora" arriba. (2026-05-15)
- [x] ~~Paso 5 — iterar sobre scaffolding compartido~~ — **cubierto por Pasos 2.5 y 4** (longitud unificada, max_tokens 8000, system prompt enriquecido, cláusula de originalidad doble). Iteraciones residuales (conteo por oraciones, voz narrativa explícita, estructura 3 actos) quedan disponibles si se identifica un problema concreto que las justifique. Decisión 2026-05-15.
- [ ] Paso 6 — POSPUESTO. 5 opciones (A–E) documentadas en sección Paso 6 para retomar cuando el costo se vuelva preocupación. Decisión 2026-05-15.
- [x] Paso 7 — limpieza completa: typo rename, voz vos/sos en TODO el repo, evaluate_stories.py a 5 dims, i18n huérfanas borradas, EVALUATOR_DATA.md sincronizado. (2026-05-15)
- [x] Paso 4 — LaaJ reescrito (2026-05-15): system separado, rúbrica explícita con anclas 1/4/7/10, scratchpad opcional descartado al parsear, dominio entero 1–10. **AMPLIADO a 5 dimensiones** (scope nuevo, no estaba en plan original): `sensicality`, `novelty`, `pragmaticality`, `desarrollo_personajes`, `cierre_resolucion` — alineadas con la rúbrica del evaluador público para que humano y LaaJ midan lo mismo. Validado live contra Gemini real (5 scores enteros 1-10, rationales completos). Sin few-shot por ahora.
- [ ] ~~Paso 3 — anti-injection en Modo 0~~ (POSPUESTO)
- [ ] Paso 4 — mejora LaaJ
- [ ] Paso 5 — mejora prompts de gen
- [ ] Paso 6 — optimización de costos
- [ ] Paso 7 — doc y limpieza

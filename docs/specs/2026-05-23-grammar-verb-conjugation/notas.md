# Notas de implementación

## Conteo real del léxico (corrección ex-post)

Durante T2 el conteo real de `VERBOS_POR_ATOM` resultó ser **43 entradas**, no 40 como había estimado en `spec.md`/`plan.md`/`tasks.md`. Las ocurrencias del número 40 referidas al léxico se actualizaron a 43 después de la review (item #7 del reviewer).

Distribución por AOI: JOURNEY=2, CONFLICT=2, TASK=2, DONOR=4, CALL TO ACTION REWARD=2, RIVALRY=3, PURSUIT=2, KIDNAPPING=2, KIDNAPPING PUNISHMENT=3, INTERDICTION VIOLATED=3, REPENTANCE=3, RELENTING GUARDIAN=4, UNRELENTING GUARDIAN=4, SHIFTING LOVE=3, RAGS 2 RICHES=4. Total = 43.

## Ajustes post-review (fixup commit)

Cuatro nits del reviewer aplicados después del PR inicial:

### #1 — Substring trap en tests del dispatcher

`verbo(..., "sg")` para CONFLICT/Struggle es `"lucha"` y `"pl"` es `"luchan"`. `"lucha" in "luchan"` es `True`, así que el test `len==2` (que asertaba sólo `sg in out`) pasaba aunque el dispatcher devolviera pl por bug. Fix: agregar negativo `assert pl not in out` para len==2; para len==3/4 que ya tenían `pl in out` se sumó pattern explícito `" sg "` aislado para evitar el mismo trap inverso (sg substring de pl).

### #4 — Default `number="sg"` removido (kwarg-only)

Cambio respecto a **D1 del plan**: la decisión original era mantener `verbo(..., number="sg")` con default soft para no romper callers no previstos. La review notó (correctamente) que el default reabre A4 silenciosamente para cualquier caller futuro que olvide pasar `number`. Solución aplicada: `verbo(aoi, span, atom, *, number: VerbForm)` y `predicado(..., *, number: VerbForm)` — kwarg-only sin default. Como todos los callers internos del scope ya pasaban `number` explícito (verificado en T0.1 + grep), el cambio es zero-impact en runtime. Mypy/pyright atrapan futuros olvidos en tiempo de tipo.

D1 del plan queda como decisión histórica, esta nota documenta la actualización ex-post.

### #5 — `oracionDosSujetos`: param `sujeto2` no es sujeto

Param name preservado por backcompat de signature (R5 del plan). Se agregó nota inline en el docstring aclarando que semánticamente es `complemento`, y un `# noqa: N803` por el nombre mixedCase histórico.

### #7 — Spec decía 40 entradas, real son 43

Ver sección "Conteo real del léxico" arriba. Todas las menciones de `40 (entradas|verbos|atoms|conjugaciones|tuplas)` en spec/plan/tasks reemplazadas por 43.

## Decisiones del reviewer aceptadas como follow-up (no aplicadas en este PR)

### #2 — A5 expuesto por dispatcher universal len==2

El reviewer reportó que `interactiva_oracion("KIDNAPPING", "Rescue", "Rescue", ["Aurelia", "Teo"])` produciría `"Aurelia es rescatado por con Teo."`. **No es así**: `predicado()` agrega el complemento como `f"{complemento}"`, sin prefijar `"con "`. Output real verificado: `"Aurelia es rescatado por Teo."` — gramaticalmente válido porque el objeto del atom ya trae la preposición correcta y el complemento humano cuadra naturalmente.

La observación general sobre A5 sigue válida en otros casos (ej. SHIFTING LOVE/BoyMeetsGirl con len=3+ produce `"Nora, Teo y Aurelia cambian de amor por."` — preposición sin objeto), pero ese es A5 pre-existente, fuera del scope de este PR (que es solo concordancia de número).

### #3 — Semántica de "pareja" en RELENTING/UNRELENTING GUARDIAN con len==2

Reviewer sugiere que `Obstacle/Solution` modelan pareja vs guardián y que con 2 chars el dispatcher debería usar pl coordinado en lugar de sg+complemento. Es exactamente el trade-off documentado en **supuesto 5 + R4 del spec**: se eligió preservar la semántica histórica de `text_generator` (que para len==2 ya mapeaba el segundo char a complemento de manera uniforme) en lugar de introducir metadata `IS_COUPLE_SEMANTIC` que requeriría tabla manual por atom.

Carry-over al audit como futuro PR si la calibración con LaaJ muestra que el LLM no parchea bien estos 4 atoms específicos.

### #6 — `test_sg_differs_from_pl` no atrapa typos de valor

Limitación conocida y aceptada (mismo dilemma documentado en `notas.md` de PR #73 para A1). El reviewer mismo lo marcó nice-to-have. Una heurística defensiva "regulares en presente terminan en 'n'" con whitelist de reflexivos sería razonable, pero alta complejidad/baja señal para este scope.

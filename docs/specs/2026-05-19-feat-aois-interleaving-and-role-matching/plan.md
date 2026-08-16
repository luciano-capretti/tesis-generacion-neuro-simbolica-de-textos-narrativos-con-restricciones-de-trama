# Plan: feat — AOIs interleaving + role matching (cierre de quality pass)

> Fase: **PLAN**
> Rama: `feat/aois-interleaving-and-role-matching` (base: `main`)
> Fecha: 2026-05-19
> Spec: `./spec.md`

---

## Filosofía del plan

Los 3 commits ya entregados están funcionando — el riesgo no es regresión funcional, es **calidad para producción**: tests, observabilidad limpia, docs vivas y un FE defensivo. El orden de implementación va de **lo más seguro y mecánico** (cleanup + docs) hacia **lo que requiere más diseño** (tests con fixtures + mock LLM).

Memoria `feedback_sdd_commit_strategy` + workflow nuevo desde PR FE-7: **T0 commitea spec+plan+tasks JUNTO, pushea, asocia al PR draft #60 ya creado**. Después T1...Tn implementan en commits independientes.

Memoria `feedback_best_practices`: cada commit con ruff + mypy verdes sobre los archivos que toca; tests pytest siguiendo el patrón de `tests/unit/` con DB ephemeral + `mock_llm_client`. Sin co-author.

## Decisiones cerradas (vienen del SPECIFY)

| # | Pregunta | Decisión |
|---|---|---|
| 1 | `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` ¿inline o archivo dedicado? | **Inline** en `schema_generator.py` con docstring de bloque expandido explicando el porqué narrativo. Evita un archivo de 10 LOC. |
| 2 | Test del modo `llm` ¿incluir o defer? | **Incluir 1 test de integración mockeado** (renderiza prompt + parsea respuesta). NO se testea calidad del LLM. |
| 3 | CO de calibración | **Abrir CO-24 ahora** con plan tentativo (matriz de configs × corpus de plots × scoring del LaaJ). |
| 4 | Migración defensiva `"parallel"` → `"round_robin"` en localStorage | **Sí agregar** al Zod resolver del FE, con test del schema. |

## Orden de ejecución

```
T0 SDD: spec + plan + tasks → 1 commit + push + asociar a PR #60 (ya creado)
 │
 ├─ T1  cleanup print() → logger.debug en character_assigner.py
 │
 ├─ T2  documentar WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS (inline + comment de bloque)
 │
 ├─ T3  docs: actualizar docs/prompts/prompts-live.md con el nuevo prompt LLM
 │
 ├─ T4  tests: tests/unit/story_engine/aois/test_character_attributes.py
 │       (calculate_attribute_distance, get_role_profile, get_role_attribute_weights,
 │        get_best_character_for_role, assign_roles_bipartite DP path + greedy path)
 │
 ├─ T5  tests: tests/unit/story_engine/aois/test_character_assigner.py
 │       (assign_names intra-AOI consistency, allow_reuse, assign_names_by_attributes)
 │
 ├─ T6  tests: tests/unit/story_engine/aois/test_schema_generator.py
 │       (sequential/round_robin/weighted_round_robin/random regression guard,
 │        parallel removed lanza ValueError, integration con mock_llm_client para `llm`)
 │
 ├─ T7  FE: migración defensiva en schemas/last-story-request.ts ("parallel" → "round_robin")
 │       + test del schema en story-request.test.ts (o nuevo last-story-request.test.ts)
 │
 ├─ T8  CO-24 en docs/process/carry-over.md (calibración empírica de pesos/perfiles)
 │
 └─ T9  verify final: ruff + mypy + pytest + pnpm test/typecheck/build + smoke
        + update PR description con resumen + link al CO-24
```

Cada T (excepto T0) cierra con su propio commit Conventional. T0 es el único que toca `docs/specs/...`.

## Decisiones de implementación

### T1 — Cleanup `print()` en `character_assigner.py`

**Hacer**:
- Agregar `import logging; logger = logging.getLogger(__name__)` al top del módulo.
- Reemplazar las 4 `print(...)` (líneas 187, 207, 210, 213, 216, 219 del estado actual) por `logger.debug("texto", extra={...})` con campos estructurados:
  - `aoi`, `span`, `role`, `assigned_name`, `distance`, `role_profile`, `char_profile`, `role_weights`
- Mantener el mensaje legible para humanos (no críptico) pero el campo `extra` permite grep en agregadores tipo Loki/Datadog (CLAUDE.md regla).

**Verificar**:
- `pytest tests/unit/story_engine/aois/ -v` sigue verde (no rompe lógica).
- Smoke manual: `python tools/experiments/check_character_assignment_comprehensive.py` — el script tiene sus propios `print` (es CLI exploratorio, OK).
- `LOG_LEVEL=DEBUG` en docker compose muestra los `extra={...}` parseables.

**Commit**: `refactor(story_engine): print() → logger.debug en character_assigner (extras estructurados)`

---

### T2 — Documentar `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS`

**Hacer**:
- En `src/story_engine/aois/schema_generator.py:18`, ampliar el comment del bloque a un docstring que explique:
  - Qué es un "turno" en weighted RR (1 AOI toma N spans consecutivos).
  - Por qué los 4 AOIs específicos tienen peso 2 (mini-arcos narrativos de 2+2 — confirmar con Sofi o leer el AOI registry para extraer la lógica).
  - Cómo agregar pesos nuevos (clave = name del AOI exacto match en `list_of_aoi`).
- Si Sofi no documentó por qué esos 4, dejar el comment con un `# TODO(calibration)` apuntando al CO-24.

**Verificar**:
- `ruff format` no toca el archivo (líneas comentadas bien indentadas).
- `pytest tests/unit/story_engine/aois/test_schema_generator.py` sigue verde (es solo doc).

**Commit**: `docs(story_engine): documentar WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS (justificación narrativa)`

---

### T3 — `docs/prompts/prompts-live.md` con el nuevo prompt LLM

**Hacer**:
- Leer estado actual de `docs/prompts/prompts-live.md` y ubicar la sección de "prompts del schema generator" o equivalente.
- Si no existe sección de interleaving LLM: crearla.
- Pegar el template literal de `template_prompt_interleave_llm` (de `aois/prompts.py:91-118` post-commit `a6fc4eb`) con:
  - Contexto: para qué se usa (mode 1/2 cuando `interleaving_strategy="llm"`).
  - Inputs: lista de spans con `id`, `name`, `description`, `axis_of_interest`.
  - Output esperado: JSON array de strings ordenados.
  - Ejemplo concreto (el del template ya lo incluye).
  - Modelo: por default el `judge_model` (gemini-3.1-pro-preview); cuando se llama, override via `llm_provider` argument.

**Verificar**:
- Markdown valido (links a `src/story_engine/aois/prompts.py` con line numbers).

**Commit**: `docs(prompts): documentar template del prompt LLM de interleaving (mode 1/2)`

---

### T4 — Tests de `character_attributes`

**Crear**: `tests/unit/story_engine/aois/test_character_attributes.py` + `__init__.py`.

**Tests** (~10):

1. `test_calculate_attribute_distance_simetrica` — distance(a,b) == distance(b,a).
2. `test_calculate_attribute_distance_iguales_es_cero`.
3. `test_calculate_attribute_distance_peso_cero_ignora_atributo` — atributo con peso 0 no contribuye.
4. `test_calculate_attribute_distance_weighted_difiere_de_unweighted` — mismos atributos, weights distintos, distancias distintas.
5. `test_get_role_profile_conocido` — `get_role_profile("hero")` devuelve el perfil definido.
6. `test_get_role_profile_desconocido_devuelve_default` — rol fuera del dict → `DEFAULT_ROLE_PROFILE`.
7. `test_get_role_profile_case_insensitive` — `get_role_profile("HERO")` == `get_role_profile("hero")`.
8. `test_get_role_attribute_weights_completa_con_defaults` — atributos no listados en custom weights tienen peso 1.0.
9. `test_assign_roles_bipartite_dp_es_optimo` — n_chars ≤ 15: la asignación bipartita tiene costo total ≤ que cualquier asignación greedy alternativa (caso construido a propósito donde el greedy se equivoca).
10. `test_assign_roles_bipartite_greedy_fallback` — n_chars > 15: usa greedy, no se cuelga (mido con `time.perf_counter` < 1s), no repite chars.
11. `test_assign_roles_bipartite_sin_suficientes_chars` — n_chars < n_roles lanza `ValueError`.
12. `test_get_best_character_for_role_usa_pesos` — caso donde dos chars son equidistantes con weights=uniform pero con weights del rol uno gana claramente.

**Fixtures**: factory local `_make_chars(n)` que genera N chars con atributos aleatorios reproducibles (seed fijo).

**Verificar**:
- `pytest tests/unit/story_engine/aois/test_character_attributes.py -v`.
- Coverage del módulo: revisar con `--cov=src.story_engine.aois.character_attributes --cov-report=term-missing`.

**Commit**: `test(story_engine): tests de character_attributes (distancia ponderada + bipartite)`

---

### T5 — Tests de `character_assigner`

**Crear**: `tests/unit/story_engine/aois/test_character_assigner.py`.

**Tests** (~8):

1. `test_assign_names_consistencia_intra_aoi` — mismo placeholder dentro de un AOI = mismo nombre.
2. `test_assign_names_variacion_inter_aoi` — distintos AOIs pueden tener mapping distinto.
3. `test_assign_names_allow_reuse_false` — `allow_reuse=False` evita repetir nombres globalmente.
4. `test_assign_names_allow_reuse_false_sin_chars_suficientes_falla` — `ValueError` con mensaje claro.
5. `test_assign_names_lista_vacia_falla`.
6. `test_assign_names_by_attributes_mode4` — happy path con `character_attributes`, seed fijo → asignación determinística.
7. `test_assign_names_by_attributes_span_con_mas_roles_que_chars` — fallback greedy con reuso intra-span.
8. `test_assign_names_by_attributes_log_debug` — opcional: capturar `caplog` y verificar que se loguea con `extra={...}` (proof T1 quedó OK).

**Fixtures**: 1-2 PlotSchema mini construidos a mano (1-2 AOIs, 2-3 spans, 3-4 roles).

**Commit**: `test(story_engine): tests de character_assigner (intra-AOI consistency + assign by attributes)`

---

### T6 — Tests de `schema_generator`

**Crear**: `tests/unit/story_engine/aois/test_schema_generator.py`.

**Tests** (~10):

1. `test_interleave_sequential_respeta_orden_interno` — regresión guard.
2. `test_interleave_round_robin_alterna` — regresión guard.
3. `test_interleave_random_es_reproducible_con_seed` — regresión guard.
4. `test_interleave_weighted_round_robin_un_solo_aoi` — devuelve el orden interno.
5. `test_interleave_weighted_round_robin_peso_explicito` — AOI con peso 2 toma 2 spans por turno.
6. `test_interleave_weighted_round_robin_peso_default_es_1` — AOI sin entry en `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` toma 1 span por turno.
7. `test_interleave_weighted_round_robin_aoi_agotado_se_excluye` — cuando un AOI consume todos sus spans, sale del rotation y los demás siguen.
8. `test_interleave_weighted_round_robin_lista_vacia` — no rompe con `aois=[]`.
9. `test_generate_schema_parallel_strategy_removed` — `interleaving_strategy="parallel"` lanza `ValueError` con texto "Estrategia 'parallel' no reconocida".
10. `test_generate_schema_llm_strategy_mock_integration` — usar `mock_llm_client` para simular respuesta del LLM como JSON array de ids, validar que el schema resultante tenga los spans en ese orden.

**Fixtures**:
- `_make_aoi(name, n_spans, weight=None)` factory local.
- Para test 10: configurar `mock_llm_client` para devolver `'["JOURNEY::0","CONFLICT::0","CONFLICT::1","JOURNEY::1"]'`.

**Commit**: `test(story_engine): tests de schema_generator (interleaving strategies + LLM mock)`

---

### T7 — FE: migración defensiva localStorage

**Hacer**:
- Leer `frontend/src/schemas/last-story-request.ts`.
- Si valida `interleaving_strategy` con Zod enum/literal: agregar `.transform()` previo que mappee `"parallel" → "round_robin"`. Si valida con `z.string()` libre: agregar `.transform()` igualmente para no dejar contaminar el form luego.
- Si el schema no valida la strategy hoy: NO agregar validación nueva (memoria `feedback_separate_responsibilities` — scope creep). En su lugar, agregar el saneamiento solo en el helper `loadLastStoryRequest()` de `lib/api.legacy.ts` con un comment explicando por qué.

**Tests**:
- Test del schema: parsear localStorage con `interleaving_strategy: "parallel"` devuelve `"round_robin"`.
- Test del schema: cualquier otra strategy (`sequential`, `weighted_round_robin`, `random`, `llm`) pasa intacta.

**Verificar**:
- `cd frontend && pnpm typecheck && pnpm test` verdes.

**Commit**: `fix(fe): migracion defensiva localStorage interleaving_strategy "parallel" → "round_robin"`

---

### T8 — CO-24: calibración empírica

**Hacer**:
- Agregar al inicio de "Pendientes" en `docs/process/carry-over.md` un **CO-24** con:
  - **Estado**: pendiente, parte del scope completo de la rama actual diferido.
  - **Diagnóstico**: los `ROLE_ATTRIBUTE_PROFILES` y `ROLE_ATTRIBUTE_WEIGHTS` son primera aproximación heurística sin validar contra datos. Igual los `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS`.
  - **Plan tentativo** (3 pasos):
    1. **Bench fijo**: seleccionar N plots de ejemplo + M configs de pesos (incluyendo la actual como baseline) + corpus de chars con atributos variados.
    2. **Run**: generar K cuentos por config × plot, evaluar con LaaJ (5 dimensiones), agregar promedio por config.
    3. **Iterar**: ajustar pesos en función de las dims que más bajaron (ej. si `desarrollo_personajes` baja con pesos uniformes, subir peso de `carisma` en roles centrales).
  - **Salida esperada**: dict actualizado de `ROLE_ATTRIBUTE_*` + reporte breve en `docs/research/` mostrando deltas vs baseline.
  - **Dueño tentativo**: Sofi (autora de los commits originales).
  - **Bloqueante**: no — los pesos heurísticos actuales generan cuentos coherentes; la calibración es para optimizar.

**Commit**: `docs(process): CO-24 — calibración empírica de ROLE_ATTRIBUTE_* y WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS`

---

### T9 — Verify final + PR description

**Hacer**:
1. `docker compose exec web pytest tests/unit/ -v` → todo verde.
2. `docker compose exec web ruff check src/story_engine/aois/` → 0 errors.
3. `docker compose exec web ruff format --check src/story_engine/aois/` → 0 changes pending.
4. `docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth` → 0 errors (canarios sin tocar pero verificar que no rompí imports).
5. `cd frontend && pnpm typecheck && pnpm lint && pnpm test && pnpm build` → todo verde.
6. Smoke manual: `docker compose up --build`, generar cuento en `/requerimiento` mode 4 con character attributes → verificar que `assign_names_by_attributes` corre sin errores y los logs `debug` aparecen estructurados.
7. Actualizar PR description de #60 con:
   - Resumen de los 3 commits originales (one-liner cada uno).
   - Lo cerrado en este PR: cleanup, +25 tests, FE migration, docs.
   - **Nota explícita**: "Scope mediano. La calibración empírica de `ROLE_ATTRIBUTE_*` y `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` con datos del LaaJ queda como CO-24 follow-up — ver `docs/process/carry-over.md`."
   - Link al CO-24.
8. Esperar OK explícito del usuario antes de `gh pr merge` (memoria `feedback_merge_authorization`).

**Sin commit propio** (es verify + edit de PR description vía `gh pr edit`).

---

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Tests con `mock_llm_client` rompen porque el fixture no está al alcance de `tests/unit/story_engine/`. | Confirmar en T4 antes que `conftest.py` raíz expone el fixture global (mirar `tests/unit/conftest.py`). Si no, agregar `conftest.py` local con re-export. |
| El smoke script `check_character_assignment_comprehensive.py` rompe tras T1 si los `print()` se borraron del módulo (el script importa funciones del módulo). | El script no consume los `print()` — los hace por su lado. T1 solo toca el método `assign_names_by_attributes`, los del script viven aparte. Confirmar leyendo el script antes de T1. |
| Tests de `weighted_round_robin` revelan bugs en el implementador (cuotas off-by-one, edge case AOI vacío). | T6 va antes de cerrar el PR; si aparece bug → corregir en commit aparte `fix(story_engine): ...` antes de T9. |
| Migración FE rompe tests existentes que carguen "parallel" cached. | Tests del schema en T7 cubren el caso transformado; verificar también los tests existentes de `last-story-request` (si existen) no asumen el valor literal. |
| El `mypy strict` de los módulos canario rompe por algún import accidental. | T9 step 4 corre mypy explícito; si rompe, corregir tipos en commit aparte. No bajar strict. |

---

## Checklist pre-merge

```
[ ] T0 SDD commit + push + asociado a PR #60 (ya creado)
[ ] T1-T9 commits Conventional, cada uno con ruff/tests/typecheck verdes
[ ] Criterios de éxito de spec.md (10) cumplidos
[ ] CO-24 abierto y documentado
[ ] PR description actualizada con resumen + nota de scope + link a CO-24
[ ] Smoke manual de generación mode 4 con attributes verde
[ ] OK explícito del usuario antes de `gh pr merge` (memoria `feedback_merge_authorization`)
```

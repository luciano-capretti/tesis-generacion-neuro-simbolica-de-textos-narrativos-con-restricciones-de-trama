# Tasks: feat — AOIs interleaving + role matching (cierre de quality pass)

> Fase: **TASKS**
> Rama: `feat/aois-interleaving-and-role-matching` · PR: #60
> Spec: `./spec.md` · Plan: `./plan.md`

---

## T0 — SDD trio + asociar a PR #60  ⚡ va primero

**Hacer**:
1. `git add docs/specs/2026-05-19-feat-aois-interleaving-and-role-matching/{spec.md,plan.md,tasks.md}`
2. `git commit -m "docs(specs): SPECIFY+PLAN+TASKS del feat AOIs interleaving + role matching"`
3. `git push` (la rama y el PR #60 ya existen).

**Criterio**: PR #60 muestra el commit SDD como nuevo en su lista.

---

## T1 — Cleanup `print()` → `logger.debug` en `character_assigner.py`

**Hacer**:
1. Agregar al top de `src/story_engine/aois/character_assigner.py`:
   ```python
   import logging
   logger = logging.getLogger(__name__)
   ```
2. Reemplazar los `print(...)` del método `assign_names_by_attributes` (líneas ~187, 207, 210, 213, 216, 219 del estado actual) por:
   ```python
   logger.debug(
       "Asignando personajes en span",
       extra={"aoi": aoi_name, "span": span.name},
   )
   # ... y para cada rol asignado:
   logger.debug(
       "Personaje asignado a rol",
       extra={
           "aoi": aoi_name, "span": span.name, "role": role,
           "assigned_name": assigned_char.name, "distance": round(distance, 2),
           "role_profile": role_profile.model_dump(),
           "char_profile": assigned_char.attributes.model_dump(),
           "role_weights": role_weights,
       },
   )
   ```
3. NO tocar `tools/experiments/check_character_assignment_comprehensive.py` (CLI exploratorio, sus `print()` siguen).

**Verificar**:
- `docker compose exec web ruff check src/story_engine/aois/character_assigner.py` → 0 errors.
- `docker compose exec web ruff format src/story_engine/aois/character_assigner.py` → no changes.
- `grep -n "print(" src/story_engine/aois/character_assigner.py` → 0 matches.

**Commit**: `refactor(story_engine): print() → logger.debug en character_assigner (extras estructurados)`

---

## T2 — Docstring de `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS`

**Hacer**:
1. En `src/story_engine/aois/schema_generator.py:14-22`, reemplazar el comment corto por un docstring de bloque tipo:
   ```python
   # Pesos fijos para la estrategia weighted_round_robin.
   #
   # Cada peso representa cuántos plot spans CONSECUTIVOS toma un AOI cuando
   # le toca su turno en el round-robin. Por ejemplo, con pesos {"X": 2, "Y": 1}
   # y AOIs [X, Y, X], el orden de spans queda: X.0, X.1, Y.0, X.2, X.3.
   #
   # Por qué estos 4 AOIs tienen peso 2 (decisión narrativa de Sofi, 2026-05-18):
   # son AOIs cuya estructura interna ya forma una pareja secuencial (setup +
   # resolución, conflicto + cierre, etc.). Romperlos con un round-robin estricto
   # de 1-1 destruye el mini-arco; tomar 2 spans seguidos preserva la lógica
   # interna del AOI mientras se intercala con otros.
   #
   # AOIs sin entry usan peso 1 (default round-robin clásico).
   #
   # Calibración empírica de estos pesos vs el LaaJ → CO-24.
   WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS: dict[str, int] = {
       "RAGS 2 RICHES": 2,
       "RELENTING GUARDIAN": 2,
       "SHIFTING LOVE": 2,
       "UNRELENTING GUARDIAN": 2,
   }
   ```
2. Confirmar `_resolve_weight_quota` existe y devuelve `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS.get(aoi_name, 1)`.

**Verificar**:
- `ruff format --check src/story_engine/aois/schema_generator.py` → clean.
- `pytest tests/unit/story_engine/aois/ -v` (si ya hay tests previos) → verde.

**Commit**: `docs(story_engine): documentar WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS (justificación narrativa)`

---

## T3 — Documentar prompt LLM en `docs/prompts/prompts-live.md`

**Hacer**:
1. Leer `docs/prompts/prompts-live.md` para entender estructura existente.
2. Agregar (o ampliar si existe) sección **"Interleaving LLM (modes 1/2 con `interleaving_strategy="llm"`)"** que incluya:
   - Contexto: cuándo se usa (mode 1 y 2 cuando el user/admin elige `strategy="llm"` en lugar de heurísticas).
   - Template literal del prompt (copy-paste de `src/story_engine/aois/prompts.py:91-118` post-commit `a6fc4eb`).
   - Inputs esperados: lista JSON de spans con `id`, `name`, `description`, `axis_of_interest`.
   - Output esperado: JSON array de strings (ids) en el orden elegido.
   - Modelo: provider configurable via argumento `llm_provider`; default cae al provider de settings.
   - Ejemplo concreto: el del template ya lo trae, citarlo.
   - Link al código: `src/story_engine/aois/prompts.py:91`.

**Verificar**:
- Markdown válido, links absolutos relativos al repo root.

**Commit**: `docs(prompts): documentar template del prompt LLM de interleaving (mode 1/2)`

---

## T4 — Tests de `character_attributes`

**Crear**:
- `tests/unit/story_engine/__init__.py` (si no existe).
- `tests/unit/story_engine/aois/__init__.py`.
- `tests/unit/story_engine/aois/test_character_attributes.py` con los ~12 tests del plan §T4.

**Estructura del test file**:
```python
from src.story_engine.aois.character_attributes import (
    Character, CharacterAttributes, assign_roles_bipartite,
    calculate_attribute_distance, get_best_character_for_role,
    get_role_attribute_weights, get_role_profile,
    DEFAULT_ROLE_PROFILE, ATTRIBUTE_NAMES,
)

def _make_char(name: str, **kwargs: int) -> Character:
    """Factory local: defaults a 3 en cada atributo, override por kwarg."""
    defaults = {n: 3 for n in ATTRIBUTE_NAMES}
    defaults.update(kwargs)
    return Character(name=name, attributes=CharacterAttributes(**defaults))

# Tests siguen ↓
```

**Tests a implementar** (~12):
1. `test_calculate_attribute_distance_simetrica`
2. `test_calculate_attribute_distance_iguales_es_cero`
3. `test_calculate_attribute_distance_peso_cero_ignora_atributo`
4. `test_calculate_attribute_distance_weighted_difiere_de_unweighted`
5. `test_get_role_profile_conocido` (ej. `"hero"`)
6. `test_get_role_profile_desconocido_devuelve_default`
7. `test_get_role_profile_case_insensitive`
8. `test_get_role_attribute_weights_completa_con_defaults`
9. `test_assign_roles_bipartite_dp_es_optimo` — construir caso donde greedy se equivoca y DP no.
10. `test_assign_roles_bipartite_greedy_fallback` (n_chars > 15, mide < 1s).
11. `test_assign_roles_bipartite_sin_suficientes_chars` (ValueError).
12. `test_get_best_character_for_role_usa_pesos`.

**Verificar**:
- `docker compose exec web pytest tests/unit/story_engine/aois/test_character_attributes.py -v` → 12/12 verde.
- `docker compose exec web pytest tests/unit/story_engine/aois/test_character_attributes.py --cov=src.story_engine.aois.character_attributes --cov-report=term-missing` → coverage ≥ 90% del módulo.

**Commit**: `test(story_engine): tests de character_attributes (distancia ponderada + bipartite)`

---

## T5 — Tests de `character_assigner`

**Crear**: `tests/unit/story_engine/aois/test_character_assigner.py` con los ~8 tests del plan §T5.

**Fixture base**:
- 1-2 PlotSchemas mini construidos a mano (1-2 AOIs, 2-3 spans, 3-4 roles distintos).
- Importar AOIs reales del registry para que `aoi_dict[aoi_name]` no falle.

**Tests a implementar** (~8):
1. `test_assign_names_consistencia_intra_aoi`
2. `test_assign_names_variacion_inter_aoi`
3. `test_assign_names_allow_reuse_false`
4. `test_assign_names_allow_reuse_false_sin_chars_suficientes_falla` (ValueError + mensaje)
5. `test_assign_names_lista_vacia_falla` (ValueError)
6. `test_assign_names_by_attributes_mode4` (happy path, seed=42, asignación determinística)
7. `test_assign_names_by_attributes_span_con_mas_roles_que_chars` (fallback greedy)
8. `test_assign_names_by_attributes_loguea_con_extras` — usar `caplog` (`pytest`) con `caplog.set_level(logging.DEBUG)` y verificar al menos 1 record con `extra={"aoi": ..., "role": ..., "assigned_name": ...}`.

**Verificar**:
- `pytest tests/unit/story_engine/aois/test_character_assigner.py -v` → 8/8.

**Commit**: `test(story_engine): tests de character_assigner (intra-AOI + assign by attributes + caplog)`

---

## T6 — Tests de `schema_generator`

**Crear**: `tests/unit/story_engine/aois/test_schema_generator.py` con los ~10 tests del plan §T6.

**Fixtures**:
- `_make_aoi(name, n_spans, weight=None)` helper local.
- Para test del modo `llm`: usar fixture global `mock_llm_client` (confirmar exposición en `tests/unit/conftest.py` o agregar `conftest.py` local con re-export).

**Tests a implementar** (~10):
1. `test_interleave_sequential_respeta_orden_interno`
2. `test_interleave_round_robin_alterna`
3. `test_interleave_random_es_reproducible_con_seed`
4. `test_interleave_weighted_round_robin_un_solo_aoi`
5. `test_interleave_weighted_round_robin_peso_explicito_toma_2_seguidos`
6. `test_interleave_weighted_round_robin_peso_default_es_1`
7. `test_interleave_weighted_round_robin_aoi_agotado_se_excluye`
8. `test_interleave_weighted_round_robin_lista_vacia`
9. `test_generate_schema_parallel_strategy_removed_lanza_value_error` (mensaje incluye "no reconocida" + lista de strategies válidas)
10. `test_generate_schema_llm_strategy_con_mock` — configurar `mock_llm_client.complete` para devolver `'["AOI1::0","AOI2::0","AOI2::1","AOI1::1"]'`, validar que el schema resultante tenga los spans en ese orden.

**Verificar**:
- `pytest tests/unit/story_engine/aois/test_schema_generator.py -v` → 10/10.
- Si test 10 falla por `mock_llm_client` no disponible: agregar `tests/unit/story_engine/conftest.py` con re-export desde el conftest raíz.

**Commit**: `test(story_engine): tests de schema_generator (interleaving strategies + LLM mock)`

---

## T7 — FE: migración defensiva localStorage

**Hacer**:
1. Leer `frontend/src/schemas/last-story-request.ts`.
2. Identificar si valida `interleaving_strategy`:
   - **Si sí (con enum/literal/string)**: agregar `.transform()` antes de devolver el objeto parseado, que mapea `"parallel" → "round_robin"`.
   - **Si no valida**: NO sumar validación nueva en el schema (scope creep). En su lugar, agregar saneamiento en el helper `loadLastStoryRequest()` de `frontend/src/lib/api.legacy.ts` con `if (data?.interleaving_strategy === "parallel") data.interleaving_strategy = "round_robin";` + comment explicando por qué.
3. Tests:
   - Si tocaste el schema: test en `last-story-request.test.ts` (crear si no existe) verifica el mapeo.
   - Si tocaste el helper: test en `frontend/src/lib/api.legacy.test.ts` (crear si no existe) o `test/render.tsx` test similar.

**Verificar**:
- `cd frontend && pnpm typecheck && pnpm lint && pnpm test` → todo verde.

**Commit**: `fix(fe): saneamiento defensivo localStorage interleaving_strategy 'parallel' → 'round_robin'`

---

## T8 — CO-24 en carry-over

**Hacer**:
- Editar `docs/process/carry-over.md`, agregar al inicio de "## Pendientes" un bloque nuevo:

```markdown
### CO-24 — Calibración empírica de pesos del story engine (origen: PR #60)

**Estado**: pendiente. **Parte del scope completo del feat AOIs interleaving + role matching, diferido del PR #60 (que cerró el scope mediano).**

**Diagnóstico**: los siguientes 3 dicts viven hoy con valores heurísticos sin validar contra datos:
- `ROLE_ATTRIBUTE_PROFILES` (~40 roles × 5 atributos) en `src/story_engine/aois/character_attributes.py`.
- `ROLE_ATTRIBUTE_WEIGHTS` (~40 roles × 5 pesos) en el mismo archivo.
- `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` (4 AOIs con peso 2) en `src/story_engine/aois/schema_generator.py`.

Los cuentos generados son coherentes con la heurística actual, pero no hay evidencia empírica de que estos sean los pesos que **maximizan** la calidad del cuento generado (medida via LaaJ en sus 5 dimensiones).

**Plan tentativo**:
1. **Bench fijo**: seleccionar N plots de ejemplo (3-5) + M configs de pesos a comparar (incluyendo la actual como baseline) + corpus de chars con atributos variados.
2. **Run**: generar K cuentos (≥3) por (config × plot), evaluar con LaaJ (5 dimensiones), agregar promedio por config.
3. **Iterar**: ajustar pesos en función de qué dimensiones bajaron vs baseline. Ej.: si `desarrollo_personajes` cae con weights uniformes, subir `carisma` en roles centrales del AOI.
4. **Salida**: dict actualizado + reporte breve en `docs/research/` con tabla de deltas.

**Bloqueante**: no — los pesos heurísticos actuales generan cuentos coherentes; esto es optimización, no fix de bug.

**Dueño tentativo**: Sofi (autora de los commits originales del feat).

---
```

**Commit**: `docs(process): CO-24 — calibración empírica de ROLE_ATTRIBUTE_* y WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS`

---

## T9 — Verify final + PR description

**Hacer**:
1. `docker compose exec web pytest tests/unit/ -v` → todo verde (no rompí lo existente).
2. `docker compose exec web ruff check src/story_engine/aois/` → 0 errors.
3. `docker compose exec web ruff format --check src/story_engine/aois/` → 0 changes pending.
4. `docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth` → verde (canarios sin tocar).
5. `cd frontend && pnpm typecheck && pnpm lint && pnpm test && pnpm build` → todo verde.
6. Smoke manual con docker corriendo:
   - Generar cuento en `/requerimiento` mode 4 con character attributes definidos.
   - Verificar logs de `web` container que aparecen `logger.debug` con `extra={...}` estructurado.
   - Confirmar que el cuento se persistió OK en la DB (story_generation + document + features + judge eval).
7. `gh pr edit 60 --body "$(cat <<'EOF' ... EOF)"` con la nueva descripción que incluya:
   - Los 3 commits originales (one-liner cada uno).
   - Lo cerrado en este PR: cleanup `print()`, +30 tests, FE migration, docs vivas del prompt y de los pesos.
   - **Nota explícita**: "Scope mediano. La calibración empírica de `ROLE_ATTRIBUTE_*` y `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` con datos del LaaJ queda como CO-24 follow-up — ver `docs/process/carry-over.md`."
   - Link al CO-24.
   - Test plan checklist con los 6 puntos del §"Verify final".
8. **No mergear sin OK explícito del usuario** (memoria `feedback_merge_authorization`).

**Sin commit propio** (es verify + `gh pr edit`).

---

## Resumen de commits esperados

```
T0  docs(specs): SPECIFY+PLAN+TASKS del feat AOIs interleaving + role matching
T1  refactor(story_engine): print() → logger.debug en character_assigner (extras estructurados)
T2  docs(story_engine): documentar WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS (justificación narrativa)
T3  docs(prompts): documentar template del prompt LLM de interleaving (mode 1/2)
T4  test(story_engine): tests de character_attributes (distancia ponderada + bipartite)
T5  test(story_engine): tests de character_assigner (intra-AOI + assign by attributes + caplog)
T6  test(story_engine): tests de schema_generator (interleaving strategies + LLM mock)
T7  fix(fe): saneamiento defensivo localStorage interleaving_strategy 'parallel' → 'round_robin'
T8  docs(process): CO-24 — calibración empírica de ROLE_ATTRIBUTE_* y WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS
```

9 commits totales (T9 no commitea).

## Acceptance final

```
[ ] T0..T8 commiteados y pusheados al PR #60
[ ] 10 criterios de éxito del spec cumplidos
[ ] +30 tests pytest nuevos pasando (12 + 8 + 10)
[ ] Cero `print()` en `src/story_engine/aois/character_assigner.py`
[ ] ruff + format + typecheck + tests + build verdes
[ ] CO-24 abierto en `docs/process/carry-over.md`
[ ] PR description actualizada con scope + nota de CO-24
[ ] Smoke manual de generación mode 4 verificado por el usuario
[ ] OK explícito del usuario antes de `gh pr merge`
```

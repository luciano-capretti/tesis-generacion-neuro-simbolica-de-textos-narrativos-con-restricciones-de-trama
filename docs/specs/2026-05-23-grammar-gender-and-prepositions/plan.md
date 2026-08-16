# Plan: Concordancia de género + preposición separada del objeto

> Plan de implementación para [`./spec.md`](./spec.md). Ejecuta los 14 criterios de éxito con cambios chicos, secuenciales y verificables uno a uno (TDD parcial: tests A5 antes del despachador de género; tests de género al final).

## Componentes y dependencias

| Componente | Tipo | Lo que necesita | Lo que produce |
|---|---|---|---|
| `src/story_engine/aois/grammar.py` | Módulo existente | — | `OBJETOS_POR_ATOM` con TypedDict, `VERBOS_FEM_POR_ATOM` nuevo, `Hero` NamedTuple, `verbo/predicado/interactiva_oracion` con kwarg `gender`, `_infer_gender` + `NAMES_TO_GENDER`, demo actualizado |
| `src/story_engine/aois/character_attributes.py` | Pydantic model | — | `Character` gana `gender: Literal["m","f","x"] | None = None` |
| `src/story_engine/aois/schemas.py` | Pydantic models | — | `CharacterAttributesSchema` + `CharacterWithAttributesSchema` ganan `gender` opcional; `PlotSchema` gana `character_genders: dict[str, Gender] | None = None` |
| `src/story_engine/schemas.py` | Pydantic models | — | `CharacterDescriptionSchema` (y cualquier otro que exponga character data en `StoryRequest`) gana `gender` opcional |
| `src/story_engine/aois/character_assigner.py` | Lógica | `Character.gender`, `_infer_gender` | Populate `schema.character_genders` en ambos paths (random + by_attributes) |
| `src/story_engine/aois/text_generator.py` | Caller | `Hero`, `interactiva_oracion`, `schema.character_genders` | Construye `list[Hero]` consultando `schema.character_genders` con fallback a `_infer_gender` |
| `tests/unit/story_engine/aois/test_grammar_coverage.py` | Test existente | `VERBOS_FEM_POR_ATOM` | + `test_fem_entries_correspond_to_real_atoms` |
| `tests/unit/story_engine/aois/test_grammar_conjugation.py` | Test existente | `VERBOS_FEM_POR_ATOM` | + invariante `test_fem_differs_from_base_m` parametrizado |
| `tests/unit/story_engine/aois/test_grammar_a5_prep.py` | Test nuevo | `interactiva_oracion`, dicts | Parametrizado sobre 43 atoms × 1/3 heroes: no termina en prep colgante |
| `tests/unit/story_engine/aois/test_grammar_gender.py` | Test nuevo | `Hero`, `interactiva_oracion`, `_infer_gender` | Golden literales f/m/mixed/all-f + tests de inferencia + override explícito |
| `docs/audits/2026-05-19-aoi-grammar-system.md` | Doc existente | — | A5 marcado ✅ Resuelto; nota género cerrada |
| `docs/architecture/aoi-grammar-system.md` | Doc existente | — | §6.1 con shape nuevo de OBJETOS_POR_ATOM + `Hero`; §6.3 limitaciones actualiza |

**Puntos delicados**:

- `OBJETOS_POR_ATOM` cambia de `dict[tuple, str]` a `dict[tuple, ObjetoEntry]`. Cualquier consumer fuera de `predicado()` rompe. Mitigación: grep previo (R1) — el único consumer hoy es `predicado()` mismo.
- `PlotSchema` gana un campo opcional. Pydantic v2 acepta deserializar sin él (defaults a None). Pero si algún test asume strict mode o `model_dump(exclude_defaults=True)` cambia, hay sorpresa. Mitigación: ejecutar el suite completo post-T7.
- El campo `gender` en los schemas Pydantic expuestos al OpenAPI agrega un property nuevo en el contrato API. Es backwards-compatible (opcional con default None) pero aparece en el OpenAPI gen del FE. Documentar en `notas.md`.

## Orden de implementación (TDD parcial)

```
1. T0   Pre-flight: branch sanity + greps de consumers
2. T1   Refactor OBJETOS_POR_ATOM a {frase, prep_complemento} + predicado() acomoda
3. T2   Smoke gate: suite pasa (sin cambios observables aún)
4. T3   Tests A5 anti-prep-colgante (verde tras T1)
5. T4   Hero NamedTuple + verbo/predicado con kwarg gender (default 'm')
6. T5   VERBOS_FEM_POR_ATOM con entradas para participios variables
7. T6   _infer_gender + NAMES_TO_GENDER dict ad-hoc
8. T7   Character.gender + schemas API + PlotSchema.character_genders
9. T8   character_assigner populate character_genders (ambos paths)
10. T9  text_generator construye list[Hero] usando schema.character_genders o inferencia
11. T10 interactiva_oracion: signature pasa a list[Hero] + dispatcher decide género plural; wrappers oracion* construyen Hero(name, None)
12. T11 Tests de género: extender coverage/conjugation + nuevos golden + inferencia
13. T12 Demo main() + audit + reference doc
14. T13 Smoke full + lint + format
15. T14 Commit único + push + PR
```

**Por qué este orden**:
- T1+T3 cierran A5 primero, sin tocar género — risk-isolation. Si A5 rompe algo, lo aislamos.
- T4-T6 introducen género solo en grammar.py interno, sin tocar el flow externo. Compilable y testeable de forma aislada.
- T7-T9 propagan al schema + assigner + text_generator. Es donde más riesgo de regresión hay (test suite completo).
- T10 cambia la API pública de `interactiva_oracion`. Wrappers absorben el cambio para mantener backcompat.
- T11 cubre la dimensión de género ya con todo el flow conectado.

## Decisiones arquitectónicas

### D1 — `TypedDict` para `ObjetoEntry` (vs dataclass/Pydantic)

```python
class ObjetoEntry(TypedDict):
    frase: str
    prep_complemento: str | None
```

TypedDict: cero overhead runtime (es dict), buena introspección con mypy, JSON-serializable trivial. Pydantic sería overkill para un dict léxico estático. Dataclass sumaría runtime cost sin beneficio.

### D2 — `VERBOS_FEM_POR_ATOM` separado, no expansión de `VERBOS_POR_ATOM`

Mantiene `VERBOS_POR_ATOM` como source-of-truth del masculino base (43 entradas con sg/pl). `VERBOS_FEM_POR_ATOM` solo lista las ~10 entradas con participio variable (`"es secuestrado"` → `"es secuestrada"`). Fallback chain en `verbo(..., gender="f")`: fem si existe → base m.

**Ventaja**: refleja la realidad lingüística (la mayoría de verbos en presente no cambian por género). Evita duplicación masiva. Test de cobertura se simplifica.

**Costo**: una llamada extra de dict lookup cuando `gender="f"`. Insignificante.

### D3 — `PlotSchema.character_genders` como side-channel (vs cambiar `PlotAtom.characters`)

`PlotAtom.characters: dict[str, str]` (role → nombre) se mantiene. Agregar un campo `character_genders: dict[str, Gender] | None = None` en `PlotSchema` es menos invasivo: no toca `PlotAtom`, no rompe consumers del schema, y el lookup en `text_generator` es directo por nombre.

**Alternativa descartada**: cambiar `PlotAtom.characters` a `dict[str, Hero]`. Rompería todos los consumers (`character_assigner`, tests, posibles otros) y forzaría a populate `Hero` en todos los call-sites incluso cuando no se usa género.

### D4 — Inferencia heurística vive en `grammar.py` (vs lib externa, vs config)

`_infer_gender(name) -> Gender` en `grammar.py` con dict `NAMES_TO_GENDER` y regla `endswith("a") → f`. Razones:
- Cero dependencia externa.
- El dict es chico (~30-40 nombres), curable a mano.
- Documentar limitaciones (Cruz/Alex/René) en `notas.md`.

### D5 — `Hero` como `NamedTuple` (vs dataclass, vs Pydantic)

```python
class Hero(NamedTuple):
    name: str
    gender: Gender | None = None
```

NamedTuple: inmutable, liviano, hashable, sin runtime overhead. Para una estructura de 2 fields sin lógica, es la opción más idiomática.

**Alternativa descartada**: `@dataclass(frozen=True)` aporta lo mismo con más boilerplate. Pydantic sería overkill (no necesitamos validación runtime).

### D6 — Plural mixto = masculino (regla clásica español)

Implementación: `all_f = all(h.gender == "f" for h in heroes)`. Si todos f → `f`; sino → `m`. Es la regla estándar y la que el LLM downstream parchea consistentemente.

### D7 — `Character.gender` opcional con default `None`

Cero breaking change para:
- Callers existentes que crean `Character(name=..., attributes=...)` sin `gender`.
- Frontends que mandan `character_attributes` sin `gender` en el body del POST `/api/story`.
- Tests existentes.

El campo aparece en el OpenAPI generado, pero como opcional. Los FE actuales lo ignoran.

### D8 — Audit + reference doc en el mismo commit

Mismo patrón que PR #76 y PR #74 (D5 de su plan). Single source of truth sincronizado.

## Riesgos y mitigaciones

| # | Riesgo | Impacto | Mitigación |
|---|---|---|---|
| R1 | Algún consumer fuera de scope importa `OBJETOS_POR_ATOM` esperando `dict[tuple, str]` | Test/runtime rompe silenciosamente | T0: `grep -rn "OBJETOS_POR_ATOM" src/ tests/ tools/`. Validar que solo aparece en `grammar.py` (consumer = `predicado()` interno) y en `test_grammar_coverage.py` (test que se actualiza). |
| R2 | Algún test asertea string literal de gramática y rompe al cambiar el shape de OBJETOS | Suite rojo | Improbable (PR #76 verificó que no había tests literales del LLM output). T2 lo re-verifica con smoke gate post-T1. |
| R3 | Agregar `gender` opcional a Pydantic models con default None rompe deserialización de schemas viejos persistidos | Migración silenciosa | Pydantic v2 ignora keys faltantes en campos opcionales (`Field(default=None)`). Backwards-compatible. T7 lo valida con import + parse de un PlotSchema viejo. |
| R4 | `text_generator` recibe `PlotSchema` sin `character_genders` (todos los presets pre-cambio) | AttributeError | Default `None`; código de `text_generator` chequea explícito y cae a `_infer_gender`. Test parametrizado cubre. |
| R5 | El test `test_a5_no_prep_colgante` parametrizado sobre 43 atoms encuentra casos donde la frase del objeto termina naturalmente en preposición de manera intencional (ej. "una tarea difícil otorgada por") | Falso positivo en el test | Sí, esto va a pasar para los atoms tipo TASK/TaskSet ("una tarea difícil otorgada **por** [setter]") y CALL TO ACTION REWARD/Call ("un llamado a la acción **de** [caller]"). Solución: esos casos van con `frase: ""` y `prep_complemento: "por"`, así sin complemento humano la frase queda solo en `""` (vacío, no se imprime). Re-curar manualmente las 43 entradas en T1 para distinguir frase-fija vs prep-de-complemento. |
| R6 | `assign_names` (path random sin attributes) no tiene `Character.gender` para consultar — debe inferir | Inferencia siempre activa en este path | Documentado en spec (supuesto 7). Test cubre. |
| R7 | El verbo invariante (`"parte"`) no tiene entry en `VERBOS_FEM_POR_ATOM`. Llamada `verbo(..., gender="f")` cae al base masculino → `"parte"`. Correcto pero no obvio | Confusión del lector | Comment explícito en `verbo()` aclarando que ausencia de entry fem = invariante en español. |
| R8 | El cambio de signature de `interactiva_oracion(heroes: list[str])` → `list[Hero]` es breaking | Tests/callers existentes rompen | Los wrappers `oracionUnicoSujeto/Dos/Multiple` absorben el cambio: ellos siguen recibiendo `str` y construyen `Hero(name, None)` internamente. El único caller no-wrapper (text_generator) se actualiza en T9. Cero callers externos rompen. |
| R9 | Cambio de tipo en el contrato OpenAPI del POST `/api/story` (campo opcional gender en character_attributes) podría requerir regenerar `frontend/src/types/api.gen.ts` | Type errors en FE | El field es opcional. El FE no lo manda. El codegen del FE lo refleja como `gender?: 'm' | 'f' | 'x' | null` en el body type. Backcompat estricto. Documentar en `notas.md` que el FE puede regenerar types sin cambios funcionales. |

## Paralelizable vs secuencial

Secuencial. T1-T3 son atómicas (A5 puro), T4-T6 son atómicas (género en grammar.py puro), T7-T9 cascade (propagación al flow). Solo T11 (tests) podría paralelizarse pero el costo de coordinación supera el beneficio.

| Paso | Bloquea a |
|---|---|
| T0 (pre-flight) | T1 |
| T1 (OBJETOS shape) | T2, T3 |
| T2 (smoke gate) | T3 |
| T3 (tests A5) | T4 |
| T4 (Hero + signatures) | T5, T6, T10 |
| T5 (VERBOS_FEM) | T11 |
| T6 (_infer_gender) | T9, T11 |
| T7 (schemas) | T8 |
| T8 (assigner) | T9 |
| T9 (text_generator) | T10 |
| T10 (dispatcher) | T11 |
| T11 (tests gender) | T12 |
| T12 (docs + demo) | T13 |
| T13 (smoke full) | T14 |

## Checkpoints de verificación

| Checkpoint | Comando | Esperado |
|---|---|---|
| Pre-T1 (R1) | `grep -rn "OBJETOS_POR_ATOM" src/ tests/ tools/` | Solo `grammar.py` + `test_grammar_coverage.py` |
| Pre-T1 (Character.gender no existe) | `grep -n "gender" src/story_engine/aois/character_attributes.py` | 0 matches |
| Post-T1 (shape) | `python -c "from src.story_engine.aois.grammar import OBJETOS_POR_ATOM; assert all(isinstance(v, dict) and 'frase' in v and 'prep_complemento' in v for v in OBJETOS_POR_ATOM.values())"` | Sin error |
| Post-T1 (no prep colgante en sg sin complemento) | `python -c "from src.story_engine.aois.grammar import interactiva_oracion, Hero; assert not interactiva_oracion('SHIFTING LOVE', 'LoveShift', 'LoveShift', [Hero('Ana')]).rstrip('.').endswith(('por', 'con', 'a'))"` | Sin error (post T4 con Hero) |
| Post-T2 | `pytest tests/unit/story_engine/ -v` | 100% verde (397 ± 2 = baseline) |
| Post-T3 (tests A5) | `pytest tests/unit/story_engine/aois/test_grammar_a5_prep.py -v` | Todos verdes |
| Post-T4 (Hero importable) | `python -c "from src.story_engine.aois.grammar import Hero; assert Hero('Ana').gender is None"` | Sin error |
| Post-T5 (fem entries) | `python -c "from src.story_engine.aois.grammar import VERBOS_FEM_POR_ATOM; assert ('KIDNAPPING','Abduction','Abduction') in VERBOS_FEM_POR_ATOM; assert VERBOS_FEM_POR_ATOM[('KIDNAPPING','Abduction','Abduction')]['sg'] == 'es secuestrada'"` | Sin error |
| Post-T6 (inferencia) | `python -c "from src.story_engine.aois.grammar import _infer_gender; assert _infer_gender('Aurelia') == 'f'; assert _infer_gender('Teo') == 'm'; assert _infer_gender('Xavier') == 'm'"` | Sin error |
| Post-T7 (schemas) | `python -c "from src.story_engine.aois.character_attributes import Character; from src.story_engine.aois.schemas import PlotSchema; assert Character.model_fields['gender'].default is None"` | Sin error |
| Post-T8 (assigner populate) | Test que verifica `assigned_schema.character_genders is not None` post-assign | Verde |
| Post-T9 (text_generator) | Test que verifica generate_text con schema con/sin character_genders produce output con concordancia correcta | Verde |
| Post-T10 (dispatcher) | `python -c "from src.story_engine.aois.grammar import interactiva_oracion, Hero; out = interactiva_oracion('KIDNAPPING','Abduction','Abduction', [Hero('Aurelia','f')]); assert 'secuestrada' in out"` | Sin error |
| Post-T11 (tests gender) | `pytest tests/unit/story_engine/aois/test_grammar_gender.py -v` | Todos verdes |
| Post-T13 (smoke full) | `pytest tests/unit/ -m "not slow"` | ≥ 422 passed / 0 failed |
| Post-T13 (lint) | `ruff check` + `ruff format --check` sobre archivos tocados | exit 0 |
| Post-T14 (PR) | `gh pr view <num> --json baseRefName` | `main` |

## Plan de commits

**Per memoria del proyecto**: 1 solo commit con código + tests + docs + SDD.

Mensaje esperado:

```
fix(story_engine): concordancia de genero + preposicion separada del objeto (cierra A5)

OBJETOS_POR_ATOM cambia de dict[tuple, str] a dict[tuple, ObjetoEntry]
con {frase: str, prep_complemento: str | None}. predicado() concatena
'frase' siempre y 'prep_complemento + complemento' solo cuando el caller
pasa complemento humano. Cierra A5: ninguna oracion termina en
preposicion colgante (ej. 'Nora, Teo y Aurelia cambian de amor por.'
se vuelve 'Nora, Teo y Aurelia cambian su amor.').

VERBOS_FEM_POR_ATOM nuevo: dict con las ~10 entradas que tienen
participio variable por genero ('es secuestrada'/'son secuestradas',
'es perdonada'/'son perdonadas', etc.). verbo(..., gender='f') consulta
fem primero con fallback al base masculino. Verbos invariantes en
espanol ('parte', 'lucha', 'conoce') no se duplican.

Hero NamedTuple (name, gender) reemplaza list[str] en
interactiva_oracion. Wrappers oracion* construyen Hero(name, None) por
backcompat estricto. Dispatcher elige genero plural por regla clasica
del espanol: all-f -> f; mixed/all-m -> m generico.

Character.gender (Literal['m','f','x'] | None) agregado como campo
opcional. CharacterAttributesSchema, CharacterWithAttributesSchema,
CharacterDescriptionSchema ganan tambien el campo en sus schemas
Pydantic expuestos al OpenAPI. Backcompat estricto: default None no
afecta requests ni FE.

PlotSchema.character_genders: dict[str, Gender] | None side-channel
para que text_generator pueda decidir genero por nombre. Populate por
ambos paths del assigner (random infiere por nombre; by_attributes
toma Character.gender).

_infer_gender heuristica: dict NAMES_TO_GENDER (~30 nombres
curados de los presets vivos) + regla 'termina en a -> f'. Documenta
limitaciones (Cruz/Alex/Rene).

Tests: extiende coverage (fem entries -> atoms reales) + conjugation
(fem != base m parametrizado) + 2 archivos nuevos: test_grammar_a5_prep
(43 atoms x 1/3 heroes sin prep colgante) + test_grammar_gender
(goldens f/m/mixed/all-f + inferencia + override explicito + verbos
invariantes preservan).

docs/audits: A5 Resuelto + nota genero cerrada.
docs/architecture/aoi-grammar-system.md: §6.1 con shape nuevo y Hero.

SDD: docs/specs/2026-05-23-grammar-gender-and-prepositions/.

Refs: docs/audits/2026-05-19-aoi-grammar-system.md A5 + follow-up genero
de PR #76.
```

## Salida esperada al final del PR

- 1 commit en `fix/grammar-gender-and-prepositions`.
- PR contra `main`.
- ≥ 422/0 tests verdes.
- Ruff limpio.
- `docs/specs/2026-05-23-grammar-gender-and-prepositions/` con spec/plan/tasks (+ notas.md si hay hallazgos).
- A5 cerrado en audit + género documentado.

## Tiempo estimado

- T0 + T0.1 (precondiciones): 10 min.
- T1 (OBJETOS shape + curación 43): 45 min (la decisión per-entry de qué va a `frase` vs `prep_complemento` requiere análisis manual).
- T2 (smoke gate): 5 min.
- T3 (tests A5): 20 min.
- T4 (Hero + signatures): 15 min.
- T5 (VERBOS_FEM 10 entradas): 20 min.
- T6 (_infer_gender + dict): 15 min.
- T7 (schemas Pydantic): 15 min.
- T8 (assigner populate): 20 min.
- T9 (text_generator): 15 min.
- T10 (dispatcher): 15 min.
- T11 (tests gender): 40 min.
- T12 (demo + docs): 15 min.
- T13 (smoke + lint): 10 min.
- T14 (commit + PR): 10 min.

**Total real**: ~270 min (4.5 hs). Margen para imprevistos (R5 re-curación, R8 conflicto wrapper): 60 min extras.

# Plan: Higiene léxica del story_engine

> Plan de implementación para [`./spec.md`](./spec.md). Ejecuta los Criterios de éxito 1–8 con el mínimo cambio quirúrgico posible y orden TDD.

## Componentes y dependencias

| Componente | Tipo | Lo que necesita | Lo que produce |
|---|---|---|---|
| `src/story_engine/aois/grammar.py` | Módulo existente (datos + funciones) | — | dict `verbos` con A1 corregido + dict `objetos` sin la entrada muerta A2 |
| `tests/unit/story_engine/aois/test_grammar_coverage.py` | Test unit nuevo | `list_of_aoi` (registry), `grammar.verbo`, `grammar.objetos` (dict interno) | Asserts de presencia para verbos y objetos |
| `tests/unit/story_engine/aois/test_profile_coverage.py` | Test unit nuevo | `list_of_aoi`, `character_attributes.ROLE_ATTRIBUTE_PROFILES` | Assert de presencia de role en perfil |

**Punto delicado**: el dict `objetos` está dentro de la función `objeto(...)` como local — no es importable. El test de cobertura léxica debe **invocar** `verbo(...)` y `objeto(...)` con cada tupla y comparar el resultado contra el fallback conocido, sin depender de la estructura interna del módulo. Mismo patrón que usa el snippet del spec.

## Orden de implementación (TDD)

```
1. T1  Tests de cobertura (fallan sobre código actual)
       ├─ test_grammar_coverage.py     → detecta A1+A2 + cualquier huérfano latente
       └─ test_profile_coverage.py     → detecta roles huérfanos en AOIs
2. T2  Hallazgos de los tests          → confirmar que sólo A1+A2 quedan (o documentar otros)
3. T3  Fix A1 + A2 en grammar.py       → tests del paso 1 pasan
4. T4  Smoke full suite                → no regresiones cross-domain
5. T5  Lint + format + SDD docs + commit único
```

**Por qué TDD acá**: el spec exige que los tests "detecten" A1/A2 (Criterio 3 implícito en el flujo). Escribirlos después del fix los vuelve confirmación retrospectiva en vez de red de seguridad demostrada.

## Riesgos y mitigaciones

| # | Riesgo | Impacto | Mitigación |
|---|---|---|---|
| R1 | Los tests detectan **más** atoms sin verbo/objeto que A1+A2 | Scope expandido del PR | Documentar hallazgos en `notas.md`; no expandir scope. Solo si es bloqueante (rompe el suite ya verde), abrir issue y decidir con el humano. |
| R2 | Los tests detectan roles huérfanos en AOIs (no listados en `ROLE_ATTRIBUTE_PROFILES`) | Scope expandido | Idem R1. Roles huérfanos hoy caen al neutral `(3,3,3,3,3)`; no rompen runtime, sólo matching subóptimo. Decisión: agregar perfil o documentar. |
| R3 | El test de cobertura léxica falla porque hay entradas con valor `""` legítimas (REPENTANCE, RAGS 2 RICHES) | Falso positivo | Diseño: assert por **presencia de la 3-tupla como key** en `objetos`, no por valor no-vacío. Implementación: parsear el AST o invocar con un sentinel — pero como `objetos` es dict local, lo más limpio es exponer la lista de keys vía una nueva función auxiliar `_get_objetos_keys()` privada, o hacer monkeypatching del dict. **Opción elegida**: refactor mínimo — extraer los dicts `verbos` y `objetos` a constantes module-level (`VERBOS_POR_ATOM` y `OBJETOS_POR_ATOM`) y que `verbo`/`objeto` los consuman. Preserva contrato público. |
| R4 | El refactor de R3 rompe call-sites de `grammar.py` | Regresión silenciosa | Mitigación: `verbo` y `objeto` siguen como funciones públicas con la misma signature y semántica. Sólo se mueve el literal del dict afuera. `text_generator.py` consume solo `oracion*` / `interactivon_oracion`, no toca los dicts directo. |
| R5 | El test de profile coverage falla por roles que SÍ existen pero como variantes (mayúsculas, plural, sinónimos) | Falso positivo | El SUT ya usa `role.lower()` para lookup. El test usa el mismo case-folding. Variantes plural/sinónimo no existen hoy (audit C5 lo nota como gap futuro). |
| R6 | Conflictos al rebasar contra `audit/aoi-grammar-system` cuando se mergee el PR | Operacional | Branch destino es `audit/aoi-grammar-system`, no `main`. La umbrella se rebasa una sola vez al final cuando se mergee a `main`. |

## Decisión arquitectónica: exposición de los dicts léxicos (R3 / R4)

**Estado actual**: `verbos` y `objetos` son dicts locales dentro de `verbo(...)` y `objeto(...)` respectivamente. Se reconstruyen en cada llamada (costo O(1) en Python por interning, pero igual desperdicio).

**Cambio propuesto**: extraer ambos a constantes module-level:

```python
VERBOS_POR_ATOM: dict[tuple[str, str, str], str] = { ... }
OBJETOS_POR_ATOM: dict[tuple[str, str, str] | tuple[str, str], str] = { ... }

def verbo(aoi, span, atom):
    return VERBOS_POR_ATOM.get((aoi, span, atom), VERBOS_POR_ATOM.get((aoi, span), "realiza una acción en"))

def objeto(aoi, span, atom):
    return OBJETOS_POR_ATOM.get((aoi, span, atom), OBJETOS_POR_ATOM.get((aoi, span), ""))
```

**Ventajas**:
- Tests pueden importar el dict directo (`from src.story_engine.aois.grammar import VERBOS_POR_ATOM`) y asertar `(aoi, span, atom) in VERBOS_POR_ATOM` — semántica exacta de "key explícita".
- Sin overhead de reconstruir el dict en cada llamada (microoptimización, pero gratuita).
- Sin cambio en contratos públicos. `text_generator.py` no se entera.

**Costo**: ~30 líneas movidas, indentación cambia. Nada conceptual.

**Alternativa descartada**: monkeypatch desde el test para sacar el dict via `inspect`. Frágil, dependería del AST.

## Paralelizable vs secuencial

Todo secuencial. El PR es chico y los pasos son cortos; no hay ganancia en paralelizar.

| Paso | Bloquea a |
|---|---|
| T1 (tests) | T2 (revisión) |
| T2 (revisión hallazgos) | T3 (fix) |
| T3 (fix) | T4 (smoke) |
| T4 (smoke) | T5 (cierre) |

## Checkpoints de verificación

| Checkpoint | Comando | Esperado |
|---|---|---|
| Tras T1 (tests) | `pytest tests/unit/story_engine/aois/test_grammar_coverage.py tests/unit/story_engine/aois/test_profile_coverage.py -v` | **2 tests fallan** (A1 + A2 detectados); `test_profile_coverage` puede pasar si no hay huérfanos en perfiles |
| Tras T2 (review) | Lectura de los outputs del paso anterior + match contra A1/A2 | Sin hallazgos adicionales o documentados en `notas.md` |
| Tras T3 (fix) | Mismo comando que T1 | **Tests pasan** (verde) |
| Tras T4 (smoke) | `pytest tests/unit/ -m "not slow"` | 329 passed (327 actuales + 2 nuevos), 0 failed |
| Pre-commit | `ruff check src/story_engine/aois/grammar.py tests/unit/story_engine/aois/test_grammar_coverage.py tests/unit/story_engine/aois/test_profile_coverage.py` + `ruff format` | Sin diff post-format, sin warnings |
| Tras commit | `git log --oneline -1` + `git diff main..HEAD --stat` | 1 commit, 3-4 archivos tocados (+spec/plan/tasks docs) |

## Plan de commits

**Per memoria del proyecto**: las 3 fases del SDD (spec + plan + tasks) van en UN SOLO commit con el código que las implementa. NO 3 commits separados.

Commit final esperado, todo junto:

```
fix(story_engine): typos en grammar.py + tests de cobertura léxica/perfiles

- A1: KIDNAPPING/Rescue 'es rescado' → 'es rescatado' (typo iba literal al prompt LLM)
- A2: remover entrada muerta ('RAGS TO RICHES', 'Richness') (residuo de rename inconcluso)
- refactor: extraer dicts léxicos a constantes module-level (VERBOS_POR_ATOM, OBJETOS_POR_ATOM)
- test: cobertura léxica — toda (aoi, span, atom) real tiene key explícita en VERBOS_POR_ATOM y OBJETOS_POR_ATOM
- test: cobertura de perfiles — todo role en characters={} de un PlotAtom existe en ROLE_ATTRIBUTE_PROFILES
- docs(specs): SDD spec+plan+tasks de la feature

Refs: docs/audits/2026-05-19-aoi-grammar-system.md Tier 1 A1+A2+T1.2+T1.3.
```

## Salida esperada al final del PR

- 1 commit en `fix/grammar-coverage-tests-and-typos`.
- PR abierto con base `audit/aoi-grammar-system`, head `fix/grammar-coverage-tests-and-typos`.
- 329/0 tests verdes en `tests/unit/ -m "not slow"`.
- Ruff limpio sobre archivos tocados.
- `docs/specs/2026-05-21-grammar-coverage-tests-and-typos/` con `spec.md`, `plan.md`, `tasks.md` (+ `notas.md` si hubo hallazgos).

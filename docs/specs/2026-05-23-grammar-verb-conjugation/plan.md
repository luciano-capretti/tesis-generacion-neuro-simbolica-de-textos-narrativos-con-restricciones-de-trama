# Plan: Concordancia verbal de número en `grammar.py`

> Plan de implementación para [`./spec.md`](./spec.md). Ejecuta los 12 criterios de éxito con el mínimo cambio quirúrgico posible y orden TDD donde aporta.

## Componentes y dependencias

| Componente | Tipo | Lo que necesita | Lo que produce |
|---|---|---|---|
| `src/story_engine/aois/grammar.py` | Módulo existente (datos + funciones) | — | Dicts `VERBOS_POR_ATOM` con shape `{sg, pl}`, `verbo(..., number)`, `interactiva_oracion` con despachador nuevo, 3 wrappers `oracion*` thin + `@deprecated`. |
| `src/story_engine/aois/text_generator.py` | Caller existente | `interactiva_oracion` con nueva signature | Una sola call por atom: `interactiva_oracion(aoi, span, atom, list(j.characters.values()))`. |
| `tests/unit/story_engine/aois/test_grammar_coverage.py` | Test unit existente | Dict con shape nuevo | Asserts extendidos: presencia de `sg` Y `pl` no vacíos. |
| `tests/unit/story_engine/aois/test_grammar_conjugation.py` | Test unit nuevo | `verbo`, `interactiva_oracion`, dicts | Invariantes parametrizados + 5 golden tests literales. |
| `docs/audits/2026-05-19-aoi-grammar-system.md` | Doc existente | — | A4 marcado ✅ Resuelto, link al spec. |
| `docs/architecture/aoi-grammar-system.md` | Doc existente | — | §6.3 Limitaciones: tachar A4 (concordancia número resuelta), preservar A3/A5. |

**Punto delicado**: `VERBOS_POR_ATOM` cambia de `dict[tuple, str]` a `dict[tuple, dict[VerbForm, str]]`. Cualquier test o consumer que asuma el shape viejo rompe. Mitigación: grep previo (R1) + el único consumer real fuera de `grammar.py` son los tests de cobertura (que se actualizan en este mismo PR).

## Orden de implementación (TDD parcial)

```
1. T0  Pre-flight: grep de consumers + lectura de tests existentes
2. T1  Refactor de la signature de verbo() y dicts (sin cambiar comportamiento aún)
   ├─ T1.1 Definir VerbForm y FALLBACK_VERBO como dict {sg, pl}
   ├─ T1.2 Migrar las 43 entradas de VERBOS_POR_ATOM a {sg, pl}
   └─ T1.3 verbo(aoi, span, atom, number="sg"|"pl") con default="sg" (backward compat)
3. T2  Smoke pre-tests: suite actual sigue verde (cero regresión hasta acá)
4. T3  Extender test_grammar_coverage.py (sg+pl presentes y no vacíos)
5. T4  Nuevo despachador interactiva_oracion + wrappers deprecated
6. T5  Migrar text_generator.py a usar interactiva_oracion(list)
7. T6  Nuevo test_grammar_conjugation.py (invariantes + golden tests)
8. T7  Actualizar main() demo de grammar.py con caso plural
9. T8  Actualizar audit doc + aoi-grammar-system.md
10. T9 Smoke full + lint + format
11. T10 Commit único + push + PR contra main
```

**Por qué TDD parcial**: T3 (test cobertura extendido) sirve como red de seguridad antes de tocar el dispatcher. T6 (test conjugación) se escribe después del refactor — sus invariantes (sg ≠ pl, sujetos coordinados con pl) requieren la API nueva ya operativa. Escribir T6 antes generaría falsos rojos por la signature vieja, no por los bugs.

## Decisiones arquitectónicas

### D1 — `verbo()` default `number="sg"` (backward compat soft)

Mantener la signature compatible con callers que no pasan `number` evita romper código fuera del scope previsto del PR.

```python
def verbo(aoi: str, span: str, atom: str, number: VerbForm = "sg") -> str:
    ...
```

Los wrappers deprecated pasan `number` explícitamente (`"sg"` para Unico/Dos, `"pl"` para Multiple). El default solo importa si alguien llama `verbo(aoi, span, atom)` sin number — ese caller pierde la corrección pero no rompe.

### D2 — `predicado()` también acepta `number`

`predicado` consume `verbo`. Hoy: `partes = [verbo(aoi, span, atom)]`. Después: `partes = [verbo(aoi, span, atom, number=number)]`. La signature pasa a `predicado(..., complemento=None, number="sg")`.

Default `"sg"` por la misma razón que D1.

### D3 — `FALLBACK_VERBO` como dict en lugar de string

Hoy: `FALLBACK_VERBO = "realiza una acción en"`. Pasa a:

```python
FALLBACK_VERBO: dict[VerbForm, str] = {
    "sg": "realiza una acción en",
    "pl": "realizan una acción en",
}
```

Permite que el fallback funcione sin tocar más código.

### D4 — Conjugación manual de las 43 entradas, sin librería

Las 43 conjugaciones se escriben a mano. Reglas operativas para acelerar la curación sin perder calidad:

- Verbos regulares en presente: `-a` → `-an` (`parte` → `parten`), `-e` → `-en` (`vence` → `vencen`).
- Reflexivos: `se X` → `se Xn` (`se reconcilia` → `se reconcilian`), conservando el clítico.
- Compuestos con `es/son`: `es X` → `son Xs` (`es probado` → `son probados`), `es secuestrado` → `son secuestrados`.
- Periphrases: `desea casarse` → `desean casarse`, `vive en pobreza` → `viven en pobreza`.
- Verbos plural-only actuales (`son impedidos`, `logran convencer`, `intentan convencer`, `fracasan en casarse`) se invierten para obtener el sg correspondiente: `es impedido`, `logra convencer`, `intenta convencer`, `fracasa en casarse`.

Documentar como tabla en `notas.md` cualquier caso ambiguo donde la conjugación natural sea discutible.

### D5 — `interactiva_oracion` rechaza `[]` con `ValueError`

Hoy `interactiva_oracion` con `heroes=[]` cae al `else` (3+ sujetos), `heroes[:-1]` = `[]`, `heroes[-1]` levanta `IndexError`. Cambiar a `ValueError` descriptivo. Es no-breaking (nadie pasa lista vacía hoy, lo verificamos en T0).

### D6 — Wrappers deprecated **no llevan `warnings.warn`**

Solo marca en docstring (`.. deprecated::`). Razones:
- Agregar `DeprecationWarning` runtime ensucia los logs de los tests existentes que invocan los wrappers (vía `text_generator` hasta T5, vía tests de regresión post-T5).
- El proyecto no tiene política de deprecation runtime en otros lugares.
- La nota en docstring + el hecho de que `interactiva_oracion` es la canónica es suficiente signal.

### D7 — Audit y reference doc se actualizan en el mismo commit

Mismo patrón que PR #74 (D5 de su plan): single source of truth sincronizado, evita ventana de incoherencia entre código y doc.

## Riesgos y mitigaciones

| # | Riesgo | Impacto | Mitigación |
|---|---|---|---|
| R1 | Algún consumer fuera del scope previsto importa el dict viejo `VERBOS_POR_ATOM` esperando `dict[tuple, str]` | Test/runtime rompe silenciosamente | T0: `grep -rn "VERBOS_POR_ATOM\|OBJETOS_POR_ATOM" src/ tests/ tools/`. Validar que solo aparece en grammar.py + test_grammar_coverage.py. |
| R2 | Tests de mode 2/3/4 que aserten texto literal generado por la gramática rompen al cambiar la conjugación | Suite rojo | Esos tests no existen hoy (PR #62 audit y PR #74 lo confirman: mockean el LLM y no asertean strings de grammar). T0 lo re-verifica con grep. Si aparecen, decidir si actualizar el snapshot. |
| R3 | Algún verbo del léxico tiene una forma plural irregular que la regla mecánica de D4 no cubre bien | Conjugación incorrecta filtrada al cuento | Curación manual entrada por entrada (no batch automated). `notas.md` lista cualquier caso dudoso para revisión humana. |
| R4 | `interactiva_oracion` con `len==2` preservando `oracionDosSujetos` semantics (Y como complemento) produce output narrativamente incoherente para algún AOI | Calidad del cuento baja | Decisión consciente del spec (supuesto 5). Documentar los AOIs donde la lectura "1 actor + 1 complemento" es la natural (CONFLICT, PURSUIT, RIVALRY, SHIFTING LOVE — todos atom-by-atom). Aceptar el resto como compromiso. |
| R5 | `oracionMultipleSujetos` actualmente tiene signature `(aoi, span, atom, hero, sujeto2, sujeto3)` con 3 args posicionales para los sujetos. El wrapper deprecated debe matchear esa signature exacta o rompe callers | Test wrapper falla | El wrapper se escribe respetando la signature original: `oracionMultipleSujetos(aoi, span, atom, hero, sujeto2, sujeto3) → interactiva_oracion(aoi, span, atom, [hero, sujeto2, sujeto3])`. Test específico de wrapper en T6. |
| R6 | El default `number="sg"` en `verbo()` enmascara casos donde el caller debería pasar `pl` y no lo hace | Bug silencioso | Para todos los callers del scope (text_generator, los 3 wrappers, el demo), la llamada a `verbo`/`predicado` pasa `number` explícitamente. El default es solo para callers no previstos. |
| R7 | El test de cobertura extendido (T3) falla porque alguna entrada migrada en T1 quedó sin `pl` o con string vacío | T3 rojo | Es exactamente el objetivo del test. Si rojo, completar la entrada en T1.2 y re-correr. |

## Paralelizable vs secuencial

Mayormente secuencial. T1.1/T1.2/T1.3 podrían hacerse en paralelo conceptualmente pero comparten archivo (`grammar.py`) — más simple hacerlos seriales.

| Paso | Bloquea a |
|---|---|
| T0 (pre-flight) | T1 |
| T1 (refactor dicts) | T2, T3 |
| T2 (smoke pre-tests) | T3 (gate explícito: si T2 rompe, hay regresión silenciosa del refactor) |
| T3 (extender cobertura) | T4 |
| T4 (despachador + wrappers) | T5, T6 |
| T5 (migrar text_generator) | T6, T8 |
| T6 (test conjugación) | T8 |
| T7 (main demo) | T9 |
| T8 (docs) | T9 |
| T9 (smoke full) | T10 |

## Checkpoints de verificación

| Checkpoint | Comando | Esperado |
|---|---|---|
| Pre-T1 (R1) | `grep -rn "VERBOS_POR_ATOM\|OBJETOS_POR_ATOM" src/ tests/ tools/` | Solo matches en `grammar.py` + `test_grammar_coverage.py` |
| Pre-T1 (R2) | `grep -rn "oracionUnicoSujeto\|oracionDosSujetos\|oracionMultipleSujetos\|interactiva_oracion" src/ tests/ tools/` | Solo `grammar.py` + `text_generator.py` (+ tests específicos de grammar) |
| Tras T1 (refactor signatures) | `python -c "from src.story_engine.aois.grammar import verbo; assert verbo('JOURNEY', 'Out', 'Departure', 'sg') == 'parte'; assert verbo('JOURNEY', 'Out', 'Departure', 'pl') == 'parten'"` | Sin error |
| Tras T2 (smoke pre-tests) | `pytest tests/unit/story_engine/aois/ -v` | Verde (335 baseline o cercano, no regresión) |
| Tras T3 (cobertura extendida) | `pytest tests/unit/story_engine/aois/test_grammar_coverage.py -v` | 4 tests verdes (incluye assert sg+pl no vacíos) |
| Tras T4 (despachador) | `pytest tests/unit/story_engine/aois/ -v` | Verde + wrappers funcionan |
| Tras T5 (text_generator) | `pytest tests/unit/story_engine/aois/ tests/unit/story_engine/modes/ -v` | Verde, sin regresión en modes |
| Tras T6 (nuevos tests) | `pytest tests/unit/story_engine/aois/test_grammar_conjugation.py -v` | ~10 tests verdes (incluyendo parametrizados) |
| Tras T7 (demo) | `docker compose exec -T web python -m src.story_engine.aois.grammar` | Sin error, outputs con conjugación correcta |
| Tras T8 (docs) | `grep -c "A4" docs/audits/2026-05-19-aoi-grammar-system.md` | A4 marcado ✅ con link |
| Tras T9 (smoke full) | `pytest tests/unit/ -m "not slow"` | ≥344 passed / 0 failed |
| Tras T9 (lint) | `ruff check src/story_engine/aois/grammar.py src/story_engine/aois/text_generator.py tests/unit/story_engine/aois/` + `ruff format --check` | exit 0 en ambos |
| Tras T10 (PR) | `gh pr view <num> --json baseRefName` | `main` |

## Plan de commits

Per memoria del proyecto (`feedback_sdd_commit_strategy`): **1 solo commit** con código + 2 tests + docs (spec + plan + tasks + opcional notas + audit + reference doc updated).

Mensaje esperado:

```
fix(story_engine): concordancia de número (sg/pl) en gramática (cierra A4)

VERBOS_POR_ATOM cambia a dict[tuple, dict[Literal["sg","pl"], str]]: cada
entrada lleva su forma singular y plural. verbo() acepta kwarg number="sg"
(default) o "pl" y consulta la subclave correspondiente.

interactiva_oracion(aoi, span, atom, heroes: list[str]) es el entrypoint
canónico: len==1 → sg; len==2 → sg con heroes[1] como complemento (preserva
semántica actual de text_generator para CONFLICT/RIVALRY/SHIFTING LOVE);
len>=3 → pl coordinado "X, Y y Z verbo".

oracionUnicoSujeto/DosSujetos/MultipleSujetos quedan como wrappers thin
sobre interactiva_oracion, marcados @deprecated en docstring (sin
DeprecationWarning runtime para no ensuciar tests).

text_generator.py migra a llamar solo interactiva_oracion(list); cierra
bug latente donde len(characters)>=4 perdía los chars 4+.

Tests: extiende test_grammar_coverage (sg+pl presentes y no vacíos) +
nuevo test_grammar_conjugation con invariantes parametrizados (sg!=pl
para los 43 atoms, dispatcher behavior) + 5 golden tests literales
(regression A4, regression simétrico singular+plural-only-verb, wedding
2-chars, wrappers backcompat).

docs/audits/2026-05-19-aoi-grammar-system.md: A4 marcado ✅ Resuelto.
docs/architecture/aoi-grammar-system.md §6.3: A4 tachado.

SDD artifacts: docs/specs/2026-05-23-grammar-verb-conjugation/.

Refs: docs/audits/2026-05-19-aoi-grammar-system.md A4.
```

## Salida esperada al final del PR

- 1 commit en `fix/grammar-verb-conjugation`.
- PR abierto con base = `main`, head = `fix/grammar-verb-conjugation`.
- ≥344/0 tests verdes en `tests/unit/ -m "not slow"`.
- Ruff limpio sobre archivos tocados.
- `docs/specs/2026-05-23-grammar-verb-conjugation/` con `spec.md`, `plan.md`, `tasks.md` (+ `notas.md` si hubo hallazgos).
- A4 cerrado en el audit doc + reference doc actualizado.

## Tiempo estimado

- T0 (pre-flight): 5 min.
- T1 (refactor dicts + signatures): 40 min (la curación manual de 43 entradas es el grueso).
- T2 (smoke pre-tests): 5 min.
- T3 (extender cobertura): 10 min.
- T4 (despachador + wrappers): 15 min.
- T5 (migrar text_generator): 10 min.
- T6 (nuevos tests): 30 min.
- T7 (main demo): 5 min.
- T8 (docs update): 10 min.
- T9 (smoke full + lint): 10 min.
- T10 (commit + push + PR): 10 min.

**Total**: ~150 min real. Margen para imprevistos (R3 conjugación dudosa): 30 min extras.

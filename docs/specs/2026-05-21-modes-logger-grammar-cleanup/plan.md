# Plan: Cleanup operacional del story_engine

> Plan de implementación para [`./spec.md`](./spec.md). Ejecuta los 11 criterios de éxito con cambios chicos, independientes y verificables uno a uno.

## Componentes y dependencias

| Componente | Tipo | Lo que necesita | Lo que produce |
|---|---|---|---|
| `src/story_engine/modes/modes.py` | Módulo existente | `logging` stdlib | `logger = logging.getLogger(__name__)` + 4 `logger.debug` con `extra={...}` reemplazando 13 `print(...)`. |
| `src/story_engine/aois/schema_generator.py` | Módulo existente | — | 2 validaciones nuevas en `generate_schema` (vacío + duplicados) ANTES de la lookup de AOI. |
| `src/story_engine/aois/grammar.py` | Módulo existente | — | A6: `complemento: str \| None = None`. A7: `interactivon_oracion` → `interactiva_oracion` (def + 2 invocaciones en `main()`). |
| `docs/architecture/schema-generator-guide.md` | Doc existente | — | BORRADO. |
| `tests/unit/story_engine/aois/test_schema_generator.py` | Test existente | `PlotSchemaGenerator` | +2 tests para T1.5 (vacío + duplicados). |
| `docs/audits/2026-05-19-aoi-grammar-system.md` | Doc existente | — | Marcar A6/A7/T1.4/T1.5/T1.7/T1.8 como ✅ Resuelto en este PR. |

**Independencia entre los 4 frentes**: los cambios en `modes.py`, `schema_generator.py`, `grammar.py` y la doc no se tocan entre sí. Cada uno se puede implementar y verificar por separado, lo cual reduce el blast radius si uno introduce regresión.

## Orden de implementación

Lineal, agrupado por archivo para reducir context-switching:

```
1. T1   Validaciones en generate_schema + 2 tests (TDD: tests primero rojos)
2. T2   Logger en modes.py (13 prints → 4 logger.debug agrupados)
3. T3   A6 + A7 en grammar.py + ajustar main() demo
4. T4   Borrar schema-generator-guide.md
5. T5   Actualizar audit doc (Tier 1 cerrado)
6. T6   Smoke full suite + lint
7. T7   Commit único + push + PR contra umbrella
```

**Por qué TDD solo para T1 (validaciones)**: T1 introduce contrato nuevo (excepciones). Tests primero garantizan que la implementación cubre los casos definidos. Para T2 (logger), T3 (cosmético), T4 (borrar archivo) y T5 (doc) **no aplica TDD** — la verificación es manual / inspectiva, no hay invariante nuevo que testear.

## Decisiones arquitectónicas

### D1 — Granularidad del `logger.debug` en `modes.py`

**Opción A** (descartada): un `logger.debug` por cada `print()` original (13 calls).
- Ventaja: 1:1 con el código viejo, máxima granularidad.
- Desventaja: spam de eventos cuando uno solo cubre la unidad lógica completa (un cuento generado).

**Opción B elegida**: agrupar por unidad lógica de generación.
- `_generate_mode_0` (línea 130): 1 `logger.debug` con `system_prompt + user_prompt + mode_id`.
- `_generate_mode_3` (líneas 183-187 + 208): 1 `logger.debug` (gramatica path) o 1 (aoi_directo path) con todos los campos relevantes en `extra={...}` — total 2 calls.
- `_generate_mode_4` (líneas 283-287 + 308): idem mode 3, 2 calls.
- **Total**: 5 `logger.debug` reemplazando 13 `print()`.

Ventajas: cada evento corresponde a una generación atómica, más natural para grepear por `mode_id` / `method`.

### D2 — Detección de duplicados con `list.count(...)`

```python
duplicates = sorted({name for name in aoi_names if aoi_names.count(name) > 1})
```

O(n²) pero `n ≤ ~6` AOIs en cualquier request real. Aceptable y legible vs un `Counter` que requiere import. Si en algún momento `n` crece, se reemplaza por `Counter`.

### D3 — Borrar doc sin reemplazo

La doc real (T4.1) es esfuerzo de escritura no trivial y querés que referencie a Tier 1 ya cerrado. Borrar sin reemplazo en este PR es preferible a:
- Dejarla porque "después la actualizamos" (carry-over silencioso).
- Reemplazarla por un placeholder vacío (peor que nada).

El `docs/README.md` ya es el índice del repo y no menciona la doc vieja como entrypoint canónico — borrar no rompe navegación.

### D4 — Sin tests de logging para `modes.py`

Mockear `caplog` sobre `_generate_mode_3` requiere:
- Mock del LLM client (`get_client`, `client.generate_completion`).
- Mock de `assign_character_names`, `generate_text`, `PlotSchemaGenerator`.
- Setup de `propagate=True` similar al fix de PR #60 (test polluition con alembic).
- ~50 LOC de boilerplate por test.

**Costo > beneficio**. La migración print → logger.debug es mecánica (mismo string, distinto canal). Si algún día se necesita verificar la estructura de los `extra={...}`, se agrega ahí.

### D5 — Cierre del audit en este PR

Actualizar `docs/audits/2026-05-19-aoi-grammar-system.md` marcando los 6 items cerrados como parte del mismo commit. Mantiene el "single source of truth" del estado de Tier 1 sincronizado con el código. Sin esto, el audit queda mintiendo durante la ventana entre merge a umbrella y merge a main.

## Riesgos y mitigaciones

| # | Riesgo | Impacto | Mitigación |
|---|---|---|---|
| R1 | Algún test del suite importa `interactivon_oracion` por nombre | Test rompe | `grep -rn interactivon_oracion tests/` previa al rename (ya hecho — sin matches). Si aparece tras el rename, actualizar el test (rename mecánico). |
| R2 | La signature `complemento: str \| None = None` cambia el comportamiento de algún caller que pasaba `None` explícito | Regresión silenciosa | Cambio puramente de anotación de tipo. Python no distingue entre default `None` y `str | None = None` en runtime. Suite completo verde lo confirma. |
| R3 | Falta logger config en producción → los `logger.debug` no aparecen en ningún lado | Pérdida de visibilidad | El proyecto ya usa `logging.getLogger(__name__)` en otros módulos (ver `character_assigner.py`). El default de Python deja los `debug` invisibles si `LOG_LEVEL` no está en DEBUG, que es el comportamiento deseado (sin spam en prod). La visibilidad se recupera con `LOG_LEVEL=DEBUG`. |
| R4 | El `ValueError` por duplicados rompe algún preset del FE / interleaving_experiments.json que enviaba duplicados | Generación bloqueada | `grep -rn "JOURNEY.*JOURNEY\|CONFLICT.*CONFLICT" src/domains/evaluation/interleaving_experiments.json` para validar antes. Si hay duplicados intencionales (improbable), pasar a warning + dedupe. |
| R5 | Cambios en `modes.py` introducen typo en el `extra={...}` y rompen la estructura del log | Visibilidad parcial | Smoke manual con `LOG_LEVEL=DEBUG` corriendo un mode 3 real durante T6. Si los eventos no aparecen, debuggear antes del commit. |
| R6 | Borrar `schema-generator-guide.md` deja referencias rotas en otro archivo (.md o código) | Link 404 en docs | `grep -rn "schema-generator-guide" docs/ src/ README.md 2>/dev/null` antes de borrar. Si hay referencias, actualizar/eliminar en el mismo commit. |

## Paralelizable vs secuencial

Los 4 frentes son **independientes técnicamente** pero el orden secuencial reduce context-switching. No hay ganancia real en paralelizar para un PR chico (~1-2h de trabajo total).

## Checkpoints de verificación

| Checkpoint | Comando | Esperado |
|---|---|---|
| Pre-T1 (validar R6) | `grep -rn "schema-generator-guide" docs/ src/ README.md 2>/dev/null` | 0 matches o lista corta a actualizar en T4 |
| Pre-T1 (validar R4) | `grep -rn "JOURNEY.*JOURNEY\|CONFLICT.*CONFLICT" src/domains/evaluation/interleaving_experiments.json` | 0 matches |
| Tras T1 (tests rojos) | `pytest tests/unit/story_engine/aois/test_schema_generator.py::test_generate_schema_rejects_empty_aoi_names tests/unit/story_engine/aois/test_schema_generator.py::test_generate_schema_rejects_duplicate_aoi_names -v` | 2 tests rojos (validaciones aún no implementadas) |
| Tras T1 (fix) | Mismo comando | 2 tests verdes |
| Tras T2 (logger) | `grep -c "print(" src/story_engine/modes/modes.py` | 0 |
| Tras T2 (logger) | `grep -n "logger = logging.getLogger" src/story_engine/modes/modes.py` | 1 match |
| Tras T3 (A6+A7) | `grep -n "interactivon_oracion\|complemento: str = None" src/story_engine/aois/grammar.py` | 0 matches |
| Tras T3 (A6+A7) | `grep -n "interactiva_oracion\|complemento: str \| None" src/story_engine/aois/grammar.py` | 3 matches (def + 2 invocaciones de main) + 1 (predicado) |
| Tras T4 (doc) | `ls docs/architecture/schema-generator-guide.md 2>&1` | "No such file" |
| Tras T5 (audit) | `grep -c "✅ Resuelto" docs/audits/2026-05-19-aoi-grammar-system.md` | mayor o igual a 15 (previo + 6 nuevos) |
| Tras T6 (smoke) | `pytest tests/unit/ -m "not slow"` | 333 passed / 0 failed |
| Tras T6 (lint) | `ruff check src/story_engine/aois/grammar.py src/story_engine/aois/schema_generator.py src/story_engine/modes/modes.py tests/unit/story_engine/aois/test_schema_generator.py` + `ruff format --check` idem | exit 0 en ambos |
| Tras T7 (PR) | `gh pr view <num> --json baseRefName` | `audit/aoi-grammar-system` |

## Plan de commits

**Per memoria del proyecto**: 1 solo commit con código + SDD docs (spec + plan + tasks + notas).

Mensaje esperado:

```
chore(story_engine): cleanup operacional Tier 1 — logger en modes.py, validaciones en generate_schema, modernizar grammar.py, borrar doc UI vieja

T1.4/T1.7: reemplaza 13 print() gigantes en modes.py por 5 logger.debug con
  extra={...} estructurados (mode_id, method, system_prompt, user_prompt, schema,
  gramatica_text). Visibilidad gateada por LOG_LEVEL, silencio en prod.

T1.5: generate_schema rechaza aoi_names=[] y duplicados con ValueError descriptivo
  antes de la lookup de AOI. +2 tests unit.

A6: predicado(complemento: str = None) → str | None = None (pre-PEP 604).

A7: rename interactivon_oracion → interactiva_oracion (función pública del demo;
  verificado sin callers externos al módulo).

T1.8: borrar docs/architecture/schema-generator-guide.md (doc UI vieja con npm run
  dev y rutas Windows de otro usuario, sin reemplazo en este PR — T4.1 doc real
  queda para PR siguiente).

Actualiza docs/audits/2026-05-19-aoi-grammar-system.md marcando los 6 items como
  ✅ Resuelto. Cierra Tier 1 del audit; la umbrella audit/aoi-grammar-system
  queda lista para mergearse a main en un PR final.

SDD artifacts: docs/specs/2026-05-21-modes-logger-grammar-cleanup/.

Refs: docs/audits/2026-05-19-aoi-grammar-system.md Tier 1 A6+A7+T1.4+T1.5+T1.7+T1.8.
```

## Salida esperada al final del PR

- 1 commit en `chore/modes-logger-grammar-cleanup`.
- PR abierto con base = `audit/aoi-grammar-system`, head = `chore/modes-logger-grammar-cleanup`.
- 333/0 tests verdes en `tests/unit/ -m "not slow"`.
- Ruff limpio sobre archivos tocados.
- `docs/specs/2026-05-21-modes-logger-grammar-cleanup/` con `spec.md`, `plan.md`, `tasks.md` (+ `notas.md` opcional).
- `docs/audits/2026-05-19-aoi-grammar-system.md` con Tier 1 marcado ✅ por completo.
- `docs/architecture/schema-generator-guide.md` eliminado.

## Tiempo estimado

- T1 (validaciones + tests): 30 min.
- T2 (logger en modes.py): 30 min.
- T3 (A6 + A7 en grammar.py): 10 min.
- T4 (borrar doc + validar refs): 5 min.
- T5 (actualizar audit doc): 15 min.
- T6 (smoke + lint): 10 min.
- T7 (commit + push + PR): 15 min.

**Total**: ~115 min real, margen ~30 min.

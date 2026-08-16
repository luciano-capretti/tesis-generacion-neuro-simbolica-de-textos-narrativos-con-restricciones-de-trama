# Tasks: Cleanup operacional del story_engine

> Tareas discretas para implementar [`./spec.md`](./spec.md) según [`./plan.md`](./plan.md). Cada una tiene acceptance + verify + archivos tocados. Orden secuencial.

---

## Pre-implementación

- [ ] **T0 — Confirmar branch y precondiciones**
  - **Acceptance**: estamos en `chore/modes-logger-grammar-cleanup`, sin cambios sin commitear, base = `audit/aoi-grammar-system` (origin actualizado).
  - **Verify**:
    - `git branch --show-current` → `chore/modes-logger-grammar-cleanup`.
    - `git status` → clean.
    - `git log --oneline audit/aoi-grammar-system..HEAD` → vacío.
  - **Files**: ninguno.

- [ ] **T0.1 — Validar precondiciones del plan (R4 + R6)**
  - **Acceptance**: confirmar que no hay duplicados en presets ni referencias a la doc que se va a borrar.
  - **Verify**:
    - `grep -rn "schema-generator-guide" docs/ src/ README.md 2>/dev/null` → 0 matches (o lista corta a actualizar en T8).
    - `python -c "import json; data=json.load(open('src/domains/evaluation/interleaving_experiments.json')); [print(e.get('interleaving_aois')) for e in data if e.get('interleaving_aois') and len(e['interleaving_aois']) != len(set(e['interleaving_aois']))]"` → sin output (ningún preset tiene duplicados).
  - **Files**: ninguno (validación).

---

## T1.5 — Validaciones en `generate_schema` (TDD)

- [ ] **T1 — Tests rojos para validaciones nuevas**
  - **Acceptance**: 2 tests nuevos en `tests/unit/story_engine/aois/test_schema_generator.py`:
    - `test_generate_schema_rejects_empty_aoi_names`: `gen.generate_schema("S", [], ...)` → `ValueError` con mensaje que contiene `"vacío"`.
    - `test_generate_schema_rejects_duplicate_aoi_names`: `gen.generate_schema("S", ["JOURNEY", "JOURNEY"], ...)` → `ValueError` con mensaje que contiene `"duplicados"` y `"JOURNEY"`.
  - **Verify**:
    - `pytest tests/unit/story_engine/aois/test_schema_generator.py -v` corre **+2 tests** vs el suite actual.
    - Antes del fix de T2: **2 tests fallan** con error distinto al esperado (probablemente IndexError o schema vacío para el caso lista vacía; intercalado silencioso para duplicados).
  - **Files**: `tests/unit/story_engine/aois/test_schema_generator.py`.

- [ ] **T2 — Implementar validaciones en `generate_schema`**
  - **Acceptance**: en `src/story_engine/aois/schema_generator.py`, función `generate_schema`, **antes** del loop existente de validación por AOI, agregar:
    ```python
    if not aoi_names:
        raise ValueError("aoi_names no puede estar vacío")
    duplicates = sorted({name for name in aoi_names if aoi_names.count(name) > 1})
    if duplicates:
        raise ValueError(f"aoi_names contiene duplicados: {duplicates}")
    ```
  - **Verify**:
    - `pytest tests/unit/story_engine/aois/test_schema_generator.py -v` → todos verdes (incluyendo los 2 nuevos).
    - Smoke: `python -c "from src.story_engine.aois.schema_generator import PlotSchemaGenerator; g=PlotSchemaGenerator(); g.generate_schema('S', [])"` → ValueError esperado.
  - **Files**: `src/story_engine/aois/schema_generator.py`.

---

## T1.4 / T1.7 — Logger en `modes.py`

- [ ] **T3 — Importar logging y declarar logger**
  - **Acceptance**: `import logging` agregado a los imports top-level; `logger = logging.getLogger(__name__)` después del último import.
  - **Verify**:
    - `grep -n "^import logging" src/story_engine/modes/modes.py` → 1 match.
    - `grep -n "logger = logging.getLogger(__name__)" src/story_engine/modes/modes.py` → 1 match.
  - **Files**: `src/story_engine/modes/modes.py`.

- [ ] **T4 — Migrar `_generate_mode_0` (línea 130)**
  - **Acceptance**: el único `print(...)` en `_generate_mode_0` reemplazado por:
    ```python
    logger.debug(
        "LLM prompt enviado",
        extra={"mode_id": mode_id, "system_prompt": system_prompt, "user_prompt": user_prompt},
    )
    ```
  - **Verify**: línea 130 ya no contiene `print(`; sí contiene `logger.debug`.
  - **Files**: `src/story_engine/modes/modes.py`.

- [ ] **T5 — Migrar `_generate_mode_3` (líneas 183-187 + 208)**
  - **Acceptance**: los 6 `print(...)` del path `_generate_mode_3` reemplazados por **2** `logger.debug`:
    - Uno antes del `client.generate_completion(...)` con el extra completo (`mode_id=3`, `method`, `system_prompt`, `user_prompt`, y `schema` + `gramatica_text` cuando `generation_method == "gramatica"`).
    - El bloque de 5 prints del path `gramatica` (líneas 183-187) se colapsa en parte del `extra={...}` de ese único `logger.debug`.
  - **Verify**: `grep -c "print(" src/story_engine/modes/modes.py` cuenta -6 vs el estado pre-T5.
  - **Files**: `src/story_engine/modes/modes.py`.

- [ ] **T6 — Migrar `_generate_mode_4` (líneas 283-287 + 308)**
  - **Acceptance**: idem T5 pero para mode 4. Total -6 prints, +2 `logger.debug`.
  - **Verify**: `grep -c "print(" src/story_engine/modes/modes.py` == 0 al final de T6.
  - **Files**: `src/story_engine/modes/modes.py`.

- [ ] **T7 — Verificar 0 prints en modes.py**
  - **Acceptance**: cero `print(...)` en el archivo.
  - **Verify**:
    - `grep -c "print(" src/story_engine/modes/modes.py` → `0`.
    - `python -c "import src.story_engine.modes.modes"` sin error de import.
  - **Files**: ninguno (validación).

---

## A6 + A7 + T1.8

- [ ] **T8 — A6: modernizar `complemento` en `grammar.py`**
  - **Acceptance**: signature de `predicado` cambia de `complemento: str = None` a `complemento: str | None = None`.
  - **Verify**:
    - `grep -n "complemento: str = None" src/story_engine/aois/grammar.py` → 0 matches.
    - `grep -n "complemento: str | None = None" src/story_engine/aois/grammar.py` → 1 match.
  - **Files**: `src/story_engine/aois/grammar.py`.

- [ ] **T9 — A7: rename `interactivon_oracion` → `interactiva_oracion`**
  - **Acceptance**: la función pública y sus 2 invocaciones en `main()` quedan renombradas. Sin callers externos (verificado en spec).
  - **Verify**:
    - `grep -rn "interactivon_oracion" src/ tests/ tools/ frontend/ 2>/dev/null` → 0 matches.
    - `grep -n "def interactiva_oracion\|interactiva_oracion(" src/story_engine/aois/grammar.py` → 3 matches (def + 2 invocaciones).
  - **Files**: `src/story_engine/aois/grammar.py`.

- [ ] **T10 — T1.8: borrar `docs/architecture/schema-generator-guide.md`**
  - **Acceptance**: el archivo no existe.
  - **Verify**:
    - `test ! -f docs/architecture/schema-generator-guide.md && echo OK` → `OK`.
    - `git status` muestra el archivo como deleted.
  - **Files**: `docs/architecture/schema-generator-guide.md` (BORRADO).

---

## Cierre del audit

- [ ] **T11 — Actualizar `docs/audits/2026-05-19-aoi-grammar-system.md`**
  - **Acceptance**: los 6 items (A6, A7, T1.4, T1.5, T1.7, T1.8) marcados como **✅ Resuelto en este PR** con anotación inline o tachados+marca. Estilo consistente con las anotaciones existentes del audit (las que ya marcan items de PR #60 y PR #73). El banner superior `> **Actualizado 2026-05-XX** — post-merge PR #XX` se ajusta o se agrega entrada nueva si corresponde. La tabla resumen de la sección "Resumen ejecutivo" actualiza el estado de las filas correspondientes.
  - **Verify**:
    - `grep -c "✅ Resuelto" docs/audits/2026-05-19-aoi-grammar-system.md` ≥ 15 (previos + 6 nuevos).
    - Lectura humana confirma que A6/A7/T1.4/T1.5/T1.7/T1.8 están explícitamente marcados.
    - La tabla resumen no contradice las anotaciones inline.
  - **Files**: `docs/audits/2026-05-19-aoi-grammar-system.md`.

---

## Verificación end-to-end

- [ ] **T12 — Suite de aois verde**
  - **Acceptance**: tests del scope pasan.
  - **Verify**: `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/aois/ -v"` → todos passed (49+ tests, 47 previos + 2 nuevos).
  - **Files**: ninguno.

- [ ] **T13 — Smoke suite completo**
  - **Acceptance**: sin regresiones cross-domain.
  - **Verify**: `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/ -m 'not slow'"` → 333 passed / 0 failed.
  - **Files**: ninguno.

- [ ] **T14 — Lint + format**
  - **Acceptance**: ruff limpio sobre archivos tocados.
  - **Verify**:
    - `docker compose exec web ruff check src/story_engine/aois/grammar.py src/story_engine/aois/schema_generator.py src/story_engine/modes/modes.py tests/unit/story_engine/aois/test_schema_generator.py` → exit 0.
    - `docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format src/story_engine/aois/grammar.py src/story_engine/aois/schema_generator.py src/story_engine/modes/modes.py tests/unit/story_engine/aois/test_schema_generator.py` → sin diff post-format en re-run.
  - **Files**: posibles cambios cosméticos de format (idealmente cero).

- [ ] **T15 — Smoke manual del logger (opcional, recomendado)**
  - **Acceptance**: con `LOG_LEVEL=DEBUG`, una llamada a `_generate_mode_3` o `_generate_mode_4` emite los eventos esperados con `extra={...}` poblado.
  - **Verify**: ejecutar un cuento real con DEBUG, grepear stdout por `LLM prompt enviado` y `Generación modo`. Si la stack lo permite, basta con un `python -c` montando los mocks mínimos.
  - **Files**: ninguno (verificación manual).
  - **Si falla**: documentar en `notas.md` y volver a revisar T4/T5/T6.

---

## Cierre

- [ ] **T16 — Commit único + push**
  - **Acceptance**:
    - Un solo commit con todos los cambios: `modes.py`, `schema_generator.py`, `grammar.py`, `test_schema_generator.py`, doc audit, doc UI borrada, 3 archivos SDD (+ `notas.md` si se creó).
    - Mensaje en Conventional Commits, describe los 4 frentes + actualización del audit + SDD docs. Sin `Co-Authored-By`. Author `lucho.capretti@gmail.com`.
    - Push a `origin/chore/modes-logger-grammar-cleanup`.
  - **Verify**:
    - `git log --oneline -1` muestra el commit.
    - `git show --stat HEAD` lista entre 7 y 10 archivos.
    - `git log -1 --format="%ae"` → `lucho.capretti@gmail.com`.
    - `git log -1 --format="%B"` no contiene `Co-Authored-By`.
    - `git push -u origin chore/modes-logger-grammar-cleanup` succeeds.
  - **Files**: todos los del PR.

- [ ] **T17 — Abrir PR contra `audit/aoi-grammar-system`**
  - **Acceptance**: PR creado con base = `audit/aoi-grammar-system`, head = `chore/modes-logger-grammar-cleanup`. Descripción menciona los 6 items del audit cerrados + nota de que Tier 1 queda completo.
  - **Verify**:
    - `gh pr view <num> --json baseRefName,headRefName` → `audit/aoi-grammar-system` / `chore/modes-logger-grammar-cleanup`.
    - Body menciona A6, A7, T1.4, T1.5, T1.7, T1.8 + link al spec.
  - **Files**: ninguno local.

---

## Resumen de archivos tocados

| Archivo | Acción | Origen |
|---|---|---|
| `src/story_engine/aois/schema_generator.py` | Modificado: validaciones de entrada | T2 |
| `src/story_engine/modes/modes.py` | Modificado: 13 print → 5 logger.debug | T3-T7 |
| `src/story_engine/aois/grammar.py` | Modificado: A6 + A7 | T8-T9 |
| `docs/architecture/schema-generator-guide.md` | BORRADO | T10 |
| `docs/audits/2026-05-19-aoi-grammar-system.md` | Modificado: marcar 6 items ✅ | T11 |
| `tests/unit/story_engine/aois/test_schema_generator.py` | Modificado: +2 tests | T1 |
| `docs/specs/2026-05-21-modes-logger-grammar-cleanup/spec.md` | NUEVO (esta sesión) | SDD Fase 1 |
| `docs/specs/2026-05-21-modes-logger-grammar-cleanup/plan.md` | NUEVO (esta sesión) | SDD Fase 2 |
| `docs/specs/2026-05-21-modes-logger-grammar-cleanup/tasks.md` | NUEVO (esta sesión) | SDD Fase 3 |
| `docs/specs/2026-05-21-modes-logger-grammar-cleanup/notas.md` | NUEVO si hay hallazgos | T15 opcional |

**Total estimado**: 9–10 archivos, ~150 LOC sumando spec/plan/tasks + ~80 LOC de código real (validaciones + migración logger + cosméticos).

## Tiempo estimado

- T0 + T0.1 (pre-checks): 5 min.
- T1 + T2 (validaciones TDD): 30 min.
- T3-T7 (logger en modes.py): 30 min.
- T8 + T9 (grammar A6+A7): 10 min.
- T10 (borrar doc): 5 min.
- T11 (actualizar audit): 15 min.
- T12-T15 (verify + lint + smoke): 15 min.
- T16 + T17 (commit + PR): 10 min.

**Total real**: ~120 min. Margen para imprevistos: 30 min.

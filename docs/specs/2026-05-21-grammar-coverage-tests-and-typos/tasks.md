# Tasks: Higiene léxica del story_engine

> Tareas discretas para implementar [`./spec.md`](./spec.md) según [`./plan.md`](./plan.md). Cada una tiene acceptance + verify + archivos tocados.

**Orden**: secuencial (TDD). No paralelizar.

---

## Pre-implementación

- [ ] **T0 — Confirmar branch y working tree limpio**
  - **Acceptance**: estamos en `fix/grammar-coverage-tests-and-typos`, sin cambios sin commitear, base = `audit/aoi-grammar-system`.
  - **Verify**: `git branch --show-current` muestra `fix/grammar-coverage-tests-and-typos`; `git status` clean; `git log --oneline audit/aoi-grammar-system..HEAD` vacío.
  - **Files**: ninguno.

---

## Refactor mínimo de `grammar.py`

- [ ] **T1 — Extraer dicts léxicos a constantes module-level**
  - **Acceptance**: `VERBOS_POR_ATOM` y `OBJETOS_POR_ATOM` definidos como constantes en el top-level de `src/story_engine/aois/grammar.py`. Las funciones `verbo(...)` y `objeto(...)` los consumen. Signatures públicas sin cambios. `text_generator.py` y cualquier otro consumer **no** requieren modificación.
  - **Verify**:
    - `python -m py_compile src/story_engine/aois/grammar.py` OK.
    - `grep -n "VERBOS_POR_ATOM\|OBJETOS_POR_ATOM" src/story_engine/aois/grammar.py` muestra ambas constantes module-level.
    - Importable: `python -c "from src.story_engine.aois.grammar import VERBOS_POR_ATOM, OBJETOS_POR_ATOM, verbo, objeto; print(len(VERBOS_POR_ATOM), len(OBJETOS_POR_ATOM))"`.
    - Smoke funcional pre-fix: `python -c "from src.story_engine.aois.grammar import verbo; print(verbo('JOURNEY', 'Out', 'Departure'))"` → `parte` (sin cambios funcionales).
  - **Files**: `src/story_engine/aois/grammar.py`.

---

## Tests (escribir ANTES del fix — TDD)

- [ ] **T2 — Test de cobertura léxica**
  - **Acceptance**: `tests/unit/story_engine/aois/test_grammar_coverage.py` con:
    - Helper `_all_aoi_span_atom_tuples()` que expande `list_of_aoi` a `list[tuple[str, str, str]]`.
    - `test_every_real_atom_has_verbo_entry`: para cada tupla real, asserta `(aoi, span, atom) in VERBOS_POR_ATOM`. Junta los faltantes en una lista y asserta `not missing` con mensaje claro.
    - `test_every_real_atom_has_objeto_entry`: idem contra `OBJETOS_POR_ATOM`. Valor `""` es válido (presencia, no valor no-vacío).
    - `test_grammar_has_no_dead_entries`: para cada key de `VERBOS_POR_ATOM` y `OBJETOS_POR_ATOM` que sea 3-tupla `(aoi, span, atom)`, asserta que existe en la expansión de `list_of_aoi`. Junta huérfanos en una lista y reporta. **Este es el que va a fallar por A2** (`("RAGS TO RICHES", "Richness")` es 2-tupla, pero el AOI "RAGS TO RICHES" no existe — el test debe detectarlo). *Decisión de diseño: el test verifica también el reverso (huérfanos en el dict) para atrapar A2 directamente; si esto produce noise por keys 2-tupla legítimas de fallback, ajustar la regla.*
  - **Verify**:
    - `pytest tests/unit/story_engine/aois/test_grammar_coverage.py -v` corre 3 tests.
    - Antes del fix de T4: **al menos 1 falla** (esperamos `test_grammar_has_no_dead_entries` rojo por A2; `test_every_real_atom_has_verbo_entry` queda verde porque A1 es typo de valor, no de presencia).
    - El mensaje de error nombra concretamente `('RAGS TO RICHES', 'Richness')`.
  - **Files**: `tests/unit/story_engine/aois/test_grammar_coverage.py` (NUEVO).

- [ ] **T3 — Test de cobertura de perfiles**
  - **Acceptance**: `tests/unit/story_engine/aois/test_profile_coverage.py` con:
    - Helper `_all_roles_in_aois()` que recolecta todos los roles que aparecen como key en `characters={...}` de cada `PlotAtom`, expandiendo `list_of_aoi`. Devuelve `set[str]` (lowercase).
    - `test_every_aoi_role_has_profile`: para cada `role` recolectado, asserta `role in ROLE_ATTRIBUTE_PROFILES`. Junta los faltantes y asserta `not missing` con mensaje claro.
  - **Verify**:
    - `pytest tests/unit/story_engine/aois/test_profile_coverage.py -v` corre 1 test.
    - Tras PR #60 esperamos verde (los huérfanos `participant1/2`/`sufferer`/`transformed` ya fueron limpiados). Si rompe, documentar en `notas.md` y decidir con humano.
  - **Files**: `tests/unit/story_engine/aois/test_profile_coverage.py` (NUEVO).

- [ ] **T4 — Snapshot del estado rojo + decisión de scope**
  - **Acceptance**: documentar en `docs/specs/2026-05-21-grammar-coverage-tests-and-typos/notas.md` la lista exacta de tests que están en rojo tras T2+T3, junto con el output relevante. Si hay hallazgos fuera de A1+A2, decidir con humano si entran al PR.
  - **Verify**: `notas.md` existe con sección "Estado rojo pre-fix". Lista de fails ≡ {A2 (entrada muerta), A1 si lo cubrió un test extra}. Si lista contiene más items, **STOP** y consultar.
  - **Files**: `docs/specs/2026-05-21-grammar-coverage-tests-and-typos/notas.md` (NUEVO).

---

## Fix de los bugs

- [ ] **T5 — Fix A1: typo `"es rescado"` → `"es rescatado"`**
  - **Acceptance**: en `VERBOS_POR_ATOM`, la entrada `("KIDNAPPING", "Rescue", "Rescue")` tiene valor `"es rescatado"`.
  - **Verify**:
    - `grep -n "rescado\|rescatado" src/story_engine/aois/grammar.py` → solo `"es rescatado"`, sin `"es rescado"`.
    - `python -c "from src.story_engine.aois.grammar import verbo; assert verbo('KIDNAPPING', 'Rescue', 'Rescue') == 'es rescatado'"` sin error.
  - **Files**: `src/story_engine/aois/grammar.py`.

- [ ] **T6 — Fix A2: borrar entrada muerta `("RAGS TO RICHES", "Richness")`**
  - **Acceptance**: la línea `("RAGS TO RICHES", "Richness"): ""` no existe en `OBJETOS_POR_ATOM`.
  - **Verify**:
    - `grep -n "RAGS TO RICHES\|Richness" src/story_engine/aois/grammar.py` → 0 matches.
    - El test `test_grammar_has_no_dead_entries` de T2 pasa.
  - **Files**: `src/story_engine/aois/grammar.py`.

---

## Verificación end-to-end

- [ ] **T7 — Suite de aois verde**
  - **Acceptance**: los tests del scope pasan.
  - **Verify**: `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/aois/ -v"` → todos passed (43+ tests).
  - **Files**: ninguno (validación).

- [ ] **T8 — Smoke suite completo**
  - **Acceptance**: `tests/unit/` (excluyendo slow) no introduce regresiones.
  - **Verify**: `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/ -m 'not slow'"` → 329 passed / 0 failed (327 actuales + 2 nuevos archivos con ≥3 tests). Si el conteo difiere por +1 o –1, está bien (depende de cuántos tests parametrizados terminó habiendo).
  - **Files**: ninguno.

- [ ] **T9 — Lint + format**
  - **Acceptance**: ruff limpio sobre archivos tocados.
  - **Verify**:
    - `docker compose exec web ruff check src/story_engine/aois/grammar.py tests/unit/story_engine/aois/test_grammar_coverage.py tests/unit/story_engine/aois/test_profile_coverage.py` → exit 0, sin warnings nuevos.
    - `docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format src/story_engine/aois/grammar.py tests/unit/story_engine/aois/test_grammar_coverage.py tests/unit/story_engine/aois/test_profile_coverage.py` → sin diff post-format en re-run.
  - **Files**: posibles cambios cosméticos de format (idealmente cero).

---

## Cierre

- [ ] **T10 — Commit único + push**
  - **Acceptance**:
    - Un solo commit con todos los cambios: `grammar.py`, los 2 tests nuevos, los 3 archivos SDD (`spec.md`, `plan.md`, `tasks.md`) y `notas.md` si se creó.
    - Mensaje de commit en Conventional Commits, describiendo los 2 grupos (fix typos + tests cobertura + refactor module-level + SDD docs). Sin trailer `Co-Authored-By`. Author `lucho.capretti@gmail.com`.
    - Push a `origin/fix/grammar-coverage-tests-and-typos`.
  - **Verify**:
    - `git log --oneline -1` muestra el commit.
    - `git show --stat HEAD` lista entre 5 y 7 archivos (grammar.py, 2 tests, 3 docs SDD, notas.md opcional).
    - `git log -1 --format="%ae"` → `lucho.capretti@gmail.com`.
    - `git log -1 --format="%B"` no contiene `Co-Authored-By`.
    - `git push -u origin fix/grammar-coverage-tests-and-typos` succeeds.
  - **Files**: todos los del PR (5-7).

- [ ] **T11 — Abrir PR contra `audit/aoi-grammar-system`**
  - **Acceptance**: PR creado en GitHub con base = `audit/aoi-grammar-system` (no `main`). Descripción menciona items A1, A2, T1.2, T1.3 del audit y linkea al spec.
  - **Verify**:
    - `gh pr view <num> --json baseRefName,headRefName` → `baseRefName=audit/aoi-grammar-system`, `headRefName=fix/grammar-coverage-tests-and-typos`.
    - Body del PR menciona `docs/audits/2026-05-19-aoi-grammar-system.md` y `docs/specs/2026-05-21-grammar-coverage-tests-and-typos/spec.md`.
  - **Files**: ninguno local.

---

## Resumen de archivos tocados

| Archivo | Acción | Origen |
|---|---|---|
| `src/story_engine/aois/grammar.py` | Modificado: refactor dicts module-level + fix A1 + fix A2 | T1, T5, T6 |
| `tests/unit/story_engine/aois/test_grammar_coverage.py` | NUEVO | T2 |
| `tests/unit/story_engine/aois/test_profile_coverage.py` | NUEVO | T3 |
| `docs/specs/2026-05-21-grammar-coverage-tests-and-typos/spec.md` | NUEVO (esta sesión) | SDD Fase 1 |
| `docs/specs/2026-05-21-grammar-coverage-tests-and-typos/plan.md` | NUEVO (esta sesión) | SDD Fase 2 |
| `docs/specs/2026-05-21-grammar-coverage-tests-and-typos/tasks.md` | NUEVO (esta sesión) | SDD Fase 3 |
| `docs/specs/2026-05-21-grammar-coverage-tests-and-typos/notas.md` | NUEVO si hay hallazgos | T4 (opcional) |

**Total estimado**: 6–7 archivos, ~150-200 LOC sumando spec/plan/tasks + ~80 LOC de código real (refactor mínimo + 2 tests).

## Tiempo estimado

- T1 (refactor): 10 min.
- T2 + T3 (tests): 30 min.
- T4 (snapshot): 5 min.
- T5 + T6 (fixes): 5 min.
- T7 + T8 (verify): 5 min.
- T9 (lint): 5 min.
- T10 + T11 (cierre): 10 min.

**Total**: ~70 min. Margen para imprevistos: 30 min.

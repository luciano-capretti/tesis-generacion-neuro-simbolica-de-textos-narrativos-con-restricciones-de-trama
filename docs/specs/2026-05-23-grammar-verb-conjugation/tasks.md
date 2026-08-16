# Tasks: Concordancia verbal de número en `grammar.py`

> Tareas discretas para implementar [`./spec.md`](./spec.md) según [`./plan.md`](./plan.md). Cada una tiene acceptance + verify + archivos tocados. Orden secuencial (TDD parcial — ver plan.md).

---

## Pre-implementación

- [ ] **T0 — Confirmar branch y precondiciones**
  - **Acceptance**: estamos en `fix/grammar-verb-conjugation`, sin cambios sin commitear, base = `main` (origin actualizado a `00c8b14`).
  - **Verify**:
    - `git branch --show-current` → `fix/grammar-verb-conjugation`.
    - `git status` → clean.
    - `git log --oneline main..HEAD` → vacío.
    - `git rev-parse HEAD` == `git rev-parse origin/main` == `00c8b14`.
  - **Files**: ninguno.

- [ ] **T0.1 — Pre-flight: verificar consumers (R1 + R2)**
  - **Acceptance**: confirmar que ningún consumer fuera del scope conoce el shape viejo de los dicts ni asume el comportamiento singular de los wrappers.
  - **Verify**:
    - `grep -rn "VERBOS_POR_ATOM\|OBJETOS_POR_ATOM" src/ tests/ tools/ 2>/dev/null` → solo matches en `src/story_engine/aois/grammar.py` y `tests/unit/story_engine/aois/test_grammar_coverage.py`.
    - `grep -rn "oracionUnicoSujeto\|oracionDosSujetos\|oracionMultipleSujetos\|interactiva_oracion" src/ tests/ tools/ 2>/dev/null` → solo `grammar.py` + `text_generator.py` + tests específicos.
    - `grep -rn "from src.story_engine.aois.grammar import" src/ tests/ tools/` → enumera todos los importers para tener la lista cerrada.
    - Si aparecen consumers no contemplados, documentar en `notas.md` y consultar antes de seguir.
  - **Files**: ninguno (validación), eventual `notas.md`.

---

## T1 — Refactor de dicts y signatures (sin cambiar comportamiento observable aún)

- [ ] **T1.1 — Definir `VerbForm` y `FALLBACK_VERBO` como dict**
  - **Acceptance**: en `src/story_engine/aois/grammar.py`:
    - `from typing import Literal` (si no está ya).
    - `VerbForm = Literal["sg", "pl"]` declarado a nivel módulo (o equivalente `TypeAlias`).
    - `FALLBACK_VERBO: dict[VerbForm, str] = {"sg": "realiza una acción en", "pl": "realizan una acción en"}`.
    - `FALLBACK_OBJETO` sin cambios.
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import FALLBACK_VERBO; assert FALLBACK_VERBO['sg'] == 'realiza una acción en' and FALLBACK_VERBO['pl'] == 'realizan una acción en'"` sin error.
    - `grep -n "FALLBACK_VERBO" src/story_engine/aois/grammar.py` muestra la nueva forma + sus 2 usos en `verbo()` (post T1.3).
  - **Files**: `src/story_engine/aois/grammar.py`.

- [ ] **T1.2 — Migrar las 43 entradas de `VERBOS_POR_ATOM` a `{sg, pl}`**
  - **Acceptance**: el dict `VERBOS_POR_ATOM` pasa de `dict[tuple, str]` a `dict[tuple, dict[VerbForm, str]]`. Las 43 entradas existentes mantienen su valor actual como `sg` y ganan un `pl` curado a mano según las reglas D4 del plan:
    - Regulares en presente: `-a` → `-an`, `-e` → `-en`.
    - Reflexivos: `se X` → `se Xn` (preserva clítico).
    - Compuestos `es X` → `son Xs`.
    - Periphrases: ajustar el verbo auxiliar.
    - Los 4 plural-only actuales (`son impedidos`, `logran convencer`, `intentan convencer`, `fracasan en casarse`) se invierten para obtener su sg (`es impedido`, `logra convencer`, `intenta convencer`, `fracasa en casarse`).
    - Cualquier caso ambiguo se anota en `notas.md` con la decisión tomada.
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import VERBOS_POR_ATOM; assert all(isinstance(v, dict) and 'sg' in v and 'pl' in v and v['sg'] and v['pl'] for v in VERBOS_POR_ATOM.values())"` sin error.
    - `python -c "from src.story_engine.aois.grammar import VERBOS_POR_ATOM; print(len(VERBOS_POR_ATOM))"` → `43`.
    - `python -c "from src.story_engine.aois.grammar import VERBOS_POR_ATOM; assert VERBOS_POR_ATOM[('KIDNAPPING', 'Rescue', 'Rescue')]['sg'] == 'es rescatado' and VERBOS_POR_ATOM[('KIDNAPPING', 'Rescue', 'Rescue')]['pl'] == 'son rescatados'"`.
    - `python -c "from src.story_engine.aois.grammar import VERBOS_POR_ATOM; assert VERBOS_POR_ATOM[('RELENTING GUARDIAN', 'Obstacle', 'UnrelentingGuardian')]['sg'] == 'es impedido' and VERBOS_POR_ATOM[('RELENTING GUARDIAN', 'Obstacle', 'UnrelentingGuardian')]['pl'] == 'son impedidos'"`.
  - **Files**: `src/story_engine/aois/grammar.py`, eventual `docs/specs/2026-05-23-grammar-verb-conjugation/notas.md`.

- [ ] **T1.3 — Extender `verbo()` y `predicado()` con kwarg `number`**
  - **Acceptance**:
    - `verbo(aoi: str, span: str, atom: str, number: VerbForm = "sg") -> str` consulta la subclave `number` del dict, con fallback chain `(aoi, span, atom) → (aoi, span) → FALLBACK_VERBO[number]`.
    - `predicado(aoi, span, atom, complemento=None, number: VerbForm = "sg") -> str` pasa `number` al verbo y mantiene la lógica de objeto + complemento.
    - Default `number="sg"` para soft backward compat (D1).
    - `objeto()` sin cambios (no varía por número).
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import verbo; assert verbo('JOURNEY', 'Out', 'Departure') == 'parte'"` (default sg).
    - `python -c "from src.story_engine.aois.grammar import verbo; assert verbo('JOURNEY', 'Out', 'Departure', number='pl') == 'parten'"`.
    - `python -c "from src.story_engine.aois.grammar import verbo; assert verbo('NOPE', 'NOPE', 'NOPE', number='pl') == 'realizan una acción en'"` (fallback pl).
    - `python -c "from src.story_engine.aois.grammar import predicado; assert predicado('CONFLICT', 'Struggle', 'Struggle', number='pl').startswith('luchan ')"`.
  - **Files**: `src/story_engine/aois/grammar.py`.

---

## T2 — Smoke pre-tests (gate)

- [ ] **T2 — Suite actual sigue verde post-refactor**
  - **Acceptance**: ningún test del suite rompe por el cambio de shape del dict ni por la signature extendida. Los wrappers `oracion*` siguen funcionando con su default sg (aún no migrados a llamar `interactiva_oracion` en este paso).
  - **Verify**:
    - `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/ -v"` → verde (baseline esperado: 31 aoi + resto, total cercano a los 334 pre-PR).
    - Si rojo, identificar la causa (típicamente: algún consumer no detectado en T0.1). Volver a T1.X correspondiente o documentar el caller en `notas.md` y decidir con humano.
  - **Files**: ninguno (validación).

---

## T3 — Extender test de cobertura

- [ ] **T3 — `test_every_real_atom_has_verbo_entry` requiere sg + pl no vacíos**
  - **Acceptance**: en `tests/unit/story_engine/aois/test_grammar_coverage.py`:
    - `test_every_real_atom_has_verbo_entry` ahora asserta para cada tupla real:
      1. `tupla in VERBOS_POR_ATOM`.
      2. `isinstance(VERBOS_POR_ATOM[tupla], dict)`.
      3. `"sg" in VERBOS_POR_ATOM[tupla]` y `VERBOS_POR_ATOM[tupla]["sg"]`.
      4. `"pl" in VERBOS_POR_ATOM[tupla]` y `VERBOS_POR_ATOM[tupla]["pl"]`.
    - Junta missing/incomplete en una lista única y reporta con mensaje claro.
    - `test_every_real_atom_has_objeto_entry` sin cambios.
    - `test_grammar_has_no_dead_entries` sin cambios estructurales (solo navega keys, no values).
  - **Verify**:
    - `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/aois/test_grammar_coverage.py -v"` → 3 tests verdes.
    - Si rojo, completar las entradas que falten en T1.2 y re-correr.
  - **Files**: `tests/unit/story_engine/aois/test_grammar_coverage.py`.

---

## T4 — Despachador y wrappers deprecated

- [ ] **T4.1 — `interactiva_oracion` con despacho sg/pl correcto**
  - **Acceptance**: reescritura del cuerpo de `interactiva_oracion(aoi, span, atom, heroes: list[str]) -> str`:
    - `if not heroes: raise ValueError("interactiva_oracion requiere al menos 1 hero")`.
    - `len == 1` → `partes = [sujeto(heroes[0]), predicado(aoi, span, atom, number="sg")]`.
    - `len == 2` → `partes = [sujeto(heroes[0]), predicado(aoi, span, atom, complemento=heroes[1], number="sg")]` (preserva semántica 2-chars de `text_generator`).
    - `len >= 3` → `sujetos = ", ".join(heroes[:-1]) + " y " + heroes[-1]`; `partes = [sujeto(sujetos), predicado(aoi, span, atom, number="pl")]`.
    - Return `" ".join(partes) + "."`.
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import interactiva_oracion; assert interactiva_oracion('JOURNEY', 'Out', 'Departure', ['Ana']) == 'Ana parte hacia lo desconocido.'"`.
    - `python -c "from src.story_engine.aois.grammar import interactiva_oracion; out = interactiva_oracion('SHIFTING LOVE', 'FirstMeeting', 'BoyMeetsGirl', ['Aurelia', 'Teo', 'Nora']); assert 'Aurelia, Teo y Nora' in out and 'conocen' in out and 'conoce ' not in out"`.
    - `python -c "from src.story_engine.aois.grammar import interactiva_oracion; import pytest; \nimport sys; \ntry:\n    interactiva_oracion('X', 'Y', 'Z', [])\n    sys.exit(1)\nexcept ValueError:\n    pass"`.
  - **Files**: `src/story_engine/aois/grammar.py`.

- [ ] **T4.2 — Wrappers `oracion*` thin + `@deprecated` en docstring**
  - **Acceptance**:
    - `oracionUnicoSujeto(aoi, span, atom, hero)` → `return interactiva_oracion(aoi, span, atom, [hero])`. Docstring con sección `.. deprecated::` apuntando a `interactiva_oracion`.
    - `oracionDosSujetos(aoi, span, atom, hero, sujeto2)` → `return interactiva_oracion(aoi, span, atom, [hero, sujeto2])`. Docstring idem.
    - `oracionMultipleSujetos(aoi, span, atom, hero, sujeto2, sujeto3)` → `return interactiva_oracion(aoi, span, atom, [hero, sujeto2, sujeto3])`. Docstring idem.
    - **Sin** `warnings.warn(DeprecationWarning)` runtime (D6 del plan).
    - Signatures originales preservadas exactamente (R5).
  - **Verify**:
    - `python -c "from src.story_engine.aois.grammar import oracionUnicoSujeto; assert oracionUnicoSujeto('JOURNEY', 'Out', 'Departure', 'Ana') == 'Ana parte hacia lo desconocido.'"`.
    - `python -c "from src.story_engine.aois.grammar import oracionDosSujetos; assert oracionDosSujetos('CONFLICT', 'Struggle', 'Struggle', 'Aurelia', 'Teo').startswith('Aurelia lucha ') and ' Teo.' in oracionDosSujetos('CONFLICT', 'Struggle', 'Struggle', 'Aurelia', 'Teo')"`.
    - `python -c "from src.story_engine.aois.grammar import oracionMultipleSujetos; out = oracionMultipleSujetos('TASK', 'TaskSet', 'DifficultTask', 'Ana', 'Beto', 'Cora'); assert 'Ana, Beto y Cora' in out and 'reciben' in out"`.
  - **Files**: `src/story_engine/aois/grammar.py`.

---

## T5 — Migrar `text_generator.py`

- [ ] **T5 — `text_generator` usa solo `interactiva_oracion(list)`**
  - **Acceptance**: en `src/story_engine/aois/text_generator.py`:
    - Imports: `from src.story_engine.aois.grammar import interactiva_oracion` (eliminando los 3 imports actuales).
    - Cuerpo del loop interno reducido a una sola call:
      ```python
      def generate_text(schema: PlotSchema) -> str:
          text = ""
          for i in schema.plots_span:
              for j in i.plots_atoms:
                  heroes = list(j.characters.values())
                  text += interactiva_oracion(i.axis_of_interest, i.name, j.name, heroes) + "\n"
          return text
      ```
    - Cierra el bug latente donde `len(characters) >= 4` perdía los chars 4+.
  - **Verify**:
    - `grep -n "oracionUnicoSujeto\|oracionDosSujetos\|oracionMultipleSujetos" src/story_engine/aois/text_generator.py` → 0 matches.
    - `grep -n "interactiva_oracion" src/story_engine/aois/text_generator.py` → 1 import + 1 call.
    - `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/ -v"` → verde sin regresión.
  - **Files**: `src/story_engine/aois/text_generator.py`.

---

## T6 — Nuevo test de conjugación

- [ ] **T6 — `test_grammar_conjugation.py` con invariantes + 5 golden tests**
  - **Acceptance**: archivo nuevo `tests/unit/story_engine/aois/test_grammar_conjugation.py` con:

    **(a) Invariante parametrizado sobre las 43 tuplas reales** (`pytest.mark.parametrize` sobre el resultado de `_all_aoi_span_atom_tuples()`):
    - `test_sg_differs_from_pl(tupla)`: `VERBOS_POR_ATOM[tupla]['sg'] != VERBOS_POR_ATOM[tupla]['pl']`. Si aparece alguna excepción legítima (verbo invariante en español), whitelistearla explícitamente con motivo documentado.

    **(b) Invariantes del despachador**:
    - `test_dispatcher_len_1_is_singular`: `interactiva_oracion('JOURNEY', 'Out', 'Departure', ['Ana'])` contiene `verbo('JOURNEY','Out','Departure','sg')` y no contiene la forma `pl`.
    - `test_dispatcher_len_2_singular_with_complement`: `interactiva_oracion('CONFLICT', 'Struggle', 'Struggle', ['Ana', 'Beto'])` contiene `verbo('CONFLICT','Struggle','Struggle','sg')` y termina con `'Beto.'`.
    - `test_dispatcher_len_3_plural_coordinated`: `interactiva_oracion('SHIFTING LOVE', 'FirstMeeting', 'BoyMeetsGirl', ['Ana','Beto','Cora'])` contiene `verbo(...,'pl')` y `'Ana, Beto y Cora'`.
    - `test_dispatcher_len_4_plural_coordinated`: idem len=4 — cierra el bug del cap a 3.
    - `test_dispatcher_empty_raises`: `interactiva_oracion(..., [])` levanta `ValueError`.

    **(c) Golden tests literales** (5 casos):
    - `test_a4_regression_kidnapping_rescue_plural`: `interactiva_oracion('KIDNAPPING', 'Rescue', 'Rescue', ['Ana','Beto','Cora'])` produce un string con `'son rescatados'`, sin `'es rescatado'` (cierra A4 con un caso que también valida el fix histórico de PR #73).
    - `test_simetric_regression_singular_with_originally_plural_only`: `oracionUnicoSujeto('RELENTING GUARDIAN', 'Obstacle', 'UnrelentingGuardian', 'Aurelia')` contiene `'es impedido'`, no `'son impedidos'`.
    - `test_couple_wedding_relenting`: `interactiva_oracion('RELENTING GUARDIAN', 'Joining', 'Wedding', ['Aurelia', 'Teo'])` produce un string con `'se casa'` (sg+complemento, preserva semántica 2-chars) y termina con `'Teo.'`.
    - `test_wrapper_unico_sujeto_backcompat`: `oracionUnicoSujeto('JOURNEY', 'Out', 'Departure', 'Ana') == 'Ana parte hacia lo desconocido.'`.
    - `test_wrapper_multiple_sujetos_backcompat`: `oracionMultipleSujetos('TASK', 'TaskSet', 'DifficultTask', 'Ana', 'Beto', 'Cora')` contiene `'Ana, Beto y Cora'` y `'reciben'`.
  - **Verify**:
    - `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/aois/test_grammar_conjugation.py -v"` → ≥10 tests verdes (5 + parametrizados + dispatcher).
    - Si algún `test_sg_differs_from_pl` falla, revisar la entrada en T1.2 y corregir.
  - **Files**: `tests/unit/story_engine/aois/test_grammar_conjugation.py` (NUEVO).

---

## T7 — Demo

- [ ] **T7 — `main()` de `grammar.py` muestra caso pl coordinado**
  - **Acceptance**: el `main()` demo se actualiza para incluir un caso con `len(heroes) >= 3` mostrando conjugación plural. Las 2 invocaciones existentes con `interactiva_oracion(..., 3 heroes)` ya estaban — sólo confirmar que ahora muestran el verbo plural correcto.
  - **Verify**:
    - `docker compose exec -T web python -m src.story_engine.aois.grammar` corre sin error.
    - Output del bloque "3. Múltiples sujetos" contiene `'reciben'` y `'regresan'` (en lugar de `'recibe'` y `'regresa'`).
  - **Files**: `src/story_engine/aois/grammar.py` (eventual ajuste cosmético en el demo).

---

## T8 — Docs

- [ ] **T8.1 — Audit doc: marcar A4 como ✅ Resuelto**
  - **Acceptance**: en `docs/audits/2026-05-19-aoi-grammar-system.md`:
    - Línea de A4 tachada con `~~...~~` + `**✅ Resuelto en PR <numero>**` + link a este spec.
    - Banner superior (si aplica) menciona el nuevo PR junto a #60/#73/#74.
    - Tabla de tracking de items actualizada.
  - **Verify**:
    - `grep -n "A4" docs/audits/2026-05-19-aoi-grammar-system.md` muestra el item tachado y resuelto.
    - `grep -n "grammar-verb-conjugation" docs/audits/2026-05-19-aoi-grammar-system.md` → al menos 1 link al spec.
  - **Files**: `docs/audits/2026-05-19-aoi-grammar-system.md`.

- [ ] **T8.2 — Reference doc: actualizar §6.3 Limitaciones**
  - **Acceptance**: en `docs/architecture/aoi-grammar-system.md`:
    - §6.3 Limitaciones: el ítem A4 (concordancia plural) queda tachado o eliminado, con nota inline `(resuelto en PR <numero>)`.
    - A3 y A5 se preservan tal cual (fuera de scope).
    - Si §6 menciona explícitamente el bug "Aurelia y Teo conoce a Nora", actualizar el ejemplo a la versión correcta.
  - **Verify**:
    - `grep -n "A4\|concordancia\|plural" docs/architecture/aoi-grammar-system.md` muestra la actualización.
  - **Files**: `docs/architecture/aoi-grammar-system.md`.

---

## T9 — Verificación end-to-end

- [ ] **T9.1 — Suite aois completo verde**
  - **Acceptance**: tests del scope pasan.
  - **Verify**: `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/story_engine/aois/ -v"` → todos passed (4 cobertura + ≥10 conjugation + resto existente).
  - **Files**: ninguno (validación).

- [ ] **T9.2 — Smoke suite completo**
  - **Acceptance**: `tests/unit/` (excluyendo slow) no introduce regresiones.
  - **Verify**: `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/ -m 'not slow'"` → ≥344 passed / 0 failed. Si el conteo difiere por +/-2 está bien (depende de parametrizados).
  - **Files**: ninguno.

- [ ] **T9.3 — Lint + format**
  - **Acceptance**: ruff limpio.
  - **Verify**:
    - `docker compose exec web ruff check src/story_engine/aois/grammar.py src/story_engine/aois/text_generator.py tests/unit/story_engine/aois/test_grammar_coverage.py tests/unit/story_engine/aois/test_grammar_conjugation.py` → exit 0.
    - `docker compose -f docker-compose.yml -f docker-compose.dev.yml run --rm --entrypoint "" web ruff format src/story_engine/aois/grammar.py src/story_engine/aois/text_generator.py tests/unit/story_engine/aois/test_grammar_coverage.py tests/unit/story_engine/aois/test_grammar_conjugation.py` → sin diff post-format en re-run.
  - **Files**: posibles ajustes cosméticos de format (idealmente cero).

---

## T10 — Cierre

- [ ] **T10.1 — Commit único + push**
  - **Acceptance**:
    - 1 solo commit con todos los cambios: `grammar.py`, `text_generator.py`, 2 tests, 2 docs (audit + reference), 3-4 SDD docs (`spec.md`, `plan.md`, `tasks.md` + opcional `notas.md`).
    - Mensaje en Conventional Commits según el template del plan.
    - Sin trailer `Co-Authored-By`. Author `lucho.capretti@gmail.com`.
    - Push a `origin/fix/grammar-verb-conjugation`.
  - **Verify**:
    - `git log --oneline -1` muestra el commit.
    - `git show --stat HEAD` lista 7–9 archivos.
    - `git log -1 --format="%ae"` → `lucho.capretti@gmail.com`.
    - `git log -1 --format="%B"` no contiene `Co-Authored-By`.
    - `git push -u origin fix/grammar-verb-conjugation` succeeds.
  - **Files**: todos los del PR.

- [ ] **T10.2 — Abrir PR contra `main`**
  - **Acceptance**: PR creado en GitHub con base = `main` (no contra umbrella). Descripción menciona el item A4 del audit y linkea al spec.
  - **Verify**:
    - `gh pr view <num> --repo JuanPabloConde10/tesis --json baseRefName,headRefName` → `baseRefName=main`, `headRefName=fix/grammar-verb-conjugation`.
    - Body del PR menciona `docs/audits/2026-05-19-aoi-grammar-system.md` y `docs/specs/2026-05-23-grammar-verb-conjugation/spec.md`.
  - **Files**: ninguno local.

---

## Resumen de archivos tocados

| Archivo | Acción | Origen |
|---|---|---|
| `src/story_engine/aois/grammar.py` | Modificado: dicts a {sg,pl} + verbo/predicado con `number` kwarg + interactiva_oracion despachador + wrappers @deprecated + demo | T1, T4, T7 |
| `src/story_engine/aois/text_generator.py` | Modificado: usa solo `interactiva_oracion(list)` | T5 |
| `tests/unit/story_engine/aois/test_grammar_coverage.py` | Modificado: assert sg+pl no vacíos | T3 |
| `tests/unit/story_engine/aois/test_grammar_conjugation.py` | NUEVO: invariantes + 5 golden | T6 |
| `docs/audits/2026-05-19-aoi-grammar-system.md` | Modificado: A4 ✅ Resuelto | T8.1 |
| `docs/architecture/aoi-grammar-system.md` | Modificado: §6.3 actualizado | T8.2 |
| `docs/specs/2026-05-23-grammar-verb-conjugation/spec.md` | NUEVO (esta sesión) | SDD Fase 1 |
| `docs/specs/2026-05-23-grammar-verb-conjugation/plan.md` | NUEVO (esta sesión) | SDD Fase 2 |
| `docs/specs/2026-05-23-grammar-verb-conjugation/tasks.md` | NUEVO (esta sesión) | SDD Fase 3 |
| `docs/specs/2026-05-23-grammar-verb-conjugation/notas.md` | NUEVO si hay hallazgos | T0.1 + T1.2 (opcional) |

**Total estimado**: 9–10 archivos, ~250 LOC sumando spec/plan/tasks + ~150 LOC de código real (dicts expandidos + despachador + wrappers + 2 tests).

## Tiempo estimado

- T0 + T0.1 (precondiciones): 10 min.
- T1 (refactor dicts + signatures): 40 min.
- T2 (smoke gate): 5 min.
- T3 (extender cobertura): 10 min.
- T4 (despachador + wrappers): 15 min.
- T5 (text_generator): 10 min.
- T6 (test conjugación): 30 min.
- T7 (demo): 5 min.
- T8 (docs): 10 min.
- T9 (smoke + lint): 10 min.
- T10 (commit + PR): 10 min.

**Total real**: ~155 min. Margen para imprevistos (R3 conjugaciones dudosas): 30 min extras.

# Tasks: Doc real del sistema AOI/grammar

> Tareas discretas para implementar [`./spec.md`](./spec.md) según [`./plan.md`](./plan.md). PR puramente documental. Orden secuencial.

---

## Pre-implementación

- [ ] **T0 — Confirmar branch y precondiciones**
  - **Acceptance**: estamos en `docs/aoi-grammar-system-reference`, working tree clean, base = `audit/aoi-grammar-system` (origin actualizado, ya tiene #73 + #74).
  - **Verify**:
    - `git branch --show-current` → `docs/aoi-grammar-system-reference`.
    - `git status` → clean.
    - `git log --oneline audit/aoi-grammar-system..HEAD` → vacío.
  - **Files**: ninguno.

---

## Lectura previa (insumos)

- [ ] **T1 — Lectura estructurada del código fuente**
  - **Acceptance**: tener mapeo mental claro de:
    - Los 15 AOIs (nombre, # spans, protagonist_role, roles, ubicación de archivo).
    - Las 5 estrategias en `schema_generator.py` (signature de cada `_interleave_*`).
    - Los 5 modos: `mode0.py`, `mode1.py`, `mode2.py`, `_generate_mode_3`, `_generate_mode_4` en `modes.py` (inputs, defaults, pipeline).
    - `character_assigner.py:assign_names` vs `assign_names_by_attributes`.
    - `character_attributes.py`: `ROLE_ATTRIBUTE_PROFILES`, `ROLE_ATTRIBUTE_WEIGHTS`, `DEFAULT_ROLE_PROFILE`, función Hungarian.
    - `grammar.py` post-#74: `VERBOS_POR_ATOM`, `OBJETOS_POR_ATOM`, `FALLBACK_VERBO`, `FALLBACK_OBJETO`, `interactiva_oracion`.
  - **Verify**: `ls src/story_engine/aois/all_aoi/*.py | wc -l` → 15. Comprensión validada al poder describir cada uno sin re-leer.
  - **Files**: ninguno (lectura).

---

## Esqueleto del doc

- [ ] **T2 — Crear esqueleto con headings y TL;DR**
  - **Acceptance**: archivo `docs/architecture/aoi-grammar-system.md` con:
    - `# Sistema AOI / grammar — referencia` (H1)
    - TL;DR de 3-5 líneas debajo del H1
    - 7 secciones `## 1. Modelo mental`, `## 2. Catálogo de AOIs`, `## 3. Estrategias de interleaving`, `## 4. Modos de generación (0..4)`, `## 5. Asignación de personajes a roles`, `## 6. Estado del léxico`, `## 7. Punteros`
    - Cada sección con 1 línea placeholder de qué va a contener
  - **Verify**:
    - `grep -c "^## " docs/architecture/aoi-grammar-system.md` → 7.
    - `grep -c "^# " docs/architecture/aoi-grammar-system.md` → 1.
  - **Files**: `docs/architecture/aoi-grammar-system.md` (NUEVO).

---

## Contenido por sección

- [ ] **T3 — §1 Modelo mental (3 capas)**
  - **Acceptance**: descripción de las 3 capas (AOIs / SchemaGenerator / grammar), 1-2 párrafos por capa, con identificadores en backticks. Incluye snippet Python mostrando la estructura de un `AxisOfInterest` real (JOURNEY como ejemplo mínimo).
  - **Verify**: la sección menciona `AxisOfInterest`, `PlotSpan`, `PlotAtom`, `PlotSchema`, `src/story_engine/aois/all_aoi/`, `schema_generator.py`, `grammar.py`. Todos grepean limpio contra el código.
  - **Files**: `docs/architecture/aoi-grammar-system.md`.

- [ ] **T4 — §2 Catálogo de AOIs (tabla resumen + RAGS 2 RICHES expandido)**
  - **Acceptance**:
    - Tabla con 15 filas: `name` | `protagonist_role` | `# spans` | `roles` | descripción narrativa 1 línea | archivo en `all_aoi/`.
    - Subsección expandida `### 2.1 Ejemplo en detalle: RAGS 2 RICHES` con los 4 spans + 4 atoms transcritos del archivo real (citar literal post-#60 + #73 + #74).
  - **Verify**:
    - Tabla tiene 15 filas (`grep -c "^| " ... | head -20`).
    - Cada `name` de la tabla matchea exactamente un archivo en `src/story_engine/aois/all_aoi/`.
    - El bloque RAGS 2 RICHES expandido tiene los nombres de spans/atoms idénticos a `rags2_riches.py`.
  - **Files**: `docs/architecture/aoi-grammar-system.md`.

- [ ] **T5 — §3 Estrategias de interleaving (5 con ejemplo consistente)**
  - **Acceptance**:
    - Tabla con 5 filas: `name` | descripción 1 línea | función en `schema_generator.py`.
    - Subsección con el input hipotético (AOI `A` con 3 spans, AOI `B` con 2 spans) y los 5 outputs comparables (sequential / round_robin / weighted_round_robin / random / llm).
    - Para `weighted_round_robin`, mostrar el caso con pesos `A=2, B=1`.
    - Mención del dict `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` y sus 4 AOIs reales con peso 2 (sin transcribir, puntero al archivo).
  - **Verify**: las 5 strategies mencionadas matchean exactamente los métodos `_interleave_*` en `schema_generator.py`. El output ejemplo de `weighted_round_robin` es matemáticamente correcto.
  - **Files**: `docs/architecture/aoi-grammar-system.md`.

- [ ] **T6 — §4 Modos de generación (0..4)**
  - **Acceptance**: tabla con 5 filas (mode 0, 1, 2, 3, 4), columnas: `Pipeline` | `Inputs requeridos` | `Estrategia default` | `generation_method default` | `Notas`. Bajo la tabla, un párrafo por modo (o uno solo si es corto) explicando matices que no entran en la tabla (ej. "mode 0 = baseline puro sin schema ni gramática").
  - **Verify**: defaults concuerdan con código (`mode2.py:67` strategy default `sequential`; `modes.py:148, 233` strategy default `random`; `generation_method` defaults `gramatica` / `aoi_directo` según corresponda).
  - **Files**: `docs/architecture/aoi-grammar-system.md`.

- [ ] **T7 — §5 Asignación de personajes a roles**
  - **Acceptance**: descripción de los 2 paths:
    - `assign_names(schema, names, allow_reuse)` → random + cache `aoi_role_to_name` para consistencia intra-AOI. Usado en mode 3.
    - `assign_names_by_attributes(schema, characters, allow_reuse)` → Hungarian sobre `ROLE_ATTRIBUTE_PROFILES` ponderado por `ROLE_ATTRIBUTE_WEIGHTS` por rol. Fallback greedy si `n_chars < n_roles` o si Hungarian falla. Usado en mode 4.
    - Mencionar `DEFAULT_ROLE_PROFILE` para roles no listados.
    - 1 párrafo sobre `WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS` ya está en §3 — acá puntero cruzado, sin duplicar.
  - **Verify**: signatures matchean código. `scipy.optimize.linear_sum_assignment` mencionado correctamente.
  - **Files**: `docs/architecture/aoi-grammar-system.md`.

- [ ] **T8 — §6 Estado del léxico**
  - **Acceptance**:
    - Descripción de `VERBOS_POR_ATOM` y `OBJETOS_POR_ATOM` (dicts module-level en `grammar.py`).
    - Mención del fallback (`FALLBACK_VERBO = "realiza una acción en"`, `FALLBACK_OBJETO = ""`).
    - Cómo extender: agregar atom nuevo en un AOI ⇒ agregar entrada en ambos dicts ⇒ el test `test_grammar_has_no_dead_entries` y `test_every_real_atom_has_*_entry` te avisa si te olvidás (referencia a `tests/unit/story_engine/aois/test_grammar_coverage.py`).
    - Mención de las funciones `oracionUnicoSujeto`, `oracionDosSujetos`, `oracionMultipleSujetos`, `interactiva_oracion` como API pública.
    - Limitaciones conocidas explícitas pero **factual** (sin "esto está mal"): sin concordancia verbo-sujeto plural (A4), preposición acoplada al objeto (A5). Punteros al audit para análisis.
  - **Verify**: signatures grepean limpio. El nombre `interactiva_oracion` (post-#74) está, no `interactivon_oracion`.
  - **Files**: `docs/architecture/aoi-grammar-system.md`.

- [ ] **T9 — §7 Punteros**
  - **Acceptance**: lista de links a:
    - `docs/audits/2026-05-19-aoi-grammar-system.md` — auditoría con hallazgos y plan de mejora.
    - `docs/prompts/prompts-live.md` — snapshot de prompts vivos.
    - `docs/research/experiments.md` — diseño experimental.
    - SDD specs relevantes: PR #60 (`2026-05-19-feat-aois-interleaving-and-role-matching`), PR #73 (`2026-05-21-grammar-coverage-tests-and-typos`), PR #74 (`2026-05-21-modes-logger-grammar-cleanup`), este PR (`2026-05-21-aoi-grammar-system-reference`).
    - `src/story_engine/aois/registry.py` — entrypoint canónico para enumerar AOIs en runtime.
  - **Verify**: todos los paths existen (`test -f` cada uno).
  - **Files**: `docs/architecture/aoi-grammar-system.md`.

---

## Validación

- [ ] **T10 — Re-lectura + grep cruzado de identificadores**
  - **Acceptance**:
    - Re-leer el doc de corrido detectando inconsistencias internas, repeticiones, lagunas, contradicciones con el audit.
    - Self-check de tono: ningún parágrafo dice "esto está mal" / "deberíamos" / "bug" / "TODO". Si aparece, mover al audit o borrar.
    - Grep cruzado: cada identificador en backticks (función, clase, archivo, constante) existe en el código.
    - Doc entre 300 y 500 líneas (`wc -l`). Si sale del rango → documentar el porqué en `notas.md`.
  - **Verify**:
    - Comando del spec (loop de grep) → cero "STALE: X".
    - `wc -l docs/architecture/aoi-grammar-system.md` ∈ [300, 500] (o nota en `notas.md`).
    - `grep -iE "esto está mal|debería(mos)?|TODO|fixme|bug" docs/architecture/aoi-grammar-system.md` → solo matches que sean refs neutrales al audit, no juicios propios.
  - **Files**: posibles correcciones en `docs/architecture/aoi-grammar-system.md`.

---

## Indexación y cierre del audit

- [ ] **T11 — Indexar en `docs/README.md`**
  - **Acceptance**: agregar fila en la tabla de `architecture/` apuntando al nuevo doc. Descripción 1 línea ("Stack neuro-simbólico: AOIs, estrategias de composición, modos y léxico.").
  - **Verify**: `grep "aoi-grammar-system" docs/README.md` → 1 match en la tabla de architecture/.
  - **Files**: `docs/README.md`.

- [ ] **T12 — Actualizar audit (item G ✅)**
  - **Acceptance**: en `docs/audits/2026-05-19-aoi-grammar-system.md`, el item G de la sección "G. Transversal / docs" queda marcado como ✅ Resuelto en este PR, con link relativo a `../architecture/aoi-grammar-system.md`. El banner superior NO se reescribe completo — solo se agrega una línea o se ajusta para mencionar este PR si corresponde.
  - **Verify**:
    - `grep "aoi-grammar-system.md" docs/audits/2026-05-19-aoi-grammar-system.md` → ≥ 1 match (link al nuevo doc).
    - Item G visible con marcador ✅ o equivalente.
  - **Files**: `docs/audits/2026-05-19-aoi-grammar-system.md`.

---

## Verificación final

- [ ] **T13 — Smoke del suite**
  - **Acceptance**: defensa contra commit accidentalmente roto (no debería pasar nada porque es doc puro, pero confirmar).
  - **Verify**: `docker compose exec -T web bash -c "cd /app && python -m pytest tests/unit/ -m 'not slow'"` → 334 passed / 0 failed.
  - **Files**: ninguno.

---

## Cierre

- [ ] **T14 — Commit único + push + PR**
  - **Acceptance**:
    - Un solo commit con: doc nueva, `docs/README.md`, audit doc, 3 archivos SDD (+ `notas.md` si corresponde).
    - Mensaje Conventional Commits, describe el contenido + cierre del item G del audit + SDD. Sin `Co-Authored-By`. Author `lucho.capretti@gmail.com`.
    - Push a `origin/docs/aoi-grammar-system-reference`.
    - PR creado contra base = `audit/aoi-grammar-system`, descripción mencionando contenido + cierre del item G del audit + link al spec.
  - **Verify**:
    - `git show --stat HEAD` lista entre 5 y 7 archivos.
    - `git log -1 --format="%ae"` → `lucho.capretti@gmail.com`.
    - `git log -1 --format="%B"` no contiene `Co-Authored-By`.
    - `gh pr view <num> --json baseRefName,headRefName` → `audit/aoi-grammar-system` / `docs/aoi-grammar-system-reference`.
  - **Files**: todos los del PR.

---

## Resumen de archivos tocados

| Archivo | Acción | Origen |
|---|---|---|
| `docs/architecture/aoi-grammar-system.md` | NUEVO | T2-T10 |
| `docs/README.md` | Modificado: +1 fila | T11 |
| `docs/audits/2026-05-19-aoi-grammar-system.md` | Modificado: item G ✅ | T12 |
| `docs/specs/2026-05-21-aoi-grammar-system-reference/spec.md` | NUEVO (esta sesión) | SDD Fase 1 |
| `docs/specs/2026-05-21-aoi-grammar-system-reference/plan.md` | NUEVO (esta sesión) | SDD Fase 2 |
| `docs/specs/2026-05-21-aoi-grammar-system-reference/tasks.md` | NUEVO (esta sesión) | SDD Fase 3 |
| `docs/specs/2026-05-21-aoi-grammar-system-reference/notas.md` | NUEVO si hay hallazgos | T10 opcional |

**Total estimado**: 6-7 archivos. ~350-450 líneas de doc + ~150 de SDD.

## Tiempo estimado

- T0 + T1: 35 min (precheck + lectura).
- T2-T9: ~170 min (esqueleto + 7 secciones).
- T10: 20 min (validación + relectura).
- T11 + T12: 10 min (índice + audit).
- T13: 5 min (smoke).
- T14: 15 min (commit + PR).

**Total real**: ~255 min (~4h 15min). Margen 45 min.

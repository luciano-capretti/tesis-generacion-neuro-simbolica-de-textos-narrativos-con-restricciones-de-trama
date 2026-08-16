# Tasks: limpieza y reorganización de carpetas raíz del repo

Lista accionable derivada de [`./plan.md`](./plan.md). Cada task = 1 commit en `refactor/root-folder-cleanup`.

Orden estricto: del 1 al 7. No reordenar — los commits 4-6 dependen de que 1-3 hayan despejado renames sin imports primero.

---

- [ ] **T0 — Commit del SDD (spec/plan/tasks)**
  - **Acceptance**: `docs/specs/2026-05-17-root-folder-cleanup/` con `spec.md`, `plan.md`, `tasks.md` versionados.
  - **Verify**: `git log --oneline -1` muestra el commit; `git diff main..HEAD --stat` lista los 3 archivos.
  - **Files**: `docs/specs/2026-05-17-root-folder-cleanup/{spec,plan,tasks}.md`.

---

- [ ] **T1 — `docs/notes/` ← `ideas/` + `improves/`**
  - **Acceptance**: Carpeta `docs/notes/` contiene `idea1.txt`, `idea2.txt`, `idea3.txt`, `improve1.txt`, `README.md`. Carpetas `ideas/` e `improves/` no existen.
  - **Verify**:
    ```bash
    ls docs/notes/
    test ! -d ideas && test ! -d improves && echo OK
    ```
  - **Files**:
    - `git mv ideas/idea1.txt docs/notes/idea1.txt` (idem 2, 3)
    - `git mv improves/improve1.txt docs/notes/improve1.txt`
    - `rmdir ideas improves`
    - Crear `docs/notes/README.md` (≤ 20 líneas, propósito de la carpeta).

---

- [ ] **T2 — `corpus/` + `tools/corpus_prep/` ← `books/`**
  - **Acceptance**: `corpus/` con `grimm/`, `short-tales/`, `titulos.txt`, `README.md`. `tools/corpus_prep/` con `evaluate.py`, `script_libros.py`, `script_titulos.py`, `__init__.py` vacío. `books/` no existe.
  - **Verify**:
    ```bash
    ls corpus/ tools/corpus_prep/
    test ! -d books && echo OK
    grep -rn "books/" src/ tools/ docs/ tests/ | grep -v "docs/specs/" | grep -v "docs/CARRY_OVER" | grep -v "\.git/"
    # debe devolver 0 matches (o solo referencias históricas en specs viejos)
    ```
  - **Files**:
    - `git mv books/grimm corpus/grimm`
    - `git mv books/short-tales corpus/short-tales`
    - `git mv books/titulos.txt corpus/titulos.txt`
    - `mkdir -p tools/corpus_prep && git mv books/evaluate.py books/script_libros.py books/script_titulos.py tools/corpus_prep/`
    - `rmdir books`
    - Crear `corpus/README.md`, `tools/corpus_prep/__init__.py` vacío.

---

- [ ] **T3 — `assets/screenshots/` ← `imgs/`**
  - **Acceptance**: `assets/screenshots/` contiene `book/`, `spread/`, `preview/` y demás subcarpetas/archivos de `imgs/`. `imgs/` no existe.
  - **Verify**:
    ```bash
    ls assets/screenshots/
    test ! -d imgs && echo OK
    grep -rn "imgs/" src/ tools/ docs/ tests/ frontend/src/ | grep -v "docs/specs/" | grep -v "\.git/"
    # debe devolver 0 (no se importa desde código)
    ```
  - **Files**:
    - `mkdir -p assets && git mv imgs assets/screenshots`

---

- [ ] **T4 — `src/story_engine/analysis/` ← `story_analysis/` + actualizar imports**
  - **Acceptance**: Package `src/story_engine/analysis/` con `__init__.py`, `corpus_anonymize.py`, `feature_extraction.py`. `story_analysis/` no existe. 4 imports actualizados.
  - **Verify**:
    ```bash
    test ! -d story_analysis && echo OK
    grep -rn "from story_analysis\|import story_analysis" src/ tools/ tests/
    # debe devolver 0
    docker compose up --build -d
    docker compose exec web pytest tests/unit/ -v
    docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
    ```
  - **Files**:
    - `git mv story_analysis src/story_engine/analysis`
    - Editar `src/domains/stories/services/story_disk.py` línea 10: `from story_analysis.feature_extraction` → `from src.story_engine.analysis.feature_extraction`
    - Editar `scripts/generate_stories.py` línea 34: `from story_analysis.corpus_anonymize` → `from src.story_engine.analysis.corpus_anonymize`
    - Editar `scripts/extract_features.py` línea 32: `from story_analysis.feature_extraction` → `from src.story_engine.analysis.feature_extraction`
    - (Si aparecen más imports en el grep previo, agregar a la lista)

---

- [ ] **T5 — `src/.../experiments_data.py` ← `experiments/data.py` + actualizar import**
  - **Acceptance**: `src/domains/stories/services/story/experiments_data.py` existe. `experiments/data.py` no existe. Import en `generation_service.py` actualizado.
  - **Verify**:
    ```bash
    test ! -f experiments/data.py && echo OK
    grep -rn "from experiments\.data\|import experiments\.data" src/ tools/ tests/
    # debe devolver 0
    docker compose exec web pytest tests/unit/stories/ -v
    ```
  - **Files**:
    - `git mv experiments/data.py src/domains/stories/services/story/experiments_data.py`
    - Editar `src/domains/stories/services/story/generation_service.py` línea 32: `from experiments.data import get_experiments` → `from src.domains.stories.services.story.experiments_data import get_experiments`

---

- [ ] **T6 — `tools/experiments/` + `tools/cli/` ← resto de `experiments/` + `scripts/`**
  - **Acceptance**: `tools/experiments/` con `run_storygen_matrix.py`, `test_one_story.py`, `storygen_options.json`, `__init__.py`. `tools/cli/` con todos los `.py` y subcarpetas bash de `scripts/`. `experiments/` y `scripts/` no existen. `.gitignore` actualizado. `tools/__init__.py` vacío creado.
  - **Verify**:
    ```bash
    ls tools/experiments/ tools/cli/
    test ! -d experiments && test ! -d scripts && echo OK
    grep -n "experiments/results\|scripts/" .gitignore
    # debe mostrar la entrada actualizada a tools/experiments/results/
    docker compose exec web python -m tools.experiments.run_storygen_matrix --help 2>&1 | head -5
    # no debe explotar con ModuleNotFoundError
    bash tools/cli/test-admin-roles/01-roles.sh
    bash tools/cli/test-hardening/01-pair-type-gate.sh
    ```
  - **Files**:
    - `mkdir -p tools/experiments tools/cli`
    - `git mv experiments/__init__.py experiments/run_storygen_matrix.py experiments/test_one_story.py experiments/storygen_options.json tools/experiments/`
    - `git mv scripts/* tools/cli/` (todo: `.py`, `.sh`, subcarpetas `test-admin-roles/`, `test-hardening/`)
    - `rmdir experiments scripts`
    - Crear `tools/__init__.py` vacío.
    - Editar `.gitignore`: `experiments/results/` → `tools/experiments/results/`.

---

- [ ] **T7 — Docs + cierre**
  - **Acceptance**: `CLAUDE.md` sección "Estructura" reescrita con el árbol nuevo. `docs/EXPERIMENTS.md` y `docs/EVALUATOR_DATA.md` con paths actualizados si referenciaban `experiments/` o `scripts/`. `docs/CARRY_OVER.md` con este refactor cerrado. `README.md` actualizado si lista carpetas top-level.
  - **Verify**:
    ```bash
    grep -rn "books/\|story_analysis/\|^experiments/\|^scripts/\|imgs/\|^ideas/\|^improves/" CLAUDE.md README.md docs/ \
      | grep -v "docs/specs/" \
      | grep -v "docs/CARRY_OVER.md"
    # debe devolver 0 referencias rotas (los specs viejos pueden conservar paths históricos)

    # Verificación final completa:
    docker compose up --build -d
    docker compose exec web pytest tests/unit/ -v
    docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth
    docker compose exec web ruff check src/ tools/
    ```
  - **Files**:
    - `CLAUDE.md` (sección "Estructura")
    - `docs/EXPERIMENTS.md` (si tiene paths viejos)
    - `docs/EVALUATOR_DATA.md` (si tiene paths viejos)
    - `docs/CARRY_OVER.md` (agregar entrada de cierre)
    - `README.md` (si lista carpetas top-level)

---

- [ ] **T8 — Smoke manual end-to-end + abrir PR**
  - **Acceptance**: 1 cuento generado por `/requerimiento` (mode 4) y 1 par generado por `/api/public/pairs` se guardan correctamente en DB. PR contra `main` abierto con descripción completa.
  - **Verify**:
    - UI: login → `/requerimiento` → generar 1 mode 4 → confirmar en DB `story_generations` row + `judge_evaluations` row + `story_documents` row (`persisted_to_disk=true`).
    - UI pública: `/evaluator` → completar form → confirmar `story_pairs` row con `judge_eval_a` y `judge_eval_b` populated.
    - `gh pr view` muestra el PR contra `main` con link al spec.
  - **Files**: ninguno editado, solo verificación + creación de PR.

---

## Convenciones aplicables

- Cada commit usa Conventional Commits sin `Co-Authored-By`.
- Mensaje de commit: tipo + alcance + qué se mueve, ej. `refactor(repo): mover books/ a corpus/ y tools/corpus_prep/`.
- Verificar **después de cada commit** que `pytest tests/unit/` pasa (al menos los tests del dominio tocado).
- Si T4 o T5 rompen tests, **no avanzar** a T6 — fixear primero.
- T8 solo si T1-T7 están todos cerrados con verificación verde.

## Out of scope (recordatorio)

- Cualquier cambio en `frontend/`.
- Cualquier cambio en `src/api/`, `src/core/`, `src/domains/{auth,admin,evaluation}/`, `src/llm/`, `src/story_engine/{aois,modes}/`.
- Tocar `data/`, `backups/`, `alembic/`, `tests/` (estructura).
- Borrar archivos del corpus o screenshots.
- El nuevo modo de interleaving RR-pesos (rama aparte después del merge).

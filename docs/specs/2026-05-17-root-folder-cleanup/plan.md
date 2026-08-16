# Plan: limpieza y reorganización de carpetas raíz del repo

Plan técnico para implementar [`./spec.md`](./spec.md). Rama: `refactor/root-folder-cleanup` (ya creada desde `main`).

## Enfoque general

Un solo PR, **7 commits chicos** ordenados por riesgo creciente. Cada commit es self-contained y deja la build verde — se puede `git bisect` si algo rompe.

Orden de los commits (de menor a mayor blast radius):

1. **docs/notes/** ← `ideas/` + `improves/`
2. **corpus/** + **tools/corpus_prep/** ← `books/` (datos vs scripts)
3. **assets/screenshots/** ← `imgs/`
4. **src/story_engine/analysis/** ← `story_analysis/` *(toca imports en src/ y scripts/)*
5. **src/.../experiments_data.py** ← `experiments/data.py` *(toca import en src/)*
6. **tools/experiments/** + **tools/cli/** ← resto de `experiments/` + `scripts/`
7. **Docs** ← actualizar `CLAUDE.md` + `docs/EXPERIMENTS.md` + `docs/EVALUATOR_DATA.md` + cierre en `docs/CARRY_OVER.md`

Los commits 1-3 son rename puro sin imports. Los commits 4-5 son los únicos que tocan código `.py` productivo. El commit 6 mueve packages pero sus imports ya fueron actualizados antes. El 7 es solo documentación.

## Archivos críticos a modificar

### Cambios de import obligatorios

| Archivo (después del mv) | Import viejo | Import nuevo |
|---|---|---|
| `src/domains/stories/services/story_disk.py:10` | `from story_analysis.feature_extraction import extract_features_for_story` | `from src.story_engine.analysis.feature_extraction import extract_features_for_story` |
| `src/domains/stories/services/story/generation_service.py:32` | `from experiments.data import get_experiments` | `from src.domains.stories.services.story.experiments_data import get_experiments` |
| `tools/cli/generate_stories.py:34` | `from story_analysis.corpus_anonymize import (...)` | `from src.story_engine.analysis.corpus_anonymize import (...)` |
| `tools/cli/extract_features.py:32` | `from story_analysis.feature_extraction import extract_features_for_story` | `from src.story_engine.analysis.feature_extraction import extract_features_for_story` |

Antes de cada commit que toque imports: `grep -rn "<import-viejo>" .` para asegurar que la tabla está completa.

### Infra a tocar

- **`.gitignore`**: `experiments/results/` → `tools/experiments/results/`.
- **`pyproject.toml`** / **`pytest.ini`** / **`mypy.ini`**: leerlos, confirmar que no listan `experiments/` o `story_analysis/` como roots de discovery; si lo hacen, actualizar.
- **`Dockerfile`**: confirmar que `COPY . /app` sigue capturando todo (sin exclusiones de carpetas que cambian de nombre).
- **`tools/__init__.py`**: crear vacío si hace falta para que `python -m tools.experiments.X` resuelva como módulo.
- **`tools/cli/__init__.py`**, **`tools/corpus_prep/__init__.py`**: crear vacíos por consistencia.

### Docs a actualizar

- **`CLAUDE.md`** sección "Estructura" — reescribir el árbol con los nombres nuevos.
- **`docs/EXPERIMENTS.md`** — si referencia `experiments/run_storygen_matrix.py`, actualizar a `tools/experiments/run_storygen_matrix.py`.
- **`docs/EVALUATOR_DATA.md`** — si referencia `experiments/data.py` o paths de scripts.
- **`docs/CARRY_OVER.md`** — agregar entrada cerrando este refactor (o tachar si ya estaba listado).
- **`README.md`** — si lista carpetas top-level, actualizar.

### Archivos a crear

- `corpus/README.md` (≤ 30 líneas): qué hay, de dónde salió cada subcarpeta, cómo lo consume `tools/corpus_prep/` y `src/story_engine/analysis/`.
- `docs/notes/README.md` (≤ 20 líneas): "brainstorming suelto, sin compromiso de roadmap; ver `docs/specs/` para features comprometidas".

## Funciones / utilidades existentes a reusar

Este refactor no agrega lógica, solo mueve. No hay funciones nuevas que diseñar.

Lo que sí se reusa:
- El patrón de **import absoluto desde `src/`** ya está establecido (ej. `from src.core.config import settings`, `from src.domains.auth.repository import ...`). Los nuevos imports de `src/story_engine/analysis/...` y `src/domains/stories/services/story/experiments_data` siguen ese mismo patrón.
- Convención de **`__init__.py` vacíos** salvo necesidad explícita (ya es la regla en `src/`).
- `git mv` para preservar history (regla ya aplicada en PRs de restructure anteriores — ver `git log --diff-filter=R`).

## Verificación end-to-end

Después del commit 6 (último que mueve código) y antes del commit 7 (docs):

```bash
# 1. Container build limpio
docker compose up --build -d

# 2. Tests unitarios 100%
docker compose exec web pytest tests/unit/ -v

# 3. mypy canarios strict
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth

# 4. ruff limpio
docker compose exec web ruff check src/ tools/

# 5. Grep guard de imports viejos (debe devolver 0)
grep -rn "from story_analysis\|from experiments\.data\|import experiments\.data" src/ tools/ tests/

# 6. Smoke bash (al menos uno por cada subfolder)
bash tools/cli/test-admin-roles/01-roles.sh
bash tools/cli/test-hardening/01-pair-type-gate.sh

# 7. Smoke manual end-to-end (UI o curl):
#    - POST /api/story (mode 4) por /requerimiento → confirmar persistencia a disco
#      (verifica story_disk.py con nuevo import)
#    - POST /api/public/pairs (preset exp_t1_01) → confirmar pair con judge_eval
#      (verifica generation_service.py con nuevo import de experiments_data)
```

Si alguno falla, **no avanzar al commit de docs** — revertir o fixear primero.

## Riesgos y mitigaciones

- **R1**: Import roto que no aparece en el plan (script bash que invoca `python -m experiments.X`, alguna config oculta).
  - **Mitigación**: antes de cada `git mv` que cambia nombre de package, `grep -rn "story_analysis\|experiments\." .` excluyendo `.git/`, `.venv/`, `__pycache__/`. Inventariar todas las referencias.

- **R2**: `tools/experiments/run_storygen_matrix.py` queda fuera de `sys.path` y falla con `ModuleNotFoundError: tools`.
  - **Mitigación**: crear `tools/__init__.py` vacío + verificar `python -m tools.experiments.run_storygen_matrix --help` antes de cerrar commit 6.

- **R3**: El `__init__.py` viejo de `experiments/` o `story_analysis/` exportaba algo que se usa desde afuera.
  - **Mitigación**: leer ambos `__init__.py` **antes** del `git mv` (commit 4 y 5) y preservar exports en el `__init__.py` nuevo.

- **R4**: Algún test e2e Playwright (`tests/e2e/`) o smoke bash hardcodea `scripts/` en un path.
  - **Mitigación**: `grep -rn "scripts/" tests/ docs/` antes del commit 6.

- **R5**: `data/` se mueve por accidente al renombrar (es runtime, no debe tocarse).
  - **Mitigación**: `data/` **no** está en el plan de mv. Cualquier comando `git mv` debe listar paths explícitos, nunca wildcards a nivel raíz.

- **R6**: El PR queda demasiado grande para review.
  - **Mitigación**: el split en 7 commits permite review commit-por-commit en GitHub; cada uno es ≤ 1 tipo de cambio.

## Salida esperada

- Branch `refactor/root-folder-cleanup` con 7 commits + commit del SDD (spec/plan/tasks).
- PR contra `main` con:
  - Title: `refactor: limpieza y reorganización de carpetas raíz del repo`
  - Body: link a `docs/specs/2026-05-17-root-folder-cleanup/`, antes/después del árbol raíz, lista de imports actualizados, comandos para verificar localmente.
- `docs/CARRY_OVER.md` con este refactor marcado cerrado.

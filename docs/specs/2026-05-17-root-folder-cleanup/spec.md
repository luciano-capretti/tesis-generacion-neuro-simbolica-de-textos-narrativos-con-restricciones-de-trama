# Spec: limpieza y reorganización de carpetas raíz del repo

## Objetivo

Reorganizar las carpetas a nivel raíz del repo `tesis/` para que el repo se entienda de un vistazo, eliminar duplicaciones de propósito, y romper el acoplamiento inverso donde `src/` importa packages que viven fuera de `src/`.

El backend (`src/`) y el frontend (`frontend/`) ya están bien organizados — esta tarea NO los toca como diseño. Lo que cambia es **dónde viven** algunas piezas que hoy están sueltas en la raíz, mezclando código de app, scripts CLI, datos de input, outputs ignorados y notas brainstorming.

Outcome esperable después del PR:
- 0 imports desde `src/` apuntando a packages fuera de `src/` (`story_analysis`, `experiments.data`).
- 1 carpeta única para "código no-app" (`tools/`) en lugar de 3 (`scripts/`, `experiments/`, `story_analysis/`, más scripts sueltos en `books/`).
- 1 carpeta única para notas brainstorming (`docs/notes/`) en lugar de 2 (`ideas/` + `improves/`).
- Datos de input (corpus de cuentos) separados del código que los procesa.
- Nombres de carpeta auto-explicativos (`assets/screenshots/` en lugar de `imgs/`, `corpus/` en lugar de `books/`).

## Supuestos

1. El proyecto sigue ejecutándose con `docker compose up --build` desde la raíz; `WORKDIR /app` ya tiene `src/` y la nueva `tools/` en `sys.path` (la primera por `PYTHONPATH`, la segunda por estar bajo `/app`).
2. Ningún PR / branch paralelo está tocando `scripts/`, `experiments/` o `story_analysis/` en este momento (la rama sale de `main` que está limpia).
3. No hay automatización externa (CI ajeno, scripts del usuario fuera del repo) que dependa de los paths `scripts/X.py` o `experiments/X.py` — se asume que todo lo que ejecuta el usuario está adentro del repo.
4. `data/`, `backups/`, `.venv/`, `__pycache__/`, `.mypy_cache/` quedan donde están y siguen gitignored (no son problema de organización, son output regenerable).
5. El refactor del frontend lo lleva el usuario por separado — esta tarea **no** modifica nada bajo `frontend/`.
6. La rama `refactor/root-folder-cleanup` se mergea entera contra `main` antes de arrancar features nuevas (en particular, antes del modo interleaving RR-pesos que el usuario tiene pensado después).

## Stack

Sin cambios de stack. Sigue siendo:
- Python 3.13 + FastAPI + SQLAlchemy + Alembic + Pydantic v2
- PostgreSQL 16
- Frontend React + Vite + TypeScript (no se toca)
- Docker Compose para dev/prod
- Pytest + mypy + ruff

## Comandos

Sin cambios respecto al estado actual:

```bash
# Build + run
docker compose up --build

# Tests unitarios
docker compose exec web pytest tests/unit/ -v

# Type check (canarios strict)
docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth

# Lint
docker compose exec web ruff check .
docker compose exec web ruff format .

# Smoke scripts después del refactor: cambia el path
bash tools/cli/test-admin-roles/01-roles.sh         # ex scripts/test-admin-roles/01-roles.sh
bash tools/cli/test-hardening/01-pair-type-gate.sh  # ex scripts/test-hardening/...

# Ejecutar scripts batch de experimentos: cambia el path
python -m tools.experiments.run_storygen_matrix     # ex python -m experiments.run_storygen_matrix
```

## Estructura del proyecto

**Antes (estado actual):**

```
tesis/
  src/             ok
  frontend/        ok
  tests/           ok
  alembic/         ok
  docs/            ok (queda igual)
  data/            gitignored, sin cambios
  backups/         gitignored, sin cambios

  books/           datos + scripts mezclados (23 MB, 1312 archivos)
  story_analysis/  package Python importado desde src/ (acoplamiento inverso)
  experiments/     package Python (data.py importado desde src/) + scripts batch
  scripts/         scripts CLI
  ideas/           3 txts de brainstorming
  improves/        1 txt de brainstorming (duplica propósito de ideas/)
  imgs/            screenshots de la app (45 MB)
```

**Después (objetivo):**

```
tesis/
  src/                              (intocado salvo absorciones puntuales)
    story_engine/
      analysis/                     ← NUEVO: ex story_analysis/
    domains/stories/services/story/
      experiments_data.py           ← NUEVO: ex experiments/data.py
  frontend/                         (intocado)
  tests/                            (intocado)
  alembic/                          (intocado)

  docs/
    papers/                         (sin cambios)
    specs/                          (sin cambios)
    notes/                          ← NUEVO: absorbe ideas/ + improves/

  corpus/                           ← NUEVO: ex books/ (solo datos)
    grimm/
    short-tales/
    titulos.txt
    README.md

  tools/                            ← NUEVO: código no-app
    cli/                            ex scripts/
    corpus_prep/                    ex books/*.py (scripts de prep del corpus)
    experiments/                    ex experiments/ (solo batch, NO data.py)

  assets/                           ← NUEVO: ex imgs/
    screenshots/
      book/
      spread/
      preview/

  data/                             (gitignored — sin cambios)
  backups/                          (gitignored — sin cambios)
```

## Estilo de código

Sin cambios respecto al estado actual (rige `pyproject.toml` + `mypy.ini`).

Convenciones específicas que aplican a este refactor:
- Los `__init__.py` nuevos quedan vacíos (no exportan nada) salvo que el módulo viejo ya tuviera exports — en cuyo caso se preservan idénticos para no romper imports.
- Los `README.md` nuevos (`corpus/`, `docs/notes/`) son breves (≤ 30 líneas) y explican: qué hay acá, de dónde salió, cómo se usa, qué NO va acá.
- `git mv` siempre que se pueda — preservar history.

## Estrategia de testing

El refactor NO agrega tests nuevos. La verificación se hace re-corriendo lo que ya existe:

- **Tests unitarios**: `pytest tests/unit/ -v` debe pasar 100% con la nueva estructura (mismos tests, imports actualizados en los archivos productivos que los tests cubren).
- **Type check**: `mypy --config-file mypy.ini src/core src/domains/auth` debe seguir verde.
- **Ruff**: `ruff check src/ tools/` debe seguir limpio.
- **Smoke manual end-to-end**:
  - Generar 1 cuento por `/requerimiento` (verifica que `story_disk.py` con el nuevo import de `src.story_engine.analysis.feature_extraction` funciona).
  - Generar 1 par por `/api/public/pairs` (verifica que `generation_service.py` con el nuevo import de `experiments_data` carga los presets).
- **Smoke bash**: correr al menos un script de `tools/cli/test-admin-roles/` y uno de `tools/cli/test-hardening/` para confirmar que los paths internos siguen resolviendo.
- **Grep guard**: `grep -rn "from story_analysis\|from experiments\.data" src/ tools/ tests/` debe devolver 0 matches.

## Límites

- **Siempre:**
  - Usar `git mv` para preservar history.
  - Cada commit deja la build verde (tests + mypy + ruff).
  - Actualizar imports en el **mismo commit** que mueve el archivo (no dejar imports rotos entre commits).
  - Pedir OK al usuario al cerrar cada fase SDD (SPECIFY → PLAN → TASKS → IMPLEMENT).

- **Preguntar primero:**
  - Si aparece un import que no se anticipó en el plan (ej. algún script bash hardcodea `experiments/data.py`).
  - Si algún `__init__.py` que se planeó "vacío" tiene exports usados desde fuera.
  - Si se descubre que `data/` o `backups/` tienen estructura interna que vale la pena reordenar (default: NO se tocan).
  - Si se quiere renombrar algo del frontend (la respuesta esperada es NO).

- **Nunca:**
  - Tocar `src/api/`, `src/core/`, `src/domains/auth/`, `src/domains/admin/`, `src/domains/evaluation/`, `src/llm/`, `src/story_engine/aois/`, `src/story_engine/modes/`, `alembic/`, `tests/`, `frontend/`.
  - Borrar archivos del corpus (`books/short-tales/*.txt`, `books/grimm/*.txt`) — son inputs históricos.
  - Borrar imágenes de `imgs/` — son referencia visual.
  - Borrar `data/`, `backups/`, `.venv/`.
  - Cambiar `WORKDIR`, `EXPOSE`, env vars, `requirements.txt`, `pyproject.toml` salvo lo estrictamente necesario para mantener el discovery.
  - Mergear sin OK explícito del usuario.
  - Agregar trailer `Co-Authored-By` en los commits.

## Criterios de éxito

1. `tree -L 1 .` muestra solo: `src/`, `frontend/`, `tests/`, `alembic/`, `docs/`, `corpus/`, `tools/`, `assets/`, `data/`, `backups/`, archivos top-level (`README.md`, `CLAUDE.md`, `Dockerfile`, `docker-compose.yml`, etc.). Sin `books/`, `story_analysis/`, `experiments/`, `scripts/`, `ideas/`, `improves/`, `imgs/`.
2. `grep -rn "from story_analysis\|from experiments\.data\|import experiments\.data" src/ tools/ tests/` devuelve 0 matches.
3. `pytest tests/unit/ -v` pasa 100%.
4. `mypy --config-file mypy.ini src/core src/domains/auth` pasa con 0 errors.
5. `ruff check src/ tools/` pasa limpio.
6. `docker compose up --build` levanta sin errores y los smokes manuales (1 cuento por requerimiento, 1 par por evaluator-public) andan.
7. Al menos 1 script de `tools/cli/test-admin-roles/` y 1 de `tools/cli/test-hardening/` pasa.
8. `CLAUDE.md` sección "Estructura" refleja el árbol nuevo.
9. PR contra `main` con link al spec/plan/tasks de esta carpeta.

## Preguntas abiertas

Ninguna pendiente. Las dos decisiones que estaban abiertas se cerraron antes del SPECIFY:
- `story_analysis/` y `experiments/data.py` → adentro de `src/` (camino limpio).
- 1 sola rama (no se mezcla con el modo RR-pesos, que se hace después).

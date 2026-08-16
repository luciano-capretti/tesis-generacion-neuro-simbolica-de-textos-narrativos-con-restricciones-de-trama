# Tasks: reestructuración completa del backend

Lista accionable derivada de [`./plan.md`](./plan.md). Cada task es un commit focalizado (≤ 5 archivos tocados, completable en una sesión). Ordenadas por dependencia.

**Convenciones**:

- Tasks numeradas `R<PR>.<task>` (R = refactor). Ej: `R1.3` = PR 1, task 3.
- **Acceptance**: condición observable que debe ser verdadera al cerrar la task.
- **Verify**: comando o procedimiento concreto para confirmar.
- **Files**: archivos esperados a tocar. Si la realidad excede esa lista, evaluar si se está mezclando scope.
- **Skills**: skills aplicables a esta task (subset de las 5 obligatorias).

**Antes de cada commit**: `ruff check <archivos>` + `ruff format <archivos>` limpio (a partir de R1.1).

---

## PR 1 — Foundation: tooling + settings + errors

Rama: `refactor/backend-restructure` (ya creada).

### R1.1 — Configurar `ruff` y formatear baseline

- [ ] **Task**: agregar `ruff>=0.4` a `requirements.txt`, crear `pyproject.toml` con config de ruff alineada a `python-code-style`, correr `ruff format .` y `ruff check --fix .` sobre el repo entero. Arreglar manualmente lo que no auto-arregle.
  - **Acceptance**:
    - `pyproject.toml` existe en la raíz con secciones `[tool.ruff]` + `[tool.ruff.lint]` + `[tool.ruff.format]`.
    - `ruff check .` devuelve 0 errores.
    - `ruff format --check .` no muestra diffs pendientes.
    - `docker compose up --build` sigue levantando.
  - **Verify**:
    ```bash
    docker compose exec web ruff check .
    docker compose exec web ruff format --check .
    docker compose up --build
    ```
  - **Files**: `requirements.txt`, `pyproject.toml` (nuevo), + cualquier archivo reformateado (esperado: ~todos los .py del backend, pero el contenido lógico no cambia).
  - **Skills**: `python-code-style`.

### R1.2 — Documentar comandos de ruff en `CLAUDE.md`

- [ ] **Task**: agregar a `CLAUDE.md` la sección de comandos para `ruff check` y `ruff format`, y la regla de "antes de cada commit, ruff limpio sobre los archivos tocados".
  - **Acceptance**: `CLAUDE.md` tiene comandos copy-pasteables y una línea explicando la regla.
  - **Verify**: lectura visual + `grep "ruff" CLAUDE.md`.
  - **Files**: `CLAUDE.md`.
  - **Skills**: `python-code-style`.

### R1.3 — Crear `src/core/config.py` con `Settings(BaseSettings)`

- [ ] **Task**: crear el árbol `src/core/__init__.py` y `src/core/config.py` con `Settings` consolidando todas las env vars del backend (lista en plan.md sección PR 1). Exportar un singleton `settings` importable.
  - **Acceptance**:
    - `from src.core.config import settings` funciona.
    - Todas las env vars actuales están representadas como campos tipados.
    - `settings.super_admins` devuelve `frozenset[str]` con emails normalizados.
    - `pydantic-settings` ya en requirements (verificado).
  - **Verify**:
    ```bash
    docker compose exec web python -c "from src.core.config import settings; print(settings.model_dump())"
    ```
  - **Files**: `src/core/__init__.py`, `src/core/config.py`.
  - **Skills**: `pydantic`, `python-type-safety`.

### R1.4 — Crear `src/core/errors.py` con jerarquía `DomainError`

- [ ] **Task**: definir `DomainError` y subclases (`NotFoundError`, `ConflictError`, `LastAdminError`, `SuperAdminProtectedError`, `LLMQuotaExceededError`, `LLMAuthError`).
  - **Acceptance**: cada clase tiene docstring corto en español. `DomainError` es la base; las demás heredan directamente de ella (sin sub-jerarquías hasta que aparezca un caso).
  - **Verify**:
    ```bash
    docker compose exec web python -c "from src.core.errors import DomainError, NotFoundError, LastAdminError; assert issubclass(LastAdminError, DomainError)"
    ```
  - **Files**: `src/core/errors.py`.
  - **Skills**: `python-design-patterns`, `python-type-safety`.

### R1.5 — Crear `src/core/logging.py` con setup mínimo

- [ ] **Task**: extraer la config actual del logger (la que está hoy implícita en `app_factory` o donde aparezca) a `src/core/logging.py`. Sin cambiar formato ni nivel.
  - **Acceptance**: el logger sigue funcionando idéntico; ningún log nuevo o perdido.
  - **Verify**: levantar la app y verificar que los logs salen con el mismo formato (comparar manualmente contra HEAD anterior).
  - **Files**: `src/core/logging.py`, posiblemente `infrastructure/api/app_factory.py` (call site).
  - **Skills**: `python-code-style`.

### R1.6 — Migrar `infrastructure/llm_client/` a `settings`

- [ ] **Task**: reemplazar todos los `os.getenv(...)` en `infrastructure/llm_client/{client,factory,models}.py` por accesos a `settings.X`.
  - **Acceptance**: `grep -rn "os.getenv" infrastructure/llm_client/` devuelve 0. Generación de cuento con OpenAI y con Gemini sigue funcionando.
  - **Verify**:
    ```bash
    grep -rn "os.getenv" infrastructure/llm_client/
    bash scripts/test-admin-roles/01-roles.sh
    # + smoke manual: POST /api/story con modo 0
    ```
  - **Files**: `infrastructure/llm_client/client.py`, `factory.py`, `models.py`.
  - **Skills**: `pydantic`, `python-code-style`.

### R1.7 — Migrar `admin_repository.py` y `admin_bootstrap.py` a `settings`

- [ ] **Task**: reemplazar `os.getenv("SUPER_ADMIN_EMAILS")` y `os.getenv("BOOTSTRAP_ADMIN_EMAILS")` por `settings.super_admins` / `settings.bootstrap_admins`. Eliminar la función local `_super_admin_emails()` si quedaba.
  - **Acceptance**: smoke `test-admin-roles` pasa 5/5; bootstrap al startup sigue funcionando (verificar logs).
  - **Verify**:
    ```bash
    docker compose down web && docker compose up -d web
    docker compose logs web | grep "admin_bootstrap"
    bash scripts/test-admin-roles/01-roles.sh
    ```
  - **Files**: `infrastructure/repositories/admin_repository.py`, `infrastructure/services/admin_bootstrap.py`.
  - **Skills**: `pydantic`.

### R1.8 — Migrar `story_generation_service.py` a `settings`

- [ ] **Task**: reemplazar los `os.getenv(...)` que queden en `story_generation_service.py` por `settings.X`. **Solo los call sites de env**, no se toca la lógica del service.
  - **Acceptance**: `grep -rn "os.getenv" infrastructure/services/` devuelve 0. Generación manual end-to-end OK.
  - **Verify**: generación de un cuento modo 0 vía `POST /api/story` manual.
  - **Files**: `infrastructure/services/story_generation_service.py`.
  - **Skills**: `pydantic`.

### R1.9 — Eliminar `config.py` raíz

- [ ] **Task**: borrar `/config.py` (duplicado). Actualizar `axis_of_interest/utils.py` (que lo importaba) para usar `settings` o pasarlo como parámetro.
  - **Acceptance**: `ls config.py` → no existe. `grep -rn "from config import\|import config\b" .` devuelve 0 (modulo `src/core/config.py`).
  - **Verify**:
    ```bash
    test ! -f config.py
    grep -rEn "^(from config |import config)" --include="*.py" .
    docker compose up --build
    ```
  - **Files**: `config.py` (borrar), `axis_of_interest/utils.py`.
  - **Skills**: `python-code-style`.

### R1.10 — Reemplazar `except Exception:` bare en hot paths

- [ ] **Task**: en `story_generation_service.py` (líneas ~533-566), `admin.py` router y `middleware/audit.py`, reemplazar `except Exception:` por excepciones tipadas + logging.
  - **Acceptance**: 0 `except Exception:` sin nombre en los 3 archivos. Las excepciones específicas se mapean a `DomainError` cuando aplica.
  - **Verify**:
    ```bash
    grep -nE "except Exception( |$|:)" infrastructure/services/story_generation_service.py infrastructure/api/routers/admin.py infrastructure/api/middleware/audit.py
    bash scripts/test-admin-roles/01-roles.sh
    ```
  - **Files**: los 3 archivos mencionados.
  - **Skills**: `python-design-patterns`, `python-type-safety`.

### R1.11 — Cerrar PR 1

- [ ] **Task**: correr la planilla completa de checkpoint (ver plan.md), pushear, abrir PR contra `feature/no-task/evaluator-public`.
  - **Acceptance**: PR abierto con descripción que liste R1.1–R1.10 y resultados de checkpoint.
  - **Verify**: PR URL en GitHub.
  - **Files**: (descripción del PR).

---

## PR 2 — Split god modules

Rama: sale de `refactor/backend-restructure` (HEAD de PR 1).

### R2.1 — Split A: `story_generation_service.py` → 4 archivos

- [ ] **Task**: partir el service de 1735 líneas en `infrastructure/services/story/{generation_service.py, interleaving.py, ranking.py, normalization.py}` + `__init__.py` que re-exporta `StoryGenerationService`. **Sin tocar lógica** — solo mover bloques de código a archivos cohesivos por responsabilidad.
  - **Acceptance**: `generation_service.py` < 400 líneas. Cada uno de los 4 archivos tiene una responsabilidad clara (validable con su docstring). Imports externos (`from infrastructure.services.story_generation_service import StoryGenerationService`) siguen funcionando vía `__init__.py`.
  - **Verify**:
    ```bash
    wc -l infrastructure/services/story/*.py
    docker compose exec web python -c "from infrastructure.services.story_generation_service import StoryGenerationService"
    # smoke: POST /api/story modo 0 + modo 3 (interleaving)
    ```
  - **Files**: 4 nuevos en `infrastructure/services/story/` + `infrastructure/services/story/__init__.py` + shim `infrastructure/services/story_generation_service.py` (re-export para compat).
  - **Skills**: `python-design-patterns` (SRP), `python-code-style`.

### R2.2 — Split B: `admin_repository.py` → 3 archivos

- [ ] **Task**: partir el repo de 1040 líneas en `infrastructure/repositories/admin/{metrics_repository.py, users_repository.py, audit_query_repository.py}` + `__init__.py` con re-export. **Sin tocar lógica.**
  - **Acceptance**: imports externos siguen funcionando. Cada uno de los 3 archivos < 500 líneas.
  - **Verify**:
    ```bash
    wc -l infrastructure/repositories/admin/*.py
    bash scripts/test-admin-roles/01-roles.sh
    # smoke: GET /api/admin/overview + /api/admin/users desde el frontend
    ```
  - **Files**: 3 nuevos en `infrastructure/repositories/admin/` + `__init__.py` + shim `infrastructure/repositories/admin_repository.py`.
  - **Skills**: `python-design-patterns`, `python-code-style`.

### R2.3 — Split C: `db/models.py` → package por dominio

- [ ] **Task**: convertir `infrastructure/db/models.py` en package `infrastructure/db/models/` con `auth.py`, `stories.py`, `evaluation.py`, `pairing.py`, `admin.py`, `features.py`. `__init__.py` re-exporta **todos** los modelos para que `from infrastructure.db.models import User` siga funcionando.
  - **Acceptance**: cada archivo agrupa modelos por dominio claro. `from infrastructure.db.models import <CualquierModelo>` funciona para los 16 modelos. Alembic upgrade/downgrade no se rompe.
  - **Verify**:
    ```bash
    docker compose exec web python -c "from infrastructure.db.models import User, StoryGeneration, JudgeEvaluation, StoryPair, ApiRequestAudit, StoryFeatures, SessionToken"
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    ```
  - **Files**: 6 archivos nuevos en `infrastructure/db/models/` + `__init__.py`. Borrar el viejo `models.py` (o convertirlo a shim).
  - **Skills**: `python-design-patterns`, `python-code-style`.

### R2.4 — Smoke completo PR 2

- [ ] **Task**: correr planilla de checkpoint del PR (todos los scripts + generación + evaluator-public manual + Alembic ciclo).
  - **Acceptance**: 100% de la planilla verde.
  - **Verify**: ver checklist en plan.md sección "Checkpoints de verificación".
  - **Files**: ninguno (verificación).

### R2.5 — Cerrar PR 2

- [ ] **Task**: pushear y abrir PR contra la rama de PR 1.
  - **Acceptance**: PR abierto.
  - **Files**: (descripción del PR).

---

## PR 3 — Domain renaming + romper acoplamiento inverso

Rama: sale de PR 2. **Primer PR que toca FE.**

### R3.1 — Auditar impacto en FE

- [ ] **Task**: correr `grep -rEn "\btrama\b|\bgenero\b|\barco\b|\bpersonajes\b|\bcuento_titulo\b" frontend/src --include="*.ts" --include="*.tsx"` y armar el inventario de archivos de FE a tocar.
  - **Acceptance**: inventario escrito en `notas.md` con la lista exacta de archivos del FE a renombrar.
  - **Verify**: lectura del inventario.
  - **Files**: `docs/specs/2026-05-16-backend-restructure/notas.md` (nueva).
  - **Skills**: (ninguna; investigación).

### R3.2 — Rename de identificadores en `axis_of_interest/`

- [ ] **Task**: renombrar identificadores Python (`trama→plot`, `genero→genre`, `arco→arc`, `personajes→characters`, `cuento_titulo→story_title`) en `axis_of_interest/`. Renombrar archivos `gramatica_aoi.py→grammar.py`, `text_gen.py→text_generator.py`. **Strings de prompts LLM no se tocan.**
  - **Acceptance**: `grep -rEn "\btrama\b|\bgenero\b|\barco\b|\bpersonajes\b" axis_of_interest/ --include="*.py"` devuelve 0 fuera de string literals.
  - **Verify**:
    ```bash
    grep -rEn "\btrama\b|\bgenero\b|\barco\b|\bpersonajes\b" axis_of_interest/ --include="*.py"
    docker compose exec web python -c "from axis_of_interest.registry import list_of_aoi; print(len(list_of_aoi))"
    ```
  - **Files**: ~10 archivos en `axis_of_interest/` (renames + edits).
  - **Skills**: `python-code-style`.

### R3.3 — Rename de identificadores en `story_creator/`

- [ ] **Task**: igual que R3.2 pero en `story_creator/`. Incluye renombrar variables en los 5 modos.
  - **Acceptance**: mismo grep devuelve 0 en `story_creator/`.
  - **Verify**: smoke generación modos 0, 1, 2, 3, 4.
  - **Files**: ~6 archivos en `story_creator/`.
  - **Skills**: `python-code-style`.

### R3.4 — Romper imports `infrastructure → story_creator/axis_of_interest`

- [ ] **Task**: `story_creator/modes.py` y `axis_of_interest/utils.py` ya no importan `StoryRequest` ni `get_client` de `infrastructure/`. Refactorear las funciones para que reciban primitives o un `LLMClient` por parámetro (DI desde el caller en `story_generation_service`).
  - **Acceptance**: `grep -rEn "^from infrastructure|^import infrastructure" story_creator/ axis_of_interest/` devuelve 0.
  - **Verify**:
    ```bash
    grep -rEn "^from infrastructure|^import infrastructure" story_creator/ axis_of_interest/
    # smoke: generación modos 0..4 + AOI listing
    ```
  - **Files**: `story_creator/modes.py`, `axis_of_interest/utils.py`, `infrastructure/services/story/generation_service.py` (call site que pasa el client).
  - **Skills**: `python-design-patterns` (DI, dependency inversion), `python-type-safety`.

### R3.5 — Crear protocolo `Mode`

- [ ] **Task**: crear `story_creator/base.py` con `class Mode(Protocol)` definiendo el contrato común. Los 5 modos lo implementan (sin herencia explícita — Protocol es structural).
  - **Acceptance**: `Mode` definido como `Protocol`. Los 5 modos siguen funcionando sin cambios en signature pública.
  - **Verify**: `docker compose exec web python -c "from story_creator.modes import generate_story_0; print(generate_story_0.__doc__)"` (o smoke modo 0).
  - **Files**: `story_creator/base.py` (nuevo).
  - **Skills**: `python-design-patterns` (composition over inheritance), `python-type-safety` (Protocol).

### R3.6 — Borrar dead code

- [ ] **Task**: borrar `axis_of_interest/examples_*.py`, `axis_of_interest/demo_simple.py`, `axis_of_interest/test_gramatica.py`. Verificar antes con `grep` que nadie los importa.
  - **Acceptance**: archivos borrados. `grep -rEn "examples_|demo_simple|test_gramatica" .` devuelve 0 fuera de docs/historia.
  - **Verify**: levantar la app, correr smoke completo.
  - **Files**: 4-5 archivos borrados.
  - **Skills**: `python-design-patterns`.

### R3.7 — Adaptar FE: capa de contrato

- [ ] **Task**: ajustar `frontend/src/lib/api.ts` y los componentes del inventario (R3.1) para usar los nombres nuevos (`plot`, `genre`, `arc`, `characters`). Tipos TypeScript actualizados.
  - **Acceptance**: `cd frontend && npx tsc --noEmit` limpio.
  - **Verify**:
    ```bash
    cd frontend && npx tsc --noEmit
    # smoke manual del FE: completar onboarding + generar cuento
    ```
  - **Files**: `frontend/src/lib/api.ts` + 2-4 componentes según inventario.
  - **Skills**: (FE; las skills Python no aplican).

### R3.8 — Playwright e2e

- [ ] **Task**: correr Playwright e2e (al menos los specs de generación + onboarding). Si rompen por nombres, ajustar selectores.
  - **Acceptance**: e2e verde.
  - **Verify**: `cd frontend && npx playwright test`.
  - **Files**: posibles ajustes en `tests/e2e/*.spec.ts`.

### R3.9 — Cerrar PR 3

- [ ] **Task**: pushear y abrir PR.
  - **Acceptance**: PR abierto.

---

## PR 4 — Mover a `src/` con domain layout

Rama: sale de PR 3.

### R4.1 — Decidir Q1 + Q2 del spec

- [ ] **Task**: confirmar con el usuario las decisiones: `src/main.py` (Q1) y `PYTHONPATH=/app` + imports `from src.X` (Q2). Documentar en `notas.md`.
  - **Acceptance**: decisiones escritas, sin ambigüedad.
  - **Verify**: lectura.
  - **Files**: `notas.md`.

### R4.2 — `git mv` masivo: `infrastructure/` → `src/`

- [ ] **Task**: mover el contenido de `infrastructure/` a `src/` siguiendo la estructura objetivo:
  - `infrastructure/api/` → `src/api/`
  - `infrastructure/services/story/` → `src/domains/stories/generation/`
  - `infrastructure/repositories/story_*` → `src/domains/stories/`
  - `infrastructure/repositories/admin/` → `src/domains/admin/repositories/`
  - `infrastructure/repositories/judge_evaluations*` + `human_evaluation*` → `src/domains/evaluation/`
  - `infrastructure/services/auth_service.py` → `src/domains/auth/service.py`
  - etc. (mapeo completo en plan.md sección "Estructura del proyecto").
  - **Acceptance**: `ls infrastructure/` falla. Estructura `src/` coincide con plan.md.
  - **Verify**: `tree src/ -L 3` matchea la estructura objetivo.
  - **Files**: `git mv` masivo.
  - **Skills**: `python-design-patterns` (domain layout), `fastapi-templates`.

### R4.3 — Mover `evaluation/` raíz → `src/domains/evaluation/`

- [ ] **Task**: mover `evaluation/judge_dimensions.py`, `selection_policies.py`, `__init__.py` a `src/domains/evaluation/judge/`. Mover constantes `SCORE_MIN/MAX` a `src/domains/evaluation/constants.py`.
  - **Acceptance**: `ls evaluation/` falla.
  - **Verify**: smoke evaluator-public + LaaJ manual.
  - **Files**: `git mv` de 3 archivos + nuevo `constants.py`.

### R4.4 — Mover `story_creator/` + `axis_of_interest/` → `src/story_engine/`

- [ ] **Task**: `story_creator/` → `src/story_engine/modes/`; `axis_of_interest/` → `src/story_engine/aois/`. **Excepción**: `axis_of_interest/schema_generator.py` NO va a `aois/`; va a `src/domains/stories/generation/schema_generator.py` (heredado de PR 3 R3.4 parcial — el archivo orquesta LLM, no es dominio puro). Eso cierra el último import inverso de `axis_of_interest/ → infrastructure/`.
  - **Acceptance**: las dos carpetas viejas borradas. Sin imports rotos. `grep -rEn "^from infrastructure|^import infrastructure" src/story_engine/` devuelve 0.
  - **Verify**: smoke modos 0..4 + AOI listing.
  - **Files**: `git mv` masivo + ubicación dirigida de `schema_generator.py`.

### R4.5 — Mover `llm_client/` → `src/llm/` + sub-carpeta `providers/`

- [ ] **Task**: `infrastructure/llm_client/client.py` (split por provider) → `src/llm/providers/{openai_provider,gemini_provider,local_provider}.py`. `factory.py`, `models.py`, `base.py`, `exceptions.py`, `utils.py` → `src/llm/`.
  - **Acceptance**: estructura coincide con plan.md.
  - **Verify**: generación con OpenAI y con Gemini sigue funcionando.
  - **Files**: 5-8 archivos movidos/divididos.
  - **Skills**: `python-design-patterns`, `python-code-style`.

### R4.6 — Actualizar imports en todo el repo

- [ ] **Task**: barrido global de imports: `from infrastructure.X` → `from src.domains.Y.X` (o `src.api.X` / `src.llm.X` / `src.story_engine.X`). Idem para `evaluation.X`, `story_creator.X`, `axis_of_interest.X`.
  - **Acceptance**: `grep -rEn "^from (infrastructure|evaluation|story_creator|axis_of_interest)\." --include="*.py" .` devuelve 0 (modulo `experiments/` que se ajusta en R4.10).
  - **Verify**: `docker compose exec web python -c "import src.api.app_factory"` no falla.
  - **Files**: todos los `.py` con imports viejos (puede ser sed asistido).

### R4.7 — Actualizar `main.py` / entrypoint

- [ ] **Task**: crear/mover `src/main.py` con `from src.api.app_factory import create_app`. Borrar el `main.py` raíz si quedaba.
  - **Acceptance**: `uvicorn src.api.app_factory:create_app --factory` levanta.
  - **Verify**: `docker compose up`.
  - **Files**: `src/main.py`, posiblemente `main.py` raíz (borrar).
  - **Skills**: `fastapi-templates`.

### R4.8 — Actualizar `Dockerfile` + `docker-compose.yml`

- [ ] **Task**: ajustar `WORKDIR`, `COPY`, `CMD` y `PYTHONPATH=/app` para que los imports `from src.X` funcionen. Bind mount actualizado en `docker-compose.dev.yml` si aplica.
  - **Acceptance**: `docker compose up --build` levanta.
  - **Verify**: navegar a `http://localhost:8000/api/health` → 200.
  - **Files**: `Dockerfile`, `docker-compose.yml`, `docker-compose.dev.yml` (si existe).

### R4.9 — Actualizar `alembic.ini` + `migrations/env.py`

- [ ] **Task**: ajustar `migrations/env.py` para importar `Base` desde `src.core.db.base`. `target_metadata = Base.metadata`.
  - **Acceptance**: `alembic upgrade head` + `downgrade -1` + `upgrade head` cíclico OK.
  - **Verify**:
    ```bash
    docker compose exec web alembic upgrade head
    docker compose exec web alembic downgrade -1
    docker compose exec web alembic upgrade head
    ```
  - **Files**: `migrations/env.py`, posiblemente `alembic.ini`.

### R4.10 — Arreglar imports de `experiments/` (mínimo)

- [ ] **Task**: actualizar los imports rotos en `experiments/` que ahora apuntan a paths nuevos. **No refactorear `experiments/`**, solo arreglar imports.
  - **Acceptance**: `experiments/run_storygen_matrix.py` corre (al menos hasta la primera llamada al LLM real).
  - **Verify**: `docker compose exec web python -m experiments.run_storygen_matrix --dry-run` (si soporta) o sintaxis OK con `py_compile`.
  - **Files**: 2-3 archivos en `experiments/`.

### R4.11 — Borrar shims y re-exports de PR 2

- [ ] **Task**: una vez confirmado que todos los imports apuntan a `src.*`, borrar los shims compat creados en PR 2 (`infrastructure/services/story_generation_service.py`, `infrastructure/repositories/admin_repository.py`, etc.).
  - **Acceptance**: shims borrados. `grep -rEn "^from infrastructure" --include="*.py" .` sigue devolviendo 0.
  - **Verify**: smoke completo.
  - **Files**: 3-4 shims a borrar.

### R4.12 — Actualizar `CLAUDE.md` con nueva estructura

- [ ] **Task**: reescribir la sección "Estructura" de `CLAUDE.md` reflejando el `src/` final. Actualizar los paths de "Decisiones de diseño vivas" si cambiaron.
  - **Acceptance**: `CLAUDE.md` matchea el árbol real.
  - **Verify**: `tree src/ -L 2` ↔ `CLAUDE.md`.
  - **Files**: `CLAUDE.md`.

### R4.13 — Verificar scripts bash de smoke

- [ ] **Task**: `grep -rEn "infrastructure\.|story_creator\.|axis_of_interest\." scripts/` y actualizar invocaciones de Python si hay.
  - **Acceptance**: los 3 smoke scripts pasan.
  - **Verify**: corre los 3.
  - **Files**: scripts afectados (si hay).

### R4.13.b — Protocol `Mode` + DI LLM client (heredado de R3.4 full + R3.5)

- [ ] **Task**: ahora que `src/story_engine/modes/` existe como package autónomo, terminar el acoplamiento inverso que quedó parcial en PR 3:
  1. Crear `src/story_engine/modes/base.py` con `class Mode(Protocol)` definiendo el contrato común de los 5 modos (signature de `generate_story(...)`).
  2. Cada `mode_N.py` implementa el Protocol estructuralmente (sin herencia explícita; Protocol es duck-typing tipado).
  3. Eliminar los imports `from infrastructure.api.global_schemas import StoryRequest` en `mode0/1/2.py` y `modes.py`. En su lugar las funciones aceptan los primitivos (`plot`, `genre`, `arc`, `characters`, `character_attributes`, etc.) como parámetros típados, o un dataclass/Protocol local en `src/story_engine/modes/types.py`. El caller (`src/domains/stories/generation/service.py`) traduce de `StoryRequest` (HTTP) a los primitivos.
  4. Eliminar los imports `from infrastructure.llm_client import get_client` en `modes.py` y `mode1.py`. En su lugar la función recibe un `LLMClient` por parámetro (DI desde `generation_service`).
  - **Acceptance**: `grep -rEn "^from (infrastructure|src\.api|src\.llm)" src/story_engine/` devuelve 0. Los 5 modos pasan smoke individualmente.
  - **Verify**: smoke generación modos 0/1/2/3/4 + e2e de evaluator-public (que ejercita pairs cross-modo).
  - **Files**: `src/story_engine/modes/base.py` (nuevo), `mode0.py`, `mode1.py`, `mode2.py`, `modes.py`, `src/domains/stories/generation/service.py` (call sites del DI).
  - **Skills**: `python-design-patterns` (Protocol, DI, dependency inversion), `python-type-safety`.

### R4.13.c — Verificar acoplamiento inverso completamente roto

- [ ] **Task**: barrido final. La capa de dominio (`src/story_engine/` + `src/domains/`) no debe depender de `src/api/` ni de `src/llm/` directamente (sólo via parámetros tipados / Protocols).
  - **Acceptance**:
    ```bash
    grep -rEn "^from src\.api|^from src\.llm\b" src/story_engine/ src/domains/
    # devuelve 0
    ```
  - **Verify**: comando de arriba + smoke completo.
  - **Files**: posibles cleanups menores si quedó algún import suelto.
  - **Skills**: `python-design-patterns`.

### R4.14 — Playwright e2e completo + Smoke completo PR 4

- [ ] **Task**: planilla de checkpoint full + Playwright e2e completo.
  - **Acceptance**: todo verde.
  - **Verify**: ver checklist en plan.md.
  - **Files**: ninguno.

### R4.15 — Cerrar PR 4

- [ ] **Task**: pushear, abrir PR. **Este es el PR más grande**; descripción debe enumerar los renames principales.
  - **Acceptance**: PR abierto.

---

## PR 5 — Tests unitarios + schemas + mypy canarios

Rama: sale de PR 4.

### R5.1 — Agregar deps de test

- [ ] **Task**: agregar `pytest>=8.0`, `pytest-asyncio>=0.23`, `pytest-cov>=4.0` a `requirements.txt`. Extender `pyproject.toml` con `[tool.pytest.ini_options]` y `[tool.mypy]` (strict en `src/core` + `src/domains/auth`).
  - **Acceptance**: `pytest --version` y `mypy --version` funcionan en el container.
  - **Verify**:
    ```bash
    docker compose up --build
    docker compose exec web pytest --version
    docker compose exec web mypy --version
    ```
  - **Files**: `requirements.txt`, `pyproject.toml`.

### R5.2 — Crear estructura `tests/unit/` + `conftest.py` raíz

- [ ] **Task**: crear `tests/unit/__init__.py`, `tests/unit/conftest.py` con fixtures comunes (db in-memory si aplica, mock de LLM client).
  - **Acceptance**: `pytest tests/unit/ --collect-only` no falla.
  - **Verify**: `docker compose exec web pytest tests/unit/ --collect-only`.
  - **Files**: 2 archivos nuevos.
  - **Skills**: `python-type-safety` (fixtures tipadas).

### R5.3 — Tests unitarios para `auth/service`

- [ ] **Task**: `tests/unit/auth/test_service.py` cubriendo register, login, role transitions (promote, revoke, last-admin invariant, super-admin protection).
  - **Acceptance**: ≥ 5 casos de test, cobertura > 70% en `src/domains/auth/service.py`.
  - **Verify**: `pytest tests/unit/auth/ --cov=src/domains/auth/service -v`.
  - **Files**: 1-2 archivos en `tests/unit/auth/`.

### R5.4 — Tests unitarios para `stories/generation/ranking`

- [ ] **Task**: `tests/unit/stories/test_ranking.py` cubriendo las 5 selection policies de `rank_candidates()`. Mock de DimensionScores.
  - **Acceptance**: ≥ 5 casos. Cobertura > 70% en `ranking.py`.
  - **Verify**: `pytest tests/unit/stories/test_ranking.py -v`.
  - **Files**: 1 archivo.

### R5.5 — Tests unitarios para `stories/generation/interleaving`

- [ ] **Task**: `tests/unit/stories/test_interleaving.py` cubriendo las 5 estrategias.
  - **Acceptance**: ≥ 5 casos.
  - **Verify**: `pytest tests/unit/stories/test_interleaving.py -v`.
  - **Files**: 1 archivo.

### R5.6 — Tests unitarios para `evaluation/judge/dimensions`

- [ ] **Task**: `tests/unit/evaluation/test_judge_dimensions.py` cubriendo parseo de output del juez (JSON válido, JSON malformado, valores fuera de rango).
  - **Acceptance**: ≥ 4 casos. Cobertura > 70%.
  - **Verify**: `pytest tests/unit/evaluation/ -v`.
  - **Files**: 1 archivo.

### R5.7 — Tests unitarios para `llm/factory`

- [ ] **Task**: `tests/unit/llm/test_factory.py` cubriendo resolución de provider por modelo y error mapping (auth error, rate limit error).
  - **Acceptance**: ≥ 4 casos. Cobertura > 70%.
  - **Verify**: `pytest tests/unit/llm/ -v`.
  - **Files**: 1 archivo.

### R5.8 — Consolidar schemas Pydantic `Create/Update/Response`

- [ ] **Task**: revisar `src/domains/*/schemas.py` y desdoblar donde corresponda (ej: `UserCreate`, `UserUpdate`, `UserResponse`). Mover `StoryRequest` desde el ex `global_schemas.py` a `src/domains/stories/schemas.py`.
  - **Acceptance**: `global_schemas.py` borrado o reducido a cero. Cada schema vive en el dominio que le corresponde.
  - **Verify**: `grep -rn "from .*global_schemas import" src/` devuelve 0. App levanta.
  - **Files**: 3-5 archivos `schemas.py` en `src/domains/`.
  - **Skills**: `pydantic`.

### R5.9 — Habilitar `mypy --strict` en canarios

- [ ] **Task**: configurar `pyproject.toml` con `[[tool.mypy.overrides]]` strict para `src/core` y `src/domains/auth`. Arreglar errores hasta limpio.
  - **Acceptance**: `mypy --strict src/core src/domains/auth` → 0 errores.
  - **Verify**: comando arriba.
  - **Files**: `pyproject.toml` + posibles type hints faltantes en los 2 módulos.
  - **Skills**: `python-type-safety`.

### R5.10 — Documentar comandos de test en `CLAUDE.md`

- [ ] **Task**: agregar a `CLAUDE.md` los comandos `pytest tests/unit/`, `pytest --cov`, `mypy --strict src/core src/domains/auth`.
  - **Acceptance**: `CLAUDE.md` los lista.
  - **Verify**: `grep "pytest\|mypy" CLAUDE.md`.
  - **Files**: `CLAUDE.md`.

### R5.11 — Cerrar PR 5 + cerrar el chain

- [ ] **Task**: pushear, abrir PR. Decidir target final del chain (`evaluator-public` o `main`, ver supuesto 10 del spec). Mergear en orden.
  - **Acceptance**: PR 5 abierto. Decisión de target documentada.

---

## Resumen

| PR | Tasks | LOC estimadas | Toca FE | Riesgo |
|----|-------|---------------|---------|--------|
| 1  | R1.1 – R1.11 (11 tasks) | ~400 | No | Bajo |
| 2  | R2.1 – R2.5 (5 tasks)   | ~800 | No | Medio |
| 3  | R3.1 – R3.9 (9 tasks)   | ~400 | **Sí** | Medio |
| 4  | R4.1 – R4.15 (15 tasks) | mega-rename | No (verificar igual) | Alto |
| 5  | R5.1 – R5.11 (11 tasks) | ~600 | No | Bajo |

**Total: 51 tasks** distribuidas en 5 PRs encadenados.

Cada task completada se marca con `[x]`. Cuando una task descubre algo que cambia el plan, se actualiza `plan.md` y `notas.md` antes de continuar.

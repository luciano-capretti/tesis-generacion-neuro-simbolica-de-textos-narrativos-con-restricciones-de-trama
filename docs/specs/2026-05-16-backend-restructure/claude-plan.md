# Plan: reestructuración completa del backend

## Context

El backend creció orgánicamente y tiene varios problemas estructurales que dificultan agregar features sin tocar 5 carpetas distintas:

- **God modules**: `infrastructure/services/story_generation_service.py` (1735 líneas, 16+ responsabilidades), `infrastructure/repositories/admin_repository.py` (1040 líneas, 8 endpoints distintos), `infrastructure/db/models.py` con las 16 tablas mezcladas.
- **Violaciones de capas**: routers con queries SQL directas (`api/routers/story.py:203-283`, `admin.py`), `story_creator/` y `axis_of_interest/` importan de `infrastructure/` (acoplamiento inverso del dominio puro hacia la infra).
- **Naming inconsistente**: español/inglés mezclado en identificadores (`trama`, `genero`, `arco`, `personajes` vs `story`, `plot`, `arc`), dos `config.py` distintos (raíz vs `infrastructure/`), sufijos `_repo`/`_repository` mezclados.
- **Configuración dispersa**: `os.getenv()` directo en 9+ archivos sin Settings central pydantic-settings (`llm_client/client.py`, `factory.py`, `models.py`, `admin_repository.py`, `admin_bootstrap.py`, etc.).
- **Duplicación**: provider resolution implementado 3 veces (`story_creator/modes.py:92`, `story_generation_service.py:117`, `axis_of_interest/utils.py:124`), parsing JSON repetido, builder de prompts en 2 lugares.
- **Excepciones inconsistentes**: `except Exception:` bare en services + routers, mezcla de `openai.*`/`HTTPException`/`RuntimeError`/`ValueError` sin jerarquía clara.
- **Schemas Pydantic dispersos**: `global_schemas.py` (203 líneas) mezcla request/response/dominio, sin separación `Create`/`Update`/`Response`.
- **Sin unit tests Python** — solo smoke scripts bash + Playwright frontend.

**Outcome buscado**: backend organizado **por dominio** (cada feature autocontenida), código limpio alineado con las skills recién instaladas (`pydantic`, `fastapi-templates`, `python-design-patterns`, `python-type-safety`), comentarios y prompts en español sin cambio.

---

## Decisiones (confirmadas con el usuario)

1. **Layout**: por dominio. Cada dominio agrupa router + service + repository + models + schemas en su propia carpeta.
2. **Naming**: identificadores Python en **inglés** (`trama→plot`, `genero→genre`, `arco→arc`, `personajes→characters`). Comentarios, docstrings, prompts LLM y user-facing copy quedan en **español**.
3. **Staging**: **5 PRs** encadenados (PR N+1 sale de la rama de PR N, sin esperar merge). Target final del chain se decide al cerrar PR 5.
4. **Rama**: `refactor/backend-restructure` saliendo de `feature/no-task/evaluator-public`.
5. **Política de FE**: cuando un PR cambia el contrato de API, el **mismo PR** adapta `frontend/src/lib/api.ts` y sus consumidores directos. Refactor estructural del FE queda fuera del chain.
6. **Skills obligatorias** aplicadas en todo PR: `python-code-style`, `python-design-patterns`, `python-type-safety`, `pydantic`, `fastapi-templates`. `ruff` queda configurado en PR 1 y se exige limpio en cada PR.

---

## Estructura objetivo

```
src/
  core/                       # cross-cutting, sin lógica de dominio
    config.py                 # Settings(BaseSettings) — único, todo .env acá
    errors.py                 # DomainError + LLMQuotaExceededError + NotFound...
    logging.py                # configuración logger estructurado
    db/
      base.py                 # Base declarativa
      session.py              # SessionLocal + get_db dep
      types.py                # JSONB custom type (ex schemas/jsonb.py)

  api/
    app_factory.py            # create_app() + lifespan
    dependencies.py           # current_user, get_db, rate_limit
    middleware/
      audit.py
      trusted_host.py
      rate_limit.py
    constants.py

  domains/
    auth/
      models.py               # User, SessionToken
      schemas.py              # LoginRequest, RegisterRequest, UserMe
      repository.py
      service.py
      router.py               # /api/auth, /api/me
      events.py               # constants ADMIN_ROLE_*

    stories/
      models.py               # StoryGeneration, StoryDocument, StoryRevision,
                              # StoryAnnotation, LlmTextSuggestion, StoryJob
      schemas.py              # StoryRequest, StoryResponse, RevisionDTO
      repository.py           # split si crece (queries/, commands/)
      generation/
        service.py            # orquestación (ex story_generation_service)
        interleaving.py       # 5 estrategias de interleaving
        ranking.py            # rank_candidates + selection policies
        normalization.py      # _normalize_personajes → normalize_characters
      authoring/
        service.py            # refinements + LLM suggestions
      persistence/
        disk.py               # data/app/{run_id}.json
        pdf.py                # weasyprint export
      router.py               # /api/story, /api/my/*

    evaluation/
      models.py               # JudgeEvaluation, HumanEvaluationRecord
      schemas.py
      constants.py            # SCORE_MIN, SCORE_MAX
      judge/
        dimensions.py         # LaaJ (ex evaluation/judge_dimensions.py)
      pairing/                # evaluator-public
        models.py             # StoryPair, PairEvaluation
        service.py
        schemas.py
        router.py             # /api/public/pairs
      router.py               # /api/human-evaluation (legacy)

    admin/
      schemas.py
      repositories/           # split del god repo de 1040 líneas
        metrics.py            # overview, timeseries, breakdown
        users.py              # CRUD users + roles
        audit.py              # query api_request_audit + user_activity
      services/
        metrics_service.py
        users_service.py
      router.py               # /api/admin/*
      bootstrap.py            # bootstrap_admins_from_env (ex admin_bootstrap)

    public/
      router.py               # /modes, /aois, /presets, /health (sin auth)

  story_engine/               # lógica narrativa pura, sin FastAPI/DB
    aois/                     # ex axis_of_interest
      registry.py
      schemas.py              # AxisOfInterest, Character, CharacterAttributes
      character_assigner.py
      prompt_components.py
      prompts.py              # strings de prompts (en español)
      schema_generator.py
      text_generator.py       # ex text_gen.py
      grammar.py              # ex gramatica_aoi.py
      prompt_isolation.py
    modes/                    # ex story_creator
      base.py                 # Protocol Mode (composition over inheritance)
      mode_0.py … mode_4.py
      registry.py             # get_modes()

  llm/                        # ex infrastructure/llm_client
    base.py                   # ClientLLM ABC
    factory.py                # get_client_by_model
    registry.py               # MODELS dict + DEFAULT_* constants
    providers/
      openai_provider.py
      gemini_provider.py
      local_provider.py
    exceptions.py
    utils.py

  main.py                     # entrypoint: from src.api.app_factory import create_app

migrations/                   # Alembic intocada (paths absolutos)
experiments/                  # intocada — no se importa desde src/
tests/
  unit/                       # nuevos, por dominio
    auth/
    stories/
    evaluation/
    admin/
    llm/
  e2e/                        # Playwright actual
```

---

## Staging (5 PRs)

### PR 1 — Core foundation (~300 LOC, bajo riesgo)

**Objetivo**: settings central + jerarquía de errores + logging, sin mover archivos todavía.

- Crear `src/core/config.py` con `Settings(BaseSettings)` consolidando todos los `os.getenv()` (OPENAI_API_KEY, GEMINI_API_KEY, LMSTUDIO_*, LOCAL_LLM_*, SUPER_ADMIN_EMAILS, BOOTSTRAP_ADMIN_EMAILS, DEFAULT_PROVIDER, EVALUATOR_PUBLIC_JUDGE_MODEL, VITE_*, etc.).
- Crear `src/core/errors.py` con jerarquía: `DomainError` → `NotFoundError`, `ConflictError`, `LLMQuotaExceededError`, `LLMAuthError`, `LastAdminError`, `SuperAdminProtectedError`.
- Borrar `config.py` raíz duplicado.
- Reemplazar `os.getenv(...)` directos en `llm_client/*.py`, `admin_repository.py`, `admin_bootstrap.py`, `story_generation_service.py` por `settings.X`.
- Reemplazar `except Exception:` bare por excepciones tipadas en los hot paths (services + routers críticos).

**Verificación**: `docker compose up --build`, login flow + generación end-to-end manual, smoke `scripts/test-admin-roles/01-roles.sh`.

---

### PR 2 — Split god modules (~800 LOC mov, sin renames)

**Objetivo**: romper los 3 god modules en submódulos cohesionados, sin moverlos a la nueva estructura todavía.

- `story_generation_service.py` (1735 líneas) → 4 archivos en `infrastructure/services/story/`:
  - `generation_service.py` (orquestación principal, < 400 líneas)
  - `interleaving.py` (5 estrategias)
  - `ranking.py` (candidate selection)
  - `normalization.py` (normalize_characters)
- `admin_repository.py` (1040 líneas) → `infrastructure/repositories/admin/`:
  - `metrics_repository.py`
  - `users_repository.py`
  - `audit_repository.py` (renombrar el existente a `request_audit_repository.py` para evitar choque)
- `db/models.py` → `db/models/` package:
  - `auth_models.py`, `story_models.py`, `evaluation_models.py`, `admin_models.py`, `pairing_models.py`
  - `__init__.py` re-exporta todo para no romper imports externos en este PR.

**Verificación**: tests del admin script + run-storygen manual + smoke endpoint /api/public/pairs.

---

### PR 3 — Domain renaming + acoplamiento inverso (~400 LOC tocadas)

**Objetivo**: limpiar naming inglés en código de dominio puro + romper imports de `infrastructure/` desde `story_creator/` y `axis_of_interest/`.

- Renombrar identificadores en `story_creator/` y `axis_of_interest/`: `trama→plot`, `genero→genre`, `arco→arc`, `personajes→characters`, `cuento_titulo→story_title`, `gramatica_aoi.py→grammar.py`, `text_gen.py→text_generator.py`.
- **Prompts LLM strings se quedan en español** (son el contenido enviado al modelo).
- **Comentarios y docstrings se quedan en español**.
- Romper acoplamiento inverso: `story_creator/modes.py` y `axis_of_interest/utils.py` ya **no** importan `StoryRequest` ni `get_client` de `infrastructure/`. En su lugar reciben los args primitivos / un `LLMClient` por parámetro (dependency injection).
- Crear `story_engine/modes/base.py` con `Protocol Mode` (composition over inheritance).
- Borrar dead code identificado: `axis_of_interest/examples_*.py`, `demo_simple.py`, `test_gramatica.py` (mover a `experiments/` si vale la pena conservar).

**Verificación**: smoke generación modos 0..4 + AOI listing + experiments script.

---

### PR 4 — Mover a `src/` con domain layout (mega-rename, ~muchos `git mv`)

**Objetivo**: mover físicamente los archivos a la estructura objetivo. Es el PR más grande en cantidad de líneas pero el más mecánico.

- `git mv` masivo siguiendo el árbol objetivo arriba.
- Actualizar todos los imports (`from infrastructure.X` → `from src.domains.Y.X` o `from src.story_engine.Z.X`).
- Actualizar `main.py` (entrypoint), `Dockerfile`, `alembic.ini`, `pyproject.toml` (si existe), `pytest.ini`.
- Actualizar `requirements.txt` si hay deps no usadas detectadas en PRs anteriores.
- Actualizar `CLAUDE.md` con la nueva estructura.
- Re-revisar que `migrations/` (Alembic) sigue apuntando al `target_metadata` correcto (importar de `src.core.db.base`).

**Verificación**: full `docker compose up --build` + Playwright e2e completo + scripts smoke (`scripts/test-admin-roles/`, `scripts/test-trusted-host/`, `scripts/test-rate-limit/`).

---

### PR 5 — Unit tests + schemas centralizados (~600 LOC nuevas)

**Objetivo**: cimentar la nueva estructura con tests que la hagan refactor-resistente.

- Crear `tests/unit/<domain>/` con pytest fixtures.
- Tests prioritarios:
  - `domains/auth/`: register + login + admin role transitions (sin DB real, fixture in-memory).
  - `domains/stories/generation/`: ranking + interleaving + normalization (con LLM client mockeado).
  - `domains/evaluation/judge/`: parseo de output del juez + validación de DimensionScores.
  - `domains/admin/repositories/`: queries de metrics con seed mínimo.
  - `llm/`: provider resolution + error mapping.
- Consolidar schemas Pydantic: separar `Create`/`Update`/`Response` siguiendo el patrón de la skill `pydantic`.
- Habilitar `mypy --strict` en `src/core/` y `src/domains/auth/` (canarios para empezar la disciplina type-safe).

**Verificación**: `pytest tests/unit/ -v` con > 80% cobertura en los módulos tocados; `mypy src/core src/domains/auth`.

---

## Archivos críticos a leer antes de cada PR

- PR 1: `infrastructure/config.py`, `config.py` (raíz), `infrastructure/llm_client/{client,factory,models}.py`, `infrastructure/repositories/admin_repository.py:30-60`, `infrastructure/services/admin_bootstrap.py`.
- PR 2: `infrastructure/services/story_generation_service.py` (entero), `infrastructure/repositories/admin_repository.py`, `infrastructure/db/models.py`.
- PR 3: `story_creator/modes.py`, `axis_of_interest/utils.py:124-148`, `axis_of_interest/prompt_components.py`, `axis_of_interest/character_assigner.py`, `axis_of_interest/registry.py`.
- PR 4: `main.py` (entrypoint), `Dockerfile`, `alembic.ini`, `migrations/env.py`, `infrastructure/api/app_factory.py`.
- PR 5: outputs de PRs 1-4, plus `evaluation/judge_dimensions.py` y `infrastructure/api/global_schemas.py`.

---

## Acción inmediata (al salir de plan mode)

1. `git checkout -b refactor/backend-restructure` desde `feature/no-task/evaluator-public`.
2. `git push -u origin refactor/backend-restructure`.
3. Crear `docs/specs/2026-05-16-backend-restructure/{spec,plan,tasks}.md` siguiendo SDD (la metodología del proyecto exige spec antes de tocar código para cambios de esta magnitud).
4. Confirmar con el usuario antes de arrancar PR 1 que el spec refleja sus prioridades.

---

## Riesgos y mitigaciones

- **Riesgo**: PR 4 (mega-rename) puede colidir con cualquier trabajo paralelo. **Mitigación**: hacerlo en una ventana sin features pendientes, comunicar congelamiento de 1-2 días.
- **Riesgo**: Alembic puede romper si cambia el path de `target_metadata`. **Mitigación**: verificar `alembic upgrade head` + `alembic downgrade -1` + `alembic upgrade head` en cada PR que toque models o paths.
- **Riesgo**: tests Playwright e2e pueden ser frágiles a cambios de URL/routes. **Mitigación**: no se mueven endpoints HTTP (solo el código que los implementa), las rutas públicas quedan idénticas.
- **Riesgo**: scripts bash (`scripts/test-admin-roles/`, etc.) pueden quedar desactualizados. **Mitigación**: PR 1 incluye un smoke pass por todos los scripts existentes.

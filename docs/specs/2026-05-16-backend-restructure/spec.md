# Spec: reestructuración completa del backend

## Objetivo

Reorganizar el backend Python para hacerlo **mantenible y extensible** sin alterar comportamiento. Hoy un cambio de feature toca 5 carpetas (router + service + repo + models + schemas dispersos), hay 3 god modules (`story_generation_service.py` 1735 líneas, `admin_repository.py` 1040, `db/models.py` con 16 tablas), naming mezcla español/inglés, configuración leída con `os.getenv()` en 9+ archivos sin centralizar, y dependencias inversas del dominio puro (`story_creator/`, `axis_of_interest/`) hacia `infrastructure/`.

**Outcome esperado**:

- Cada feature vive en una sola carpeta (`src/domains/<feature>/`) con su router + service + repo + models + schemas.
- Naming uniforme: identificadores Python en **inglés**; prompts LLM, comentarios y user-facing copy en **español**.
- Configuración centralizada en `src/core/config.py` (`Settings(BaseSettings)`).
- Jerarquía de errores tipada en `src/core/errors.py`.
- God modules partidos por responsabilidad (SRP).
- Dependencia unidireccional: `domains/` → `story_engine/` / `llm/` / `core/`, nunca al revés.
- Tests unitarios mínimos por dominio (PR 5).

**Cero cambio en**: schema de DB, flujo de auth, comportamiento de generación de cuentos, comportamiento del juez LaaJ.

**Puede cambiar si hace falta**: shapes de request/response, paths internos, nombres de campos. Cuando un cambio del BE rompa el contrato con el FE, el **mismo PR ajusta el FE** (solo la capa de contrato: típicamente `frontend/src/lib/api.ts` + los componentes que llaman a las funciones afectadas). El refactor de estructura/diseño del frontend queda **fuera de este chain** — se hará en su propia branch después.

## Supuestos

Confirmados antes de avanzar:

1. **API pública puede cambiar si el refactor lo amerita** (rename de campos, regroup de responses, etc.). Cuando cambia, **el mismo PR adapta el FE** en su capa de contrato (`frontend/src/lib/api.ts` + los componentes que llaman a las funciones afectadas). Esto mantiene Playwright e2e verde en cada PR y evita acumular deuda invisible. Aún así, evitar cambios gratuitos: si un endpoint no necesita tocarse, no se toca.
2. **DB intocada**: no hay migraciones nuevas, las 16 tablas existentes quedan tal cual.
3. **Versiones**: Python 3.11, FastAPI ≥0.110, SQLAlchemy ≥2.0.25, Pydantic v2 (`pydantic-settings>=2.2.0` ya está en `requirements.txt` — no es dep nueva).
4. **Sync se queda sync**: no convertimos rutas a async como parte del refactor.
5. **`experiments/` intocada** salvo arreglos de imports tras PR 4.
6. **Alembic**: cambia el path del `target_metadata` pero apunta a la misma `Base` declarativa. Migraciones existentes no se reescriben.
7. **Idioma**: identificadores Python (clases, funciones, variables, archivos, carpetas) en inglés; comentarios, docstrings, prompts LLM y user-facing copy en español.
8. **mypy strict**: solo en módulos canario (`src/core/` y `src/domains/auth/`) en PR 5. No es objetivo de este refactor type-checkear todo el repo.
9. **No hay CI**: el repo no tiene GitHub Actions ni `pyproject.toml`/`pytest.ini`. Verificación es manual + smoke scripts bash existentes.
10. **Branching encadenado, sin esperar merges**:
    - `refactor/backend-restructure` (PR 1) sale de `feature/no-task/evaluator-public` (ya creada).
    - PR 2 sale de `refactor/backend-restructure` (la rama de PR 1, sin esperar a que se mergee).
    - PR 3 sale de la rama de PR 2. Y así sucesivamente.
    - El target final del chain queda **indefinido por ahora**: puede ser `evaluator-public` o, si `evaluator-public` ya se mergeó a `main`, directo a `main`. La decisión se toma al cerrar PR 5.
11. **No se introducen deps nuevas** salvo lo estrictamente necesario para tests (`pytest`, `pytest-asyncio`) en PR 5.
12. **Dead code**: `axis_of_interest/examples_*.py`, `demo_simple.py`, `test_gramatica.py` se borran en PR 3 (no se mueven a `experiments/`).

## Stack

- **Lenguaje**: Python 3.11
- **Framework web**: FastAPI ≥0.110
- **ORM**: SQLAlchemy ≥2.0.25 (sync)
- **DB**: PostgreSQL 16 (via `psycopg[binary]>=3.1.18`)
- **Migraciones**: Alembic ≥1.13
- **Validación**: Pydantic v2 + `pydantic-settings>=2.2.0`
- **LLM clients**: `openai>=1.14.2`, `google-genai>=0.5.2`, `anthropic>=0.25.0`
- **Auth**: `argon2-cffi>=23.1.0` (password hashing) + cookies de sesión propias
- **Rate limiting**: `slowapi>=0.1.9`
- **PDF export**: `weasyprint>=60.2`
- **Tipo-checking**: `mypy>=1.0` (solo canarios en PR 5)
- **Tests**: `pytest` (a agregar en PR 5)

## Comandos

```bash
# Levantar todo
docker compose up --build

# Levantar sin rebuild
docker compose up

# Validación rápida de sintaxis (por archivo tocado)
docker compose exec -e PYTHONPATH=/app web python -m py_compile <archivo.py>

# Smoke scripts existentes (deben seguir pasando en cada PR)
bash scripts/test-admin-roles/01-roles.sh
bash scripts/test-trusted-host/01-trusted-host.sh
bash scripts/test-rate-limit/01-rate-limit.sh

# Tests unitarios (a partir de PR 5)
docker compose exec -e PYTHONPATH=/app web pytest tests/unit/ -v

# Type-check canarios (a partir de PR 5)
docker compose exec -e PYTHONPATH=/app web mypy src/core src/domains/auth

# Alembic (verificar cada PR que toque models)
docker compose exec web alembic upgrade head
docker compose exec web alembic downgrade -1
docker compose exec web alembic upgrade head
```

## Estructura del proyecto

**Estado final** (después de PR 4):

```
src/
  core/                       # cross-cutting, sin lógica de dominio
    config.py                 # Settings(BaseSettings) — único punto de lectura de env
    errors.py                 # DomainError + subclases tipadas
    logging.py                # configuración logger estructurado
    db/
      base.py                 # Base declarativa
      session.py              # SessionLocal + get_db dep
      types.py                # JSONB custom type

  api/
    app_factory.py            # create_app() + lifespan
    dependencies.py           # current_user, get_db, rate_limit
    middleware/
      audit.py
      trusted_host.py
      rate_limit.py
    constants.py

  domains/
    auth/                     # User + sesiones + admin roles
    stories/                  # generación + authoring + persistence
      generation/
      authoring/
      persistence/
    evaluation/
      judge/                  # LaaJ
      pairing/                # evaluator-public
    admin/
      repositories/           # metrics / users / audit (split del god repo)
      services/
    public/                   # /modes, /aois, /presets, /health

  story_engine/               # lógica narrativa pura, sin FastAPI/DB
    aois/                     # ex axis_of_interest
    modes/                    # ex story_creator

  llm/                        # ex infrastructure/llm_client
    providers/

  main.py                     # entrypoint

migrations/                   # Alembic intocada
experiments/                  # intocada
tests/
  unit/                       # nuevos, por dominio
  e2e/                        # Playwright actual
```

(Layout completo con descripción por archivo en [`./claude-plan.md`](./claude-plan.md).)

## Estilo de código

```python
# src/core/config.py
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    """Configuración global leída desde env vars (.env)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    openai_api_key: str | None = None
    gemini_api_key: str | None = None
    default_provider: str = "openai"
    super_admin_emails: str = ""
    bootstrap_admin_emails: str = ""

    @property
    def super_admins(self) -> frozenset[str]:
        # Devuelve el conjunto de emails normalizados (lower).
        return frozenset(e.strip().lower() for e in self.super_admin_emails.split(",") if e.strip())


settings = Settings()  # singleton importable
```

```python
# src/core/errors.py
class DomainError(Exception):
    """Base de errores de dominio."""


class NotFoundError(DomainError):
    pass


class ConflictError(DomainError):
    pass


class LastAdminError(DomainError):
    """No se puede revocar al último administrador."""


class SuperAdminProtectedError(DomainError):
    """Intento de revocar a un super-administrador."""
```

**Skills de referencia obligatorias**: todo código nuevo y todo código tocado durante el refactor debe ajustarse a las reglas de estas 5 skills. Cuando una decisión de diseño no esté en el spec, mandan las skills.

- `.claude/skills/python-code-style/SKILL.md` — linting, formatting, naming, docstrings, imports.
- `.claude/skills/python-design-patterns/SKILL.md` — KISS, SoC, SRP, composition over inheritance. Guía la partición de god modules y el diseño de servicios.
- `.claude/skills/python-type-safety/SKILL.md` — type hints, generics, protocols, mypy strict en canarios.
- `.claude/skills/pydantic/SKILL.md` — Pydantic v2 patterns para schemas + `BaseSettings` para configuración.
- `.claude/skills/fastapi-templates/SKILL.md` — patrones de routers, dependency injection, error handlers, async, validación. En particular:

- **Linter/formatter**: `ruff` (configurado en PR 5 via `pyproject.toml`, no bloqueante al inicio pero report-only).
- **Naming**: `snake_case` para funciones/variables, `PascalCase` para clases, `SCREAMING_SNAKE_CASE` para constantes. Identificadores en inglés.
- **Imports**: agrupados (stdlib / third-party / local) y ordenados; sin imports estrella; absolutos siempre.
- **Docstrings**: estilo del proyecto (español), una línea para funciones cortas; bloque con resumen + args/returns/raises cuando el porqué no es obvio. Skill describe el formato.
- **Type hints**: en toda función pública. `from __future__ import annotations` arriba de cada archivo nuevo.
- **Comentarios**: solo cuando el **porqué** no es obvio (regla del proyecto en `CLAUDE.md`). Prompts LLM, comentarios y docstrings en español.
- **Pydantic v2**: `model_dump()`, `model_validate()`, `model_config = ConfigDict(...)`. Nunca `.dict()` ni `class Config`.
- **SQLAlchemy 2.0**: `select(...).where(...)`, `with_for_update()` cuando hay race. Nunca `query()`.
- **Excepciones**: heredan de `DomainError`. Los routers las mapean a HTTP en un handler central. Nada de `except Exception:` bare.

## Estrategia de testing

**Niveles**:

- **Smoke scripts bash** (`scripts/test-*/`) — ya existen, deben seguir verdes en cada PR. Cubren rate-limit, trusted-host, admin-roles end-to-end.
- **Unit tests** (`tests/unit/<domain>/`) — nuevos en PR 5. Con pytest, sin DB real (fixtures in-memory o mocks de repos).
  - Targets prioritarios: `auth/service.py`, `stories/generation/ranking.py`, `stories/generation/interleaving.py`, `evaluation/judge/dimensions.py` (parseo), `llm/factory.py` (resolución de provider).
- **Type checking** (`mypy --strict`) — canarios en PR 5: `src/core/` y `src/domains/auth/`. El resto del repo queda con type-check best-effort.
- **E2E Playwright** (`tests/e2e/`) — sin cambios, deben pasar después de PR 4.
- **Cobertura objetivo**: > 70% en módulos con unit tests (no objetivo global del repo).

**Cuándo correrlos**:

- Antes de cada commit con cambios sustantivos: `python -m py_compile` sobre archivos tocados.
- Antes de abrir cada PR: los 3 smoke scripts + Playwright si tocó algo que afecte UI.
- En PR 5 y siguientes: `pytest tests/unit/ -v` + `mypy src/core src/domains/auth`.

## Límites

**Siempre**:

- Mantener el comportamiento funcional de la app (la generación de cuentos, evaluación humana, LaaJ y admin siguen funcionando idénticos en lo observable).
- Si un cambio del BE rompe el contrato con el FE, **adaptar el FE en el mismo PR** (solo la capa de contrato: `frontend/src/lib/api.ts` y los componentes que la consumen). Playwright e2e debe quedar verde antes del merge.
- Correr smoke scripts existentes antes de mergear cada PR.
- Cada PR independientemente desplegable y revisable.
- Identificadores Python en inglés; prompts/comentarios/copy en español.
- Importar `settings` desde `src.core.config` — nunca `os.getenv()` directo en código de dominio o services.
- Cada dominio expone sus errores como subclases de `DomainError`.
- Routers delegan a services; nunca queries SQL directas en routers.

**Preguntar primero**:

- Cualquier cambio en `migrations/` (creación de migración nueva, edición de una existente).
- Cualquier cambio en `requirements.txt` (agregar/quitar/upgradear dep).
- Cualquier cambio del BE que toque el FE más allá de la capa de contrato (`frontend/src/lib/api.ts` + sus consumidores directos). Refactorear componentes, hooks de estado, UX, layout, etc. queda fuera de scope.
- Cualquier cambio en `.env.example` (variables nuevas).
- Cualquier cambio que requiera reiniciar la DB local o aplicar seeds.
- Convertir un path sync a async.
- Agregar excepciones genéricas (`except Exception:`) — preferir excepciones tipadas.

**Nunca**:

- Tirar la DB local (`docker compose down -v`, `DROP`, `TRUNCATE`). La DB tiene datos de tesis valiosos.
- Hacer `git commit --amend` o `git push --force` sobre ramas pusheadas sin pedirlo explícitamente.
- Agregar trailer `Co-Authored-By: Claude` a commits.
- Saltar pre-commit hooks (`--no-verify`).
- Tocar el frontend más allá de su capa de contrato con el BE. Refactor de estructura/diseño/componentes del FE queda fuera de este chain.
- Tocar `experiments/` salvo arreglo mecánico de imports tras PR 4.
- Introducir async donde hoy hay sync.
- Borrar tests existentes "porque no compilan" — primero arreglarlos.

## Criterios de éxito

El refactor se considera **completo** cuando los siguientes 12 criterios son verdaderos:

1. `infrastructure/` ya no existe; todo el código backend vive en `src/`.
2. Cada dominio (`auth`, `stories`, `evaluation`, `admin`, `public`) tiene su carpeta propia bajo `src/domains/`, autocontenida (router + service + repo + models + schemas).
3. `story_engine/` (ex `story_creator/` + `axis_of_interest/`) no importa de `src/domains/` ni de `src/api/`. Solo importa de `src/core/` y `src/llm/`.
4. `llm/` no importa de `src/domains/` ni de `src/api/`. Solo importa de `src/core/`.
5. Existe un único `Settings(BaseSettings)` en `src/core/config.py` y no hay llamadas a `os.getenv()` fuera de él.
6. Existe la jerarquía `DomainError` en `src/core/errors.py` con al menos: `NotFoundError`, `ConflictError`, `LastAdminError`, `SuperAdminProtectedError`, `LLMQuotaExceededError`, `LLMAuthError`.
7. Ningún archivo Python en `src/domains/` o `src/story_engine/` supera 500 líneas (medido con `wc -l`).
8. Identificadores Python en inglés. `grep -rn "trama\|genero\|arco\|personajes\b" src/` devuelve 0 matches (salvo dentro de strings de prompts LLM).
9. Los 3 smoke scripts existentes (`test-admin-roles`, `test-trusted-host`, `test-rate-limit`) pasan en HEAD final.
10. Playwright e2e completo pasa en HEAD final.
11. `pytest tests/unit/ -v` pasa con > 70% cobertura en los módulos con tests (mínimo: `auth/service`, `stories/generation/ranking`, `evaluation/judge/dimensions`, `llm/factory`).
12. `mypy --strict src/core src/domains/auth` pasa sin errores.

**Acceptance criteria por PR** (verificados antes del merge):

| PR | AC mínimo |
|----|-----------|
| 1 | `Settings` instanciable. `DomainError` definida. Sin `os.getenv()` en `infrastructure/llm_client/`, `admin_repository`, `admin_bootstrap`, `story_generation_service`. Smoke admin-roles pasa. App levanta. |
| 2 | God modules partidos. Imports externos no rompen (re-export via `__init__.py`). Smoke scripts + generación manual de cuentos pasan. |
| 3 | `grep "trama\|genero\|arco\|personajes\b"` devuelve 0 en `story_creator/` y `axis_of_interest/` (fuera de prompts). `story_creator/` y `axis_of_interest/` ya no importan de `infrastructure/`. Smoke generación modos 0..4 pasa. |
| 4 | `infrastructure/`, `story_creator/`, `axis_of_interest/`, `evaluation/` (raíz) borrados. `src/` contiene todo. Alembic `upgrade head` → `downgrade -1` → `upgrade head` funciona. Playwright e2e completo pasa. |
| 5 | `pytest tests/unit/` con > 70% cobertura en módulos canario. `mypy --strict src/core src/domains/auth` limpio. |

## Preguntas abiertas

1. **`src/main.py` o `main.py` en la raíz?** Convención FastAPI moderna es `src/main.py` con `python -m src.main` o uvicorn pointing a `src.api.app_factory:create_app`. El actual está en la raíz. Decidir en PR 4.
2. **`PYTHONPATH=/app` en Dockerfile**: hoy el WORKDIR es `/app` y los imports asumen flat layout. Con `src/` hay dos opciones: (a) cambiar imports a `from src.X` y mantener `PYTHONPATH=/app`, o (b) cambiar a `PYTHONPATH=/app/src` y mantener `from X` interno. **Recomendación**: opción (a), explícita.
3. **¿Cuándo borramos los re-exports compatibilidad de PR 2?** Las `__init__.py` de PR 2 re-exportan tipos para no romper imports. ¿Se borran en PR 4 (cuando se mueve todo) o quedan como deuda hasta PR 6 hipotético?
4. **Tests unitarios**: ¿pytest plano o con `pytest-asyncio`? Hoy no hay paths async, pero a futuro podría haberlos. Opto por agregar `pytest-asyncio` desde PR 5 para no migrar después.
5. **Linting**: ¿agregamos `ruff` en PR 5 o queda como deuda? El proyecto no tiene linter formal hoy. **Recomendación**: agregar `ruff check` en PR 5 con config mínima, no bloqueante.
6. **`weasyprint`**: la dep es pesada (~150MB) y solo se usa en `stories/persistence/pdf.py`. ¿Vale la pena marcarla como opcional o queda como hoy? **Default**: queda como hoy.

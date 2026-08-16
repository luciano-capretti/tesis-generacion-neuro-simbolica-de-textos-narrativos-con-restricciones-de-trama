# Plan: reestructuración completa del backend

Plan técnico de implementación del refactor descripto en [`./spec.md`](./spec.md). El boceto inicial vive en [`./claude-plan.md`](./claude-plan.md); este archivo es la versión formalizada del flujo SDD.

> **Política de FE**: cuando un PR del BE cambia el contrato de API, el **mismo PR** adapta la capa de contrato del FE (`frontend/src/lib/api.ts` + componentes que llaman a las funciones afectadas). Playwright e2e debe quedar verde antes del merge. Refactor estructural del FE queda fuera de este chain.

> **Skills obligatorias** (aplicar en cada PR, sobre cada archivo tocado):
> - `python-code-style` — `ruff check/format` debe quedar limpio antes del merge.
> - `python-design-patterns` — KISS, SoC, SRP. Guía el split de god modules y el diseño de servicios.
> - `python-type-safety` — type hints en código nuevo; mypy strict en canarios (PR 5).
> - `pydantic` — `BaseSettings` (PR 1), schemas `Create/Update/Response` (PR 5).
> - `fastapi-templates` — patrones de routers, DI, error handlers.
>
> Cuando el spec o el plan no resuelve una decisión, mandan las skills.

---

## Componentes principales y dependencias

```
            ┌──────────────────────────────────┐
            │  src/core/                       │  ← foundation
            │   config.py  errors.py  logging  │
            │   db/{base,session,types}.py     │
            └────────────┬─────────────────────┘
                         │ depende de
        ┌────────────────┼────────────────┐
        ▼                ▼                ▼
  ┌──────────┐    ┌──────────┐     ┌─────────────┐
  │ src/llm/ │    │  src/    │     │ src/story_  │
  │          │    │  api/    │     │ engine/     │
  └────┬─────┘    └────┬─────┘     └──────┬──────┘
       │               │                  │
       └───────┬───────┴────────┬─────────┘
               ▼                ▼
        ┌──────────────────────────────┐
        │  src/domains/<feature>/      │  ← capa más alta
        │   auth / stories / evaluation│
        │   admin / public             │
        └──────────────────────────────┘
```

**Regla de oro**: las flechas apuntan hacia abajo en el diagrama (capas inferiores no importan de superiores). Los criterios de éxito 3 y 4 del spec lo enforzan: `story_engine/` y `llm/` no pueden importar de `domains/` ni de `api/`.

**Componentes y orden de aparición**:

1. **`src/core/`** — sin dependencias internas. Se crea primero (PR 1).
2. **God modules partidos** — quedan dentro de `infrastructure/` por ahora; se mueven en PR 4. No hay dependencias nuevas (PR 2).
3. **`story_engine/` desacoplado** — quita imports de `infrastructure/` (PR 3). Esto desbloquea PR 4 porque el dominio puro ya no apunta para arriba.
4. **`src/` con domain layout** — mega-rename mecánico (PR 4). Depende de PRs 1-3.
5. **Tests + canarios mypy** — depende de tener la estructura final (PR 5).

---

## Orden de implementación

Cinco PRs **secuenciales**. Cada PR sale de la rama del anterior (no espera merge, ver supuesto 10 del spec).

### PR 1 — Foundation: `src/core/` + settings + errors + tooling

Rama: `refactor/backend-restructure` (ya creada).
Tamaño: ~400 LOC (incluye config de tooling).
Riesgo: bajo.

**Qué se hace** (en este orden):

0. **Tooling de code-style** (antes de tocar código de dominio, para que ya aplique a lo nuevo):
   - Crear `pyproject.toml` con config de `ruff` (lint + format) siguiendo `.claude/skills/python-code-style/SKILL.md`.
   - Agregar `ruff>=0.4` a `requirements.txt`.
   - Correr `ruff format .` sobre el código actual para tener una baseline pareja.
   - Correr `ruff check --fix .` y arreglar lo que no auto-arregle (o agregar `noqa` justificado).
   - Documentar comandos en `CLAUDE.md`: `ruff check src/`, `ruff format src/`.
1. Crear `src/core/__init__.py`, `src/core/config.py` con `Settings(BaseSettings)` consolidando **todas** las env vars del repo. Inventario a consolidar:
   - `OPENAI_API_KEY`, `OPENAI_BASE_URL`
   - `GEMINI_API_KEY`
   - `LMSTUDIO_BASE_URL`, `LMSTUDIO_API_KEY`
   - `LOCAL_LLM_BASE_URL`, `LOCAL_LLM_API_KEY`
   - `DEFAULT_PROVIDER`
   - `SUPER_ADMIN_EMAILS`, `BOOTSTRAP_ADMIN_EMAILS`
   - `EVALUATOR_PUBLIC_JUDGE_MODEL`
   - DB (`DATABASE_URL`, `POSTGRES_USER`, etc.)
   - `EVALUATOR_DEV_MODE`, `FLOW_VERSION` (los que aplican al backend)
2. Crear `src/core/errors.py` con `DomainError` + subclases tipadas (`NotFoundError`, `ConflictError`, `LLMQuotaExceededError`, `LLMAuthError`, `LastAdminError`, `SuperAdminProtectedError`).
3. Crear `src/core/logging.py` con setup mínimo del logger raíz (mantener el comportamiento actual; no cambia formato).
4. **Migración de call sites** (en serie, archivo por archivo):
   - `infrastructure/llm_client/{client,factory,models}.py` → reemplazar `os.getenv()` por `from src.core.config import settings`.
   - `infrastructure/repositories/admin_repository.py` → mismo.
   - `infrastructure/services/admin_bootstrap.py` → mismo.
   - `infrastructure/services/story_generation_service.py` → mismo (solo los `os.getenv()`, no tocar lógica).
5. Borrar `config.py` raíz (duplicado) y cualquier `_super_admin_emails()` local que ahora dependa de `settings.super_admins`.
6. Reemplazar `except Exception:` bare por excepciones tipadas en hot paths: `story_generation_service.py:533-566`, `admin.py` router, `middleware/audit.py`.

**Impacto en FE**: ninguno (PR puramente interno, no cambia ningún contrato).

**Checkpoint de verificación**:
- `docker compose up --build` levanta sin errores.
- `python -m py_compile` sobre cada archivo tocado.
- `bash scripts/test-admin-roles/01-roles.sh` pasa 5/5.
- Login + generación manual de un cuento end-to-end.
- `grep -rn "os.getenv" infrastructure/llm_client infrastructure/repositories infrastructure/services` devuelve 0 (modulo el archivo de Settings).

---

### PR 2 — Split god modules

Rama: sale de `refactor/backend-restructure` (PR 1).
Tamaño: ~800 LOC movidas, sin renames externos.
Riesgo: medio (movimiento de líneas grande, fácil que se cuele un import roto).

**Qué se hace** (en paralelo seguros: los 3 splits son independientes entre sí):

**Split A — `story_generation_service.py` (1735 → 4 archivos)**:

```
infrastructure/services/story/
  __init__.py                 # re-exporta StoryGenerationService público
  generation_service.py       # orquestación principal (target < 400 líneas)
  interleaving.py             # 5 estrategias de interleaving
  ranking.py                  # rank_candidates + selection policies
  normalization.py            # _normalize_personajes (sin renombrar todavía)
```

**Split B — `admin_repository.py` (1040 → 3 archivos)**:

```
infrastructure/repositories/admin/
  __init__.py                 # re-exporta lo que hoy se importa como AdminRepository
  metrics_repository.py       # overview, timeseries, breakdown, recent_activity
  users_repository.py         # CRUD users + roles + set_admin + SetAdminResult
  audit_query_repository.py   # queries de api_request_audit + user_activity
```

El `audit_repository.py` existente (inserts only) **se mantiene como está** — no se choca con los nuevos archivos (diferente carpeta).

**Split C — `db/models.py` (todas las tablas → package)**:

```
infrastructure/db/models/
  __init__.py                 # re-exporta TODOS los modelos para compat
  auth.py                     # User, SessionToken
  stories.py                  # StoryGeneration, StoryDocument, StoryRevision,
                              # StoryAnnotation, LlmTextSuggestion, StoryJob
  evaluation.py               # JudgeEvaluation, HumanEvaluationRecord
  pairing.py                  # StoryPair, PairEvaluation
  admin.py                    # ApiRequestAudit, UserActivityEvent
  features.py                 # StoryFeatures, CorpusFeatures
```

El `__init__.py` re-exporta todo para que `from infrastructure.db.models import User` siga funcionando.

**Impacto en FE**: ninguno (split puramente interno, los imports externos siguen funcionando vía `__init__.py` re-exports).

**Checkpoint de verificación**:
- `python -m py_compile` sobre todos los archivos nuevos.
- `from infrastructure.db.models import User, StoryGeneration, ...` funciona (smoke en REPL del container).
- Alembic: `alembic upgrade head` + `alembic downgrade -1` + `alembic upgrade head` no se rompe (verifica que `target_metadata` sigue resolviendo).
- 3 smoke scripts (`admin-roles`, `trusted-host`, `rate-limit`) pasan.
- Generación manual + evaluator-public manual end-to-end.

---

### PR 3 — Domain renaming + romper acoplamiento inverso

Rama: sale de PR 2.
Tamaño: ~400 LOC tocadas.
Riesgo: medio-bajo (rename mecánico + DI).

**Qué se hace**:

1. **Rename de identificadores** en `story_creator/` y `axis_of_interest/` (búsqueda + reemplazo dirigido, no global):
   - `trama → plot`
   - `genero → genre`
   - `arco → arc`
   - `personajes → characters`
   - `cuento_titulo → story_title`
   - `gramatica_aoi.py → grammar.py` (renombre de archivo)
   - `text_gen.py → text_generator.py` (renombre de archivo)
   - **Los strings de prompts LLM en español se mantienen tal cual** (son contenido, no identificadores).
   - **Docstrings y comentarios en español se mantienen**.
2. **Romper acoplamiento inverso**:
   - `story_creator/modes.py`: ya no importa `StoryRequest` de `infrastructure.api.global_schemas`. Recibe parámetros primitivos o un DTO local definido en `story_creator/`.
   - `story_creator/modes.py` y `axis_of_interest/utils.py`: ya no importan `get_client` ni `MODELS` de `infrastructure.llm_client`. El cliente LLM se inyecta por parámetro (dependency injection desde el caller en `story_generation_service`).
3. **Crear protocolo `Mode`**:
   - `story_creator/base.py` (o donde quede en PR 4): `Mode = Protocol` con método `generate(...)`. Los 5 modos pasan a implementarlo. Composition over inheritance.
4. **Borrar dead code**:
   - `axis_of_interest/examples_*.py` (3 archivos)
   - `axis_of_interest/demo_simple.py`
   - `axis_of_interest/test_gramatica.py`
   - Otros archivos identificados como huérfanos en la auditoría.

**Impacto en FE**: potencialmente alto si los identificadores renombrados aparecen en request/response. Auditar primero qué campos del contrato BE↔FE usan `trama/genero/arco/personajes`. Si hay cambios:

5. **Adaptar FE en el mismo PR**:
   - `frontend/src/lib/api.ts`: renombrar campos en types/interfaces y en los payloads enviados (ej: `{ trama: ... }` → `{ plot: ... }`).
   - Componentes que construyen el payload: typicamente `OnboardingFlow.tsx`, `StoryForm.tsx` y similares (auditar con `grep -rn "trama\|genero\|arco\|personajes"` en `frontend/src/`).
   - Verificar con `cd frontend && npx tsc --noEmit` que el FE compila.

**Checkpoint de verificación**:
- `grep -rEn "\btrama\b|\bgenero\b|\barco\b|\bpersonajes\b" story_creator/ axis_of_interest/ --include="*.py"` devuelve 0 (fuera de strings).
- `grep -rEn "from infrastructure" story_creator/ axis_of_interest/` devuelve 0.
- `cd frontend && npx tsc --noEmit` limpio.
- Smoke generación modos 0, 1, 2, 3, 4 (uno de cada) vía endpoint `/api/story` manual.
- AOI listing (`GET /aois`) responde con los 15 AOIs.
- Playwright e2e: al menos los specs que cubren generación + onboarding.

---

### PR 4 — Mover a `src/` con domain layout

Rama: sale de PR 3.
Tamaño: mega-rename (~muchos `git mv`, pocos cambios de contenido).
Riesgo: alto en cantidad de cambios, bajo en lógica.

**Qué se hace**:

1. `git mv` masivo siguiendo el árbol objetivo del spec (sección "Estructura del proyecto").
2. Actualizar imports en todos los archivos:
   - `from infrastructure.X` → `from src.domains.Y.X` o `from src.story_engine.Z.X`
   - `from evaluation.X` → `from src.domains.evaluation.X`
   - `from story_creator.X` → `from src.story_engine.modes.X`
   - `from axis_of_interest.X` → `from src.story_engine.aois.X`
3. Decidir y aplicar:
   - **Pregunta abierta 1 del spec** — ubicación de `main.py`. Recomendación: `src/main.py` con uvicorn apuntando a `src.api.app_factory:create_app`.
   - **Pregunta abierta 2 del spec** — `PYTHONPATH`. Recomendación: opción (a), `PYTHONPATH=/app` + imports `from src.X`.
4. Actualizar:
   - `Dockerfile` (WORKDIR, COPY, CMD).
   - `alembic.ini` + `migrations/env.py` (importar `Base` desde `src.core.db.base`).
   - `docker-compose.yml` (paths de bind mount si aplica).
   - `CLAUDE.md` (nueva estructura).
   - Scripts en `scripts/` que invoquen módulos Python.
5. Borrar las carpetas viejas:
   - `infrastructure/` → vacía y eliminada.
   - `story_creator/` → vacía y eliminada.
   - `axis_of_interest/` → vacía y eliminada.
   - `evaluation/` (raíz) → vacía y eliminada (su contenido vive en `src/domains/evaluation/`).
   - `config.py` raíz si quedaba algo.
6. Re-evaluar los re-export `__init__.py` introducidos en PR 2: si todos los imports externos ya usan `src.domains.*` directamente, borrarlos (pregunta abierta 3 del spec).

**Impacto en FE**: bajo. Los paths Python internos no son visibles al FE; las URLs HTTP no cambian acá (solo se mueven los archivos que las implementan). Verificar igual con Playwright completo.

**Checkpoint de verificación** (este es el más exigente):
- `docker compose up --build` exitoso, app levanta.
- `alembic upgrade head` + `alembic downgrade -1` + `alembic upgrade head` sin errores.
- Los 3 smoke scripts pasan.
- Playwright e2e completo pasa (tests/e2e/).
- `ls infrastructure/ story_creator/ axis_of_interest/ evaluation/` devuelve "no such file or directory".
- Generación manual + evaluator-public + admin + auth (login/register) funcionan.

---

### PR 5 — Tests unitarios + schemas + mypy canarios

Rama: sale de PR 4.
Tamaño: ~600 LOC nuevas (mayormente tests).
Riesgo: bajo (solo agrega, no transforma).

**Qué se hace**:

1. Agregar deps de test a `requirements.txt`:
   - `pytest>=8.0`
   - `pytest-asyncio>=0.23` (decisión de pregunta abierta 4: sí, para no migrar después)
   - `pytest-cov>=4.0`
   - (ruff ya quedó instalado en PR 1)
2. Extender el `pyproject.toml` creado en PR 1 con config de pytest y mypy strict para canarios.
3. Estructura `tests/unit/<domain>/`:
   ```
   tests/unit/
     __init__.py
     conftest.py                       # fixtures comunes (db in-memory, llm mock)
     auth/
       test_service.py                 # register, login, admin role transitions
     stories/
       test_ranking.py                 # rank_candidates + policies
       test_interleaving.py            # 5 estrategias
       test_normalization.py           # normalize_characters
     evaluation/
       test_judge_dimensions.py        # parseo + validación DimensionScores
     admin/
       test_metrics_repository.py      # queries con seed mínimo
     llm/
       test_factory.py                 # provider resolution + error mapping
   ```
4. Consolidar schemas Pydantic siguiendo el patrón de la skill `pydantic`:
   - Separar `Create` / `Update` / `Response` donde aplique.
   - Mover schemas de dominio a su carpeta (ex: `StoryRequest` queda en `src/domains/stories/schemas.py`, no en un `global_schemas.py` central).
5. Habilitar `mypy --strict` en canarios:
   - `src/core/` y `src/domains/auth/`.
   - Resto del repo queda con type-check best-effort (sin `--strict`).
6. Documentar el flujo en `CLAUDE.md` (`pytest tests/unit/`, `ruff check src/`, `mypy --strict src/core src/domains/auth`).

**Checkpoint de verificación**:
- `pytest tests/unit/ -v` pasa.
- `pytest tests/unit/ --cov=src/domains/auth --cov=src/domains/stories/generation --cov=src/domains/evaluation/judge --cov=src/llm` reporta > 70% en cada módulo cubierto.
- `mypy --strict src/core src/domains/auth` limpio.
- `ruff check src/` no bloqueante (solo report).
- Smoke scripts + Playwright siguen verdes.

---

## Paralelismo posible

Dentro de cada PR los splits/renames internos pueden hacerse en cualquier orden (no hay dependencias internas que obliguen secuencia). Entre PRs **no hay paralelismo posible**: cada PR depende del estado final del anterior.

| PR | Sub-tareas paralelizables internamente |
|----|----------------------------------------|
| 1  | Settings y errors son independientes; migración de call sites se hace archivo por archivo en orden de menor a mayor riesgo |
| 2  | Splits A, B, C son independientes y pueden tocarse en cualquier orden |
| 3  | Rename de identificadores y romper acoplamiento son independientes; primero rename para evitar conflictos posteriores |
| 4  | `git mv` masivo en una sola operación; actualización de imports automatizable con sed/script |
| 5  | Cada archivo de test es independiente; ruff + mypy se agregan al final |

---

## Impacto en FE por PR (resumen)

| PR | Toca FE? | Qué toca |
|----|---------|----------|
| 1  | No      | Solo internals de BE (settings, errors, call sites de `os.getenv`). |
| 2  | No      | Split de god modules, re-exports vía `__init__.py`. |
| 3  | **Sí** (si el rename llega al contrato) | `frontend/src/lib/api.ts` types/payloads (`trama→plot`, etc.) + componentes que arman el payload. |
| 4  | No (lógicamente) | Solo mueve archivos Python a `src/`. URLs HTTP intactas. Verificar igual con Playwright. |
| 5  | No      | Tests + ruff + mypy. |

Auditar `frontend/src/` con `grep -rEn "trama\|genero\|arco\|personajes"` antes de empezar PR 3 para dimensionar el alcance real del cambio en FE.

---

## Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|-------------|---------|------------|
| Algún `os.getenv()` queda sin migrar en PR 1 y rompe en runtime | Media | Alto (app levanta pero falla en flow específico) | `grep -rn "os.getenv" src/ infrastructure/` antes de cerrar el PR; smoke completo de cada dominio |
| Alembic se rompe por path de `Base` en PR 4 | Media | Alto (DB queda en estado inconsistente) | Verificar `alembic upgrade/downgrade/upgrade` cíclico antes de mergear PR 4; tener `pg_dump` previo a mano |
| Re-exports de PR 2 quedan como deuda olvidada | Alta | Bajo (no rompe, solo agrega ruido) | TODO explícito en `__init__.py` + revisión en PR 4 |
| Algún import circular nuevo aparece en PR 4 | Media | Alto (app no levanta) | Importar con strings (`from __future__ import annotations`) en modelos SQLAlchemy; correr `python -c "import src.api.app_factory"` después de cada batch de moves |
| Playwright e2e rompe por timing en PR 4 (la app tarda más en levantar) | Baja | Medio (tests flaky) | Esperar healthcheck en lugar de timeouts fijos; si rompe, revertir y diagnosticar antes de continuar |
| Algún script bash de smoke usa paths viejos (ej: `python -m infrastructure.X`) | Media | Bajo (smoke falla, no afecta runtime) | `grep -rn "infrastructure\.\|story_creator\.\|axis_of_interest\." scripts/` en PR 4 |
| PR del BE cambia shape pero el FE no se ajusta en el mismo PR | Media | Alto (Playwright rompe, app rota) | Política dura: si Playwright falla por cambio de shape, el PR no se mergea hasta ajustar `frontend/src/lib/api.ts` y consumidores |
| El "ajuste mínimo de FE" se expande a refactor estructural | Media | Medio (scope creep, PR se hincha) | Boundary del spec: solo `frontend/src/lib/api.ts` + consumidores directos. Cualquier otra mejora del FE va a su propia branch |
| El chain de 5 PRs se solapa con otro trabajo paralelo del usuario | Baja (es solo dev) | Alto (merge hell) | El usuario es único dev del repo, riesgo casi nulo. Aún así, no empezar PR N+1 antes de cerrar el contenido de PR N |

---

## Checkpoints de verificación entre fases

Cada PR cierra con una **planilla mínima** verificada antes de pasar al siguiente:

```
[ ] docker compose up --build levanta sin errores
[ ] ruff check src/ infrastructure/ → 0 errores
[ ] ruff format --check src/ infrastructure/ → ya formateado
[ ] bash scripts/test-admin-roles/01-roles.sh → 5/5 OK
[ ] bash scripts/test-trusted-host/01-trusted-host.sh → OK
[ ] bash scripts/test-rate-limit/01-rate-limit.sh → OK
[ ] Generación manual de cuento modo 0 → OK
[ ] Evaluator-public manual: crear pair + evaluar → OK
[ ] Login + register manual → OK
[ ] Alembic upgrade/downgrade/upgrade (si tocó models o paths) → OK
[ ] cd frontend && npx tsc --noEmit → 0 errores (si el PR tocó el FE)
[ ] Playwright e2e (PRs 3, 4 y 5; y cualquier PR que toque FE) → OK
[ ] mypy --strict src/core src/domains/auth (solo PR 5) → OK
[ ] pytest tests/unit/ -v (solo PR 5) → OK
```

---

## Estimación de esfuerzo

| PR | Sesiones de trabajo (estimadas) | Bloqueante de |
|----|-------------------------------|---------------|
| 1  | 1-2 sesiones                   | PRs 2-5       |
| 2  | 2-3 sesiones (es el más grande en líneas tocadas) | PRs 3-5 |
| 3  | 1-2 sesiones                   | PRs 4-5       |
| 4  | 2-3 sesiones (mecánico pero exigente en verificación) | PR 5 |
| 5  | 2-3 sesiones                   | ninguno       |

**Total estimado**: 8-13 sesiones de trabajo focalizadas para el chain completo.

---

## Decisiones pendientes que arrastra el plan

Las preguntas abiertas del spec se resuelven en este plan así:

- **Q1 (`main.py` en `src/` o raíz?)** → `src/main.py`. Decisión final en PR 4.
- **Q2 (`PYTHONPATH`?)** → opción (a): `PYTHONPATH=/app` + imports `from src.X`. Decisión final en PR 4.
- **Q3 (vida de re-exports de PR 2?)** → se borran en PR 4 cuando el move a `src/` deje todos los imports externos apuntando a la nueva ubicación.
- **Q4 (`pytest-asyncio`?)** → sí, desde PR 5. Costo cero hoy, evita migración futura.
- **Q5 (`ruff` en PR 5?)** → **adelantado a PR 1**: ruff queda configurado desde el inicio y aplicado a cada archivo tocado en cada PR. La skill `python-code-style` es la fuente de la config.
- **Q6 (`weasyprint` opcional?)** → no, queda como hoy. Esa decisión es de roadmap, no de refactor estructural.

Todas estas decisiones quedan congeladas en `tasks.md` (próxima fase).

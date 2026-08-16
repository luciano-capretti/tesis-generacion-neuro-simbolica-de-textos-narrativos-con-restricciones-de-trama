# Tasks: PR 5 — Tests unitarios + schemas + mypy canarios

Ver [`./spec.md`](./spec.md) y [`./plan.md`](./plan.md) para contexto y orden de fases.

Convenciones:
- Cada task ejecutable de corrido (~30-90 min). Si una task crece, splittear.
- **Acceptance** = condición observable que prueba que la task está hecha.
- **Verify** = comando concreto o smoke a correr.
- **Files** = paths que se tocan (no incluye `__pycache__` ni rebuilds).
- Skills obligatorias por task: ver columna **Skills**.

---

## Fase 1 — Infra de testing

### R5.1.1 — Crear `requirements-dev.txt` + actualizar Dockerfile

- **Skills**: python-code-style
- **Acceptance**: `requirements-dev.txt` lista pytest >=8, pytest-asyncio, pytest-cov, testcontainers[postgres] >=4, mypy >=1.10 con versiones pineadas. Dockerfile las instala en una layer separada del runtime (cache-friendly).
- **Verify**: `docker compose build` cachea correctamente; `docker compose exec web pytest --version` y `docker compose exec web mypy --version` responden.
- **Files**: `requirements-dev.txt` (nuevo), `Dockerfile`.

### R5.1.2 — Crear `pytest.ini` con config base

- **Acceptance**: `pytest.ini` define `testpaths = tests/unit`, `asyncio_mode = auto`, markers `slow` y `integration`, `addopts = --strict-markers`. Coverage config en `[tool.coverage.run]` excluye `src/main.py`, `src/api/middleware/`, `src/domains/stories/services/story_disk.py`, `story_pdf.py`.
- **Verify**: `docker compose exec web pytest --collect-only tests/unit/` corre sin warnings de marker desconocido.
- **Files**: `pytest.ini` (nuevo), `pyproject.toml` (sección coverage).

### R5.1.3 — Crear `mypy.ini` con canarios

- **Skills**: python-type-safety
- **Acceptance**: `mypy.ini` con `strict = False` global + override `[mypy-src.core.*]` y `[mypy-src.domains.auth.*]` con `strict = True`. `ignore_missing_imports = True` global para no pelearse con stubs de libs externas.
- **Verify**: `docker compose exec web mypy --config-file mypy.ini src/core src/domains/auth` corre (puede tener errores; los arregla R5.5.x). Lo que importa acá es que la config carga.
- **Files**: `mypy.ini` (nuevo).

### R5.1.4 — `tests/unit/conftest.py` con fixtures globales

- **Skills**: simplify
- **Acceptance**: `conftest.py` expone fixtures:
  - `postgres_container` (scope=session): boot testcontainer + `alembic upgrade head`.
  - `db_session` (scope=function): SAVEPOINT rollback per-test.
  - `client` (scope=function): `httpx.AsyncClient` con `get_db` overrideado.
  - `mock_llm_client` (scope=function): monkeypatch a `src.llm.factory.get_client` con respuestas canned.
  - `user_factory` (scope=function): crea User con argon2 hash.
  - `admin_factory` (scope=function): wrapper de `user_factory(is_admin=True)`.
- **Verify**: `docker compose exec web pytest tests/unit/test_smoke.py::test_db_session_works -v` pasa con un test dummy que hace `db_session.execute(text("SELECT 1"))`.
- **Files**: `tests/unit/conftest.py` (nuevo), `tests/unit/test_smoke.py` (nuevo, se borra al final de Fase 1).

### R5.1.5 — Verificar testcontainers en Windows

- **Acceptance**: 1 test dummy contra testcontainer Postgres pasa en <10s incluyendo boot. Si falla por permisos/timing → activar fallback SQLite documentado.
- **Verify**: `docker compose exec web pytest tests/unit/test_smoke.py -v --tb=long`. Si verde, avanzar. Si rojo y no se arregla en 30 min, swappear a SQLite con skip de tests JSONB y documentar en `notas.md`.
- **Files**: `tests/unit/test_smoke.py`, eventualmente `docs/specs/2026-05-17-pr5-tests-schemas/notas.md`.

---

## Fase 2a — Tests sin DB: llm + story_engine + evaluation

### R5.2.1 — Tests `llm/test_factory.py`

- **Acceptance**: cubre `get_client(model_name)`:
  - `gpt-5.4-mini` → OpenAI provider.
  - `gemini-3-flash-preview` → Google provider.
  - `local-llm` → Local provider.
  - alias `google` resuelve a Gemini.
  - model_name None → usa `settings.default_provider`.
  - model_name desconocido → raise con mensaje claro.
- **Verify**: `pytest tests/unit/llm/ -v` 6 tests verdes; cobertura `src/llm/factory.py` ≥90%.
- **Files**: `tests/unit/llm/__init__.py`, `tests/unit/llm/test_factory.py`.

### R5.2.2 — Tests `story_engine/test_modes_registry.py` + `test_aois_registry.py`

- **Acceptance**:
  - `get_modes()` devuelve list[5] con shape `{id, name, description}`.
  - Mode IDs son `0`, `1`, `2`, `3`, `4` (verifica orden).
  - `list_of_aoi()` devuelve >=10 entries todas con campos `id`, `name`, `description`.
- **Verify**: `pytest tests/unit/story_engine/ -v`; cobertura `src/story_engine/modes/modes.py:get_modes` y `src/story_engine/aois/registry.py:list_of_aoi` 100%.
- **Files**: `tests/unit/story_engine/__init__.py`, `tests/unit/story_engine/test_modes_registry.py`, `tests/unit/story_engine/test_aois_registry.py`.

### R5.2.3 — Tests `evaluation/test_judge_dimensions.py`

- **Acceptance**: cubre validación de `HumanRubricEvaluationRequest.scores`:
  - 5 claves presentes + enteros `[1,10]` → OK.
  - Falta una clave → `ValueError("Falta la puntuación para: X")`.
  - Score fuera de rango → `ValueError("X debe estar entre 1 y 10")`.
  - Score no numérico → `ValueError("X debe ser un número")`.
  - `SCORE_MIN` y `SCORE_MAX` son 1 y 10 (regression contra hardcoded values).
- **Verify**: `pytest tests/unit/evaluation/test_judge_dimensions.py -v` 5+ tests verdes.
- **Files**: `tests/unit/evaluation/__init__.py`, `tests/unit/evaluation/test_judge_dimensions.py`.

### R5.2.4 — Tests `evaluation/test_judge_payload_parsing.py`

- **Acceptance**: cubre el parseo del JSON que devuelve el LaaJ:
  - JSON válido con 5 dimensiones → dict tipado.
  - JSON con string entre comillas mal cerradas → raise con contexto.
  - JSON con dimensión extra → ignorada o flag (verificar comportamiento actual).
  - JSON con dimensión faltante → raise descriptivo.
- **Verify**: `pytest tests/unit/evaluation/test_judge_payload_parsing.py -v`.
- **Files**: `tests/unit/evaluation/test_judge_payload_parsing.py`.

---

## Fase 2b — Tests con DB: auth (primer test integral)

### R5.2.5 — Tests `auth/test_register.py`

- **Acceptance**:
  - POST `/api/auth/register` con email + password válidos → 201, user en DB con `password_hash.startswith("$argon2")`.
  - Email duplicado → 409 con `detail = "El email ya está registrado."`.
  - Email malformado → 422 (validación Pydantic).
  - Password <8 chars → 422.
- **Verify**: `pytest tests/unit/auth/test_register.py -v` 4 tests verdes.
- **Files**: `tests/unit/auth/__init__.py`, `tests/unit/auth/test_register.py`.

### R5.2.6 — Tests `auth/test_login.py`

- **Acceptance**:
  - POST `/api/auth/login` con credenciales válidas → 200 + cookie `Set-Cookie` con session token.
  - Email inexistente → 401 `"Email o contraseña incorrectos."`.
  - Password incorrecto → 401 idem (no leak de qué falló).
  - Sesión inválida en `/api/me` → 401 `"Sesión inválida o expirada."`.
- **Verify**: `pytest tests/unit/auth/test_login.py -v`.
- **Files**: `tests/unit/auth/test_login.py`.

### R5.2.7 — Tests `auth/test_admin_roles.py`

- **Acceptance**: replica los 5 casos del smoke bash `scripts/test-admin-roles/01-roles.sh`:
  - super-admin OK presente.
  - PATCH revoke super-admin → 403 `SuperAdminProtectedError`.
  - PATCH promote target → 200 + audit GRANTED.
  - PATCH promote noop → 200 sin audit nuevo.
  - PATCH revoke último admin → 400 `LastAdminError`.
- **Verify**: `pytest tests/unit/auth/test_admin_roles.py -v` 5 tests verdes. Smoke bash sigue verde.
- **Files**: `tests/unit/auth/test_admin_roles.py`.

---

## Fase 3a — Tests admin/

### R5.3.1 — Tests `admin/test_metrics_repository.py`

- **Acceptance**: con seed de 3 users + 5 generations + 2 pairs:
  - `get_overview()` devuelve counts correctos (users, generations totales, generations por flujo).
  - `get_timeseries(days=7)` devuelve 7 buckets agregados correctamente.
  - `get_breakdown_by_mode()` agrupa por `mode_id`.
- **Verify**: `pytest tests/unit/admin/test_metrics_repository.py -v`.
- **Files**: `tests/unit/admin/__init__.py`, `tests/unit/admin/test_metrics_repository.py`.

### R5.3.2 — Tests `admin/test_users_repository.py`

- **Acceptance**:
  - `list_users()` con paginación + filtro `is_admin`.
  - `update_user_role(id, is_admin=True)` flip estado + crea audit row.
  - `update_user_role(id, is_admin=False)` con `LastAdminError` si es el último.
- **Verify**: `pytest tests/unit/admin/test_users_repository.py -v`.
- **Files**: `tests/unit/admin/test_users_repository.py`.

### R5.3.3 — Tests `admin/test_audit_repository.py`

- **Acceptance**:
  - `query_audit(filters)` con filtros por user, action, date range.
  - `query_user_activity(user_id)` agrega events.
  - Index hit verificado via `EXPLAIN` (opcional, solo si hay tiempo).
- **Verify**: `pytest tests/unit/admin/test_audit_repository.py -v`.
- **Files**: `tests/unit/admin/test_audit_repository.py`.

---

## Fase 3b — Tests stories/ helpers (sin orquestación)

### R5.3.4 — Tests `stories/test_normalization.py`

- **Acceptance**: cubre `normalize_characters` (ex `_normalize_personajes`):
  - Lista de strings → list[str] limpia.
  - Lista con dicts `{"name": "X"}` → extrae name.
  - Mixto strings + dicts → maneja ambos.
  - Lista vacía → `[]`.
  - Duplicados → dedupe preservando orden.
  - None → `[]` o raise (verificar contrato actual).
- **Verify**: `pytest tests/unit/stories/test_normalization.py -v` 6 tests verdes; cobertura `normalization.py` 100%.
- **Files**: `tests/unit/stories/__init__.py`, `tests/unit/stories/test_normalization.py`.

### R5.3.5 — Tests `stories/test_ranking.py`

- **Acceptance**: cubre `rank_candidates`:
  - 1 candidato → ese gana.
  - 3 candidatos, policy `mean` → gana el de mayor promedio.
  - 3 candidatos, policy `weighted` con pesos `{novelty: 0.5, sensicality: 0.3, pragmaticality: 0.2}` → cálculo correcto.
  - Tie-break entre 2 candidatos → deterministico (verificar política actual: index, hash, etc.).
  - Lista vacía → raise descriptivo.
- **Verify**: `pytest tests/unit/stories/test_ranking.py -v`.
- **Files**: `tests/unit/stories/test_ranking.py`.

### R5.3.6 — Tests `stories/test_interleaving.py`

- **Acceptance**: cubre las 5 estrategias con LLM mockeado:
  - `sequential` → orden lineal de AOIs.
  - `round_robin` → alternancia.
  - `parallel` → llamadas concurrentes (verificar via call_count del mock).
  - `random` → respeta seed para reproducibilidad.
  - `llm` → respeta orden devuelto por el mock.
- **Verify**: `pytest tests/unit/stories/test_interleaving.py -v` 5 tests.
- **Files**: `tests/unit/stories/test_interleaving.py`.

---

## Fase 3c — Tests stories/ orquestación + pairs

### R5.3.7 — Tests `stories/test_generation_service.py`

- **Acceptance**: con LLM mockeado:
  - Mode 0 happy-path: 1 candidato → persiste StoryGeneration row + StoryDocument + judge_evaluation row.
  - Mode 4 happy-path: 5 candidatos (uno por estrategia) → `comparison_payload` con 5 entries, winner por `mean`.
  - LLM rate-limit (mock raise `LLMQuotaExceededError`) → 429 al cliente, no se persiste fila.
  - LLM auth error (mock raise `LLMAuthError`) → 502 al cliente.
- **Verify**: `pytest tests/unit/stories/test_generation_service.py -v` 4 tests verdes.
- **Files**: `tests/unit/stories/test_generation_service.py`.

### R5.3.8 — Tests `stories/test_pairs.py`

- **Acceptance**:
  - `generate_evaluator_pair(preset)` crea 2 stories + 1 pair + judge_eval_a/b. `pair_type` sorteado del subset permitido.
  - `get_pair_public_view(pair_id)` devuelve story A/B sin revelar `judge_eval` antes de submit.
  - `submit_pair_evaluation(pair_id, scores)` marca `is_evaluated=true`, crea `pair_evaluations` row.
  - Submit duplicado → 409 (unique constraint).
- **Verify**: `pytest tests/unit/stories/test_pairs.py -v`.
- **Files**: `tests/unit/stories/test_pairs.py`.

---

## Fase 4 — Schemas split por endpoint

### R5.4.1 — Auditar usos de fields de `StoryRequest`

- **Acceptance**: `docs/specs/2026-05-17-pr5-tests-schemas/notas.md` lista cada field de `StoryRequest` con count de hits en `frontend/src/`, `src/`, `experiments/`, `scripts/`. Identificar candidatos a borrar (0 hits fuera de la definición).
- **Verify**: lista validada con grep manual; al menos 1 field con 0 hits identificado.
- **Files**: `docs/specs/2026-05-17-pr5-tests-schemas/notas.md`.

### R5.4.2 — Crear `src/domains/stories/schemas.py`

- **Skills**: pydantic
- **Acceptance**:
  - `StoryGenerationRequest` (POST `/api/story` body) con solo los fields usados, validators heredados.
  - `StoryGenerationResponse` (response shape).
  - `StoryGenerationParams` (frozen dataclass interno post-validación).
  - Función `params_from_request(req: StoryGenerationRequest) -> StoryGenerationParams`.
- **Verify**: `pytest tests/unit/stories/ -v` sigue verde; `cd frontend && npx tsc --noEmit` sin errores.
- **Files**: `src/domains/stories/schemas.py` (nuevo), `src/api/routers/story.py` (re-tipado), `src/domains/stories/services/story/generation_service.py` (recibe `StoryGenerationParams`).

### R5.4.3 — Crear `src/domains/evaluation/schemas.py`

- **Skills**: pydantic
- **Acceptance**: `PairEvaluationRequest`, `PairEvaluationResponse` con field validators para scores.
- **Verify**: `pytest tests/unit/stories/test_pairs.py -v` verde; smoke `01-pair-type-gate.sh` verde.
- **Files**: `src/domains/evaluation/schemas.py` (nuevo), `src/api/routers/evaluator_public.py` (re-tipado).

### R5.4.4 — Crear `src/domains/auth/schemas.py`

- **Skills**: pydantic
- **Acceptance**: `RegisterRequest` (email + password ≥8), `LoginRequest`, `UserMe` (response /api/me).
- **Verify**: `pytest tests/unit/auth/ -v` verde; smoke `01-roles.sh` verde.
- **Files**: `src/domains/auth/schemas.py` (nuevo), `src/api/routers/auth.py` (re-tipado), `src/api/routers/me.py` (re-tipado).

### R5.4.5 — Cleanup conservador de `StoryRequest` legacy

- **Acceptance**: borrar solo fields con 0 hits identificados en R5.4.1. Documentar cuáles se borraron y por qué en commit message.
- **Verify**: full smoke battery (4 scripts) verde; `pytest tests/unit/ -v` verde; FE arranca y `npx tsc --noEmit` limpio.
- **Files**: `src/story_engine/schemas.py`, `src/api/global_schemas.py` (eventualmente).

---

## Fase 5 — mypy canarios

### R5.5.1 — `mypy src/core` strict → 0 errores

- **Skills**: python-type-safety
- **Acceptance**: `docker compose exec web mypy --config-file mypy.ini src/core` devuelve 0 errores. Probables fixes: anotaciones faltantes en `config.py` validators, return types explícitos en `errors.py`, `logging.py` con `Logger` type.
- **Verify**: `docker compose exec web mypy --config-file mypy.ini src/core` exit code 0.
- **Files**: `src/core/config.py`, `src/core/errors.py`, `src/core/logging.py`, `src/core/db/*.py`.

### R5.5.2 — `mypy src/domains/auth` strict → 0 errores

- **Skills**: python-type-safety
- **Acceptance**: `docker compose exec web mypy --config-file mypy.ini src/domains/auth` devuelve 0 errores. Probables fixes: tipos en repository methods, `Session` correctamente importado, `Optional[X]` → `X | None`.
- **Verify**: `docker compose exec web mypy --config-file mypy.ini src/domains/auth` exit code 0.
- **Files**: `src/domains/auth/services/auth_service.py`, `src/domains/auth/repositories/*.py`, `src/domains/auth/schemas.py`.

---

## Fase 6 — Verificación final + docs + cerrar PR

### R5.6.1 — Actualizar CLAUDE.md con sección Testing

- **Acceptance**: nueva sección "Testing" en CLAUDE.md explica:
  - Cómo correr tests: `docker compose exec web pytest tests/unit/ -v`.
  - Qué es testcontainers + por qué (DB ephemeral, no toca tesis_db).
  - Cómo correr mypy: `docker compose exec web mypy src/core src/domains/auth`.
  - Convención: nuevos tests viven en `tests/unit/<domain>/`.
  - Marker `slow` se excluye por default.
- **Verify**: leer CLAUDE.md; los comandos copiados al terminal funcionan.
- **Files**: `CLAUDE.md`.

### R5.6.2 — Full smoke battery + cobertura

- **Acceptance**:
  - `pytest tests/unit/ -v --cov=src --cov-report=term-missing` → ≥80% en módulos tocados; 0 tests rojos.
  - 4 smokes bash verdes (`admin-roles`, `pair-type-gate`, `trusted-host`, `rate-limit`).
  - `npx tsc --noEmit` verde en frontend.
  - `mypy src/core src/domains/auth` 0 errores.
  - `docker compose up --build` arranca limpio en <30s.
  - Manual: 1 generación modo 4 desde `/requerimiento` + 1 par desde `/evaluator` → verificar DB.
- **Verify**: ejecutar todo el checklist arriba; documentar resultados en commit message del último commit.
- **Files**: ninguno (verificación pura).

### R5.6.3 — Abrir PR 5 con descripción completa

- **Acceptance**: PR creado con body que incluye:
  - Resumen del scope (tests + schemas + mypy canarios).
  - Tabla de archivos nuevos por dominio.
  - Comandos de verificación copy-pasteable.
  - Cobertura final por módulo.
  - Heads-up de carry-over (mypy strict en otros módulos, tests Mode 4 edge cases, etc.).
- **Verify**: PR abierto con descripción completa; smokes corren verde en CI (si hay).
- **Files**: ninguno (acción de GitHub).

---

## Total tasks: 23

- Fase 1: 5 tasks (~3h)
- Fase 2: 7 tasks (~5h)
- Fase 3: 5 tasks (~4h)
- Fase 4: 5 tasks (~3h)
- Fase 5: 2 tasks (~2h)
- Fase 6: 3 tasks (~1h)

Total estimado: **~18h** (alineado con plan).

# Spec: PR 5 — Tests unitarios + schemas Create/Update/Response + canarios mypy

## Objetivo

Cerrar el chain del refactor backend (PRs 1-4) con la **red de seguridad** que hoy no tiene: tests unitarios por dominio, schemas Pydantic separados por endpoint y `mypy --strict` activado en zonas chicas como canario. Outcome: poder hacer refactors futuros sobre `src/` con confianza de que un cambio no rompe un flujo crítico, y un contrato HTTP claro endpoint-por-endpoint.

### Por qué ahora

- PRs 1-4 cambiaron la estructura completa del backend sin tests automatizados — el único safety-net es smoke bash + e2e manual. Sirvió para los moves mecánicos, pero **no escala** para los cambios funcionales que vienen (Protocol Mode + DI LLM, PR 5+).
- `StoryRequest` tiene 25 fields opcionales donde la mitad solo aplican a algunos modos y la otra mitad a algunos flujos. Cualquier feature que toque generación arranca con "¿qué fields aplican acá?". Separar por endpoint resuelve eso.
- `mypy --strict` en todo `src/` sería un día perdido peleando con `Any`. Empezar en módulos chicos (~300 LOC, sin lógica compleja) deja el sistema instrumentado para expansión gradual.

## Supuestos confirmados

1. ✅ **Test DB**: Postgres via `testcontainers` (contenedor efímero por sesión pytest, totalmente separado de `tesis_db` de dev). Cumple `feedback_db_safety` — la DB local no se toca.
2. ✅ **Mock LLM**: fixture global `mock_llm_client` con respuestas canned en `tests/unit/conftest.py`.
3. ✅ **Schemas split**: por endpoint (un schema distinto para cada router operation; siguiendo skill `pydantic`).
4. ✅ **Cleanup de fields muertos**: conservador. Grep en FE + backend + experiments + scripts; solo borro si **0 hits**. 1 hit (aunque sea comentario) → lo dejo.

## Stack

- `pytest >= 8` + `pytest-asyncio` + `pytest-cov` (testing)
- `testcontainers[postgres] >= 4` (DB ephemeral)
- `httpx` (cliente async para TestClient de FastAPI; ya viene transitivamente de FastAPI)
- `mypy >= 1.10` (type checker, modo --strict en zonas canario)

Todo agregado a `requirements-dev.txt` (nuevo). `requirements.txt` queda intocado (no se carga en runtime).

## Comandos

```bash
# Tests
docker compose exec web pytest tests/unit/ -v
docker compose exec web pytest tests/unit/auth/ -v                     # solo un dominio
docker compose exec web pytest tests/unit/ --cov=src --cov-report=term-missing
docker compose exec web pytest tests/unit/ -m "not slow"               # excluye marker slow

# mypy canario (solo módulos canario)
docker compose exec web mypy src/core src/domains/auth

# Lint (sin cambios)
docker compose exec web ruff check .
docker compose exec web ruff format .
```

testcontainers necesita docker daemon — ya lo tenés corriendo via docker compose.

## Estructura del proyecto

```
tests/
  unit/
    conftest.py                     # fixtures globales: db_session, client, mock_llm_client, user_factory
    auth/
      test_register.py              # email único, argon2, super-admin bootstrap
      test_login.py                 # credenciales OK / 401, session cookie
      test_admin_roles.py           # last-admin / super-admin protection
    stories/
      test_normalization.py         # _normalize_personajes con edge cases
      test_ranking.py               # rank_candidates mean / weighted / tie-break
      test_interleaving.py          # 5 estrategias con LLM mockeado
      test_generation_service.py    # orquestación end-to-end con mocks
      test_pairs.py                 # generate_evaluator_pair + submit
    evaluation/
      test_judge_dimensions.py      # validación scores [1,10], claves requeridas
      test_judge_payload_parsing.py # parseo del JSON del juez (casos malformados)
    admin/
      test_metrics_repository.py    # overview / timeseries / breakdown con seed
      test_users_repository.py      # CRUD + role transitions
      test_audit_repository.py      # query con filtros
    llm/
      test_factory.py               # provider resolution + aliases + defaults
    story_engine/
      test_modes_registry.py        # get_modes() devuelve 5 entries shape correcto
      test_aois_registry.py         # list_of_aoi() shape

requirements-dev.txt                # nuevo: pytest, testcontainers, mypy
pytest.ini                          # nuevo: testpaths, markers, coverage config
mypy.ini                            # nuevo: --strict solo en src/core + src/domains/auth
```

**Schemas separados por endpoint** (cambios en archivos existentes):

```
src/api/global_schemas.py           # adelgaza: StoryRequest se splittea
src/domains/stories/schemas.py      # nuevo: StoryGenerationRequest, StoryGenerationResponse,
                                    #         StoryGenerationParams (internal, post-validación)
src/domains/evaluation/schemas.py   # nuevo: PairEvaluationRequest, PairEvaluationResponse
src/domains/auth/schemas.py         # nuevo: RegisterRequest, LoginRequest, UserMe
```

(Los routers actualizan sus type hints; el contenido funcional no cambia.)

## Estilo de código

```python
# tests/unit/auth/test_register.py
from typing import TYPE_CHECKING

import pytest

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session


async def test_register_creates_user_with_argon2_hash(
    client: "AsyncClient",
    db_session: "Session",
) -> None:
    response = await client.post(
        "/api/auth/register",
        json={"email": "nuevo@example.com", "password": "Lucho2026"},
    )

    assert response.status_code == 201
    user = db_session.execute(
        select(User).where(User.email == "nuevo@example.com")
    ).scalar_one()
    assert user.password_hash.startswith("$argon2")
    assert user.is_admin is False


async def test_register_rejects_duplicate_email(
    client: "AsyncClient",
    user_factory,
) -> None:
    user_factory(email="ya@example.com")
    response = await client.post(
        "/api/auth/register",
        json={"email": "ya@example.com", "password": "Lucho2026"},
    )
    assert response.status_code == 409
    assert "ya está registrado" in response.json()["detail"]
```

Convenciones:

- Tests async porque la app es async; fixtures async-compatible vía `pytest-asyncio` con `mode=auto`.
- Nombres `test_<acción>_<expectativa>` (snake_case, descriptivos).
- 1 assert por concepto — múltiples asserts está OK si verifican facets de una misma observación.
- Type hints siempre en fixtures + tests (compatible con mypy strict si algún día se expande).
- No mockear `db_session` — usar la DB real ephemeral. Sí mockear `mock_llm_client` (caro + flaky por la red).
- Setup vía fixtures, no en `setUp` methods (pytest no usa clases para tests salvo necesidad).

## Estrategia de testing

- **Niveles**: solo unit tests en PR 5. Smokes bash existentes + Playwright e2e siguen siendo la capa de integración / e2e.
- **DB**: Postgres 16 ephemeral via testcontainers, scope `session`. Cada test corre dentro de una `SAVEPOINT` que se rollback al final → cero contaminación cruzada, performance OK.
- **Migrations**: en el setup de la sesión, ejecutar `alembic upgrade head` contra el contenedor ephemeral.
- **Cobertura objetivo**: ≥80% en módulos tocados (ver lista de archivos en estructura). No exigir cobertura global — algunos módulos (`src/domains/stories/services/story_disk.py`, `story_pdf.py`) son I/O puro que se cubre con e2e.
- **Marker `slow`**: tests que tardan >1s (testcontainers boot, integración judge end-to-end). `pytest -m "not slow"` para iteración local rápida.

### Mock LLM — patrón

```python
# tests/unit/conftest.py
@pytest.fixture
def mock_llm_client(monkeypatch):
    """Fixture global: stub determinístico del LLM."""
    canned = {
        "openai:gpt-5.4-mini": {"text": "Era una vez...", "usage": {"prompt_tokens": 100, "completion_tokens": 200}},
        "google:gemini-3-flash-preview": {"scores": {"sensicality": 8, "novelty": 7, ...}},
    }

    class FakeClient:
        def __init__(self, model_name): self.model_name = model_name
        def chat_completion(self, *args, **kwargs):
            return canned[self.model_name]

    monkeypatch.setattr("src.llm.factory.get_client", lambda m: FakeClient(m))
    return FakeClient
```

Tests que necesiten respuestas específicas overridean `canned` antes de invocar el SUT.

## Schemas Create/Update/Response por endpoint — detalle

### `src/domains/stories/schemas.py` (nuevo)

```python
class StoryGenerationRequest(BaseModel):
    """POST /api/story — body recibido del FE."""
    plot: str = Field(..., min_length=5)
    story_title: str | None = Field(default=None, max_length=200)
    genre: str | None = None
    arc: str | None = None
    characters: list[str] = Field(default_factory=list)
    mode: str | None = None
    model: str | None = None
    judge_model: str | None = None
    temperature: float | None = Field(default=None, ge=0, le=2)
    max_tokens: int | None = Field(default=None, gt=0)
    num_candidates: int = Field(default=1, ge=1)
    interleaving_strategy: str | None = None
    selection_policies: list[str] | None = None
    weighted_policy_weights: dict[str, float] | None = None
    character_descriptions: list[CharacterDescriptionSchema] | None = None
    character_attributes: list[CharacterWithAttributesSchema] | None = None
    aois: list[str] | None = None
    generation_method: str | None = None  # para Modo 2
    source: Literal["requerimiento", "evaluadores", "evaluator_public"] | None = None
    experiment_id: str | None = None

    # validators heredados de StoryRequest


class StoryGenerationResponse(BaseModel):
    """POST /api/story — body devuelto al FE."""
    run_id: str
    story_text: str
    story_generation_id: str
    mode_id: str
    model: str
    judge_evaluation: dict | None = None
    comparison_payload: dict | None = None       # mode 4 only
    persisted_to_disk: bool


# Internal — lo que el StoryGenerationService recibe post-validación.
@dataclass(frozen=True)
class StoryGenerationParams:
    plot: str
    genre: str | None
    arc: str | None
    characters: list[str]
    mode: str
    model: str
    # ...
```

`StoryGenerationParams` (dataclass interno) reemplaza el `StoryRequest` passed-through actual; el converter `from_request()` vive en `schemas.py`.

### `src/domains/evaluation/schemas.py` (nuevo)

```python
class PairEvaluationRequest(BaseModel):
    """POST /api/public/pairs/{pair_id}/evaluations — rúbrica humana."""
    scores_a: dict[str, int]    # 5 dimensiones [1,10]
    scores_b: dict[str, int]
    client_fingerprint: str | None = None


class PairEvaluationResponse(BaseModel):
    """201 — confirmación + judge eval para revelar al final del par."""
    pair_id: str
    submitted_at: datetime
    judge_eval_a: dict | None = None
    judge_eval_b: dict | None = None
```

### `src/domains/auth/schemas.py` (nuevo)

```python
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserMe(BaseModel):
    id: str
    email: EmailStr
    is_admin: bool
```

### Cleanup conservador en `StoryRequest` (legacy)

Auditar con grep en `frontend/src/`, `src/`, `experiments/`, `scripts/`:

- `aoi_names` (similar a `aois` — posiblemente duplicado)
- `strategy` (similar a `interleaving_strategy`)
- Cualquier otro field con 0 hits fuera de la definición.

Si tiene **0 hits** afuera del schema → borrar. Si **≥1 hit** → dejar y documentar `# TODO PR 6: verificar uso`. Aplica a `StoryRequest` (legacy en `src/story_engine/schemas.py`) que se mantiene para callers no migrados.

## mypy canarios — `mypy.ini`

```ini
[mypy]
python_version = 3.11
ignore_missing_imports = True
namespace_packages = True
explicit_package_bases = True

# Modo lax para todo el repo (no-op, evita CI rojo masivo)
strict = False

# Canarios: --strict aplicado por módulo
[mypy-src.core.*]
strict = True
disallow_untyped_defs = True
disallow_any_explicit = True
warn_return_any = True

[mypy-src.domains.auth.*]
strict = True
disallow_untyped_defs = True
disallow_any_explicit = True
warn_return_any = True
```

Iteración: corro `mypy src/core src/domains/auth` localmente, arreglo los errores que aparezcan (esperables: anotaciones faltantes en algunas funciones, `Any` implícitos). Target: 0 errores antes de mergear.

CI: si hay GitHub Actions, agregar step. Si no, lo dejo documentado en CLAUDE.md como pre-commit recomendado.

## Límites

- **Siempre**:
  - Tests verdes (`pytest tests/unit/`) + `mypy src/core src/domains/auth` 0 errores antes de cada commit grande.
  - Mock del LLM en todos los tests — nunca hit a la API real (lento + cuesta plata + flaky).
  - DB ephemeral via testcontainers — la DB local `tesis_db` no se toca (memoria `feedback_db_safety`).
  - Type hints en todos los tests + fixtures (consistente con disciplina mypy).
- **Preguntar primero**:
  - Si algún test necesita data fixture compleja (ej. seed de 50 stories) → preguntar si vale la pena o se simplifica.
  - Si cleanup de un field "muerto" tiene ≥1 hit ambiguo (comentario que lo menciona) → preguntar antes de borrar.
  - Si testcontainers funciona mal en Windows host (timing, permisos), preguntar antes de fallback a SQLite.
- **Nunca**:
  - Tirar `tesis_db` ni correr migrations destructivas contra ella.
  - Tests que dependan de red (LLM, internet, services externos no mockeados).
  - Borrar fields de `StoryRequest` con hits sin documentar el motivo.
  - Mergear con tests rojos o mypy con errores en módulos canario.
  - Habilitar mypy strict en módulos fuera de los 2 canarios (`src/core` + `src/domains/auth`).

## Criterios de éxito

- [ ] `pytest tests/unit/ -v` corre verde con ≥80% cobertura en módulos tocados.
- [ ] `mypy src/core src/domains/auth --strict` devuelve 0 errores.
- [ ] Schemas Create/Update/Response separados por endpoint en `stories`, `evaluation`, `auth`. Routers actualizados con los type hints nuevos.
- [ ] `StoryRequest` (legacy) reducido conservadoramente (solo fields con 0 hits eliminados).
- [ ] Smokes existentes (`scripts/test-admin-roles/`, `scripts/test-hardening/`) siguen verdes.
- [ ] Spec, plan, tasks commiteados junto al código en `docs/specs/2026-05-17-pr5-tests-schemas/`.
- [ ] CLAUDE.md actualizado con sección "Testing": cómo correr `pytest`, qué es testcontainers, dónde viven los tests.
- [ ] PR description completa: tabla de archivos nuevos + comandos de verificación + carry-over (qué módulos faltan para mypy strict).

## Preguntas abiertas

Ninguna por ahora. Las 4 decisiones críticas (DB test, mock LLM, schemas split, cleanup) fueron confirmadas antes del SPECIFY. Si surgen durante PLAN o IMPLEMENT, se levantan acá.

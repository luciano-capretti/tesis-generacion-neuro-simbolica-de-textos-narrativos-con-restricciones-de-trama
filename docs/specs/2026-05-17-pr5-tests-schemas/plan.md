# Plan: PR 5 — Tests unitarios + schemas + mypy canarios

Ver [`./spec.md`](./spec.md) para objetivo y decisiones de diseño confirmadas.

## Componentes y dependencias

```
┌─────────────────────────────────────────────────────────────┐
│ Fase 1: Infra de testing                                    │
│   requirements-dev.txt, pytest.ini, mypy.ini,               │
│   tests/unit/conftest.py (db_session, client, mock_llm)     │
│   → habilita TODO lo demás. Ningún test corre sin esto.     │
└─────────────────────────────────────────────────────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        ▼                 ▼                 ▼
┌──────────────┐ ┌──────────────┐ ┌──────────────────┐
│ Fase 2a:     │ │ Fase 2b:     │ │ Fase 2c:         │
│ Tests llm/   │ │ Tests        │ │ Tests            │
│ + story_eng/ │ │ evaluation/  │ │ auth/            │
│ (sin DB,     │ │ (sin DB,     │ │ (DB + client,    │
│  fáciles)    │ │  parseo)     │ │  base sólida)    │
└──────────────┘ └──────────────┘ └──────────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        ▼                 ▼                 ▼
┌──────────────┐ ┌──────────────┐ ┌──────────────────┐
│ Fase 3a:     │ │ Fase 3b:     │ │ Fase 3c:         │
│ Tests        │ │ Tests        │ │ Tests stories/   │
│ admin/       │ │ stories/     │ │ generation_svc   │
│ (DB seed)    │ │ helpers      │ │ (orquestación)   │
│              │ │ (norm, rank, │ │                  │
│              │ │  interleav)  │ │                  │
└──────────────┘ └──────────────┘ └──────────────────┘
                          │
        ┌─────────────────┴─────────────────┐
        ▼                                   ▼
┌──────────────────────┐         ┌──────────────────────┐
│ Fase 4: Schemas      │         │ Fase 5: mypy canarios│
│ split por endpoint   │         │ src/core +           │
│ (puede romper FE     │         │ src/domains/auth     │
│  → cuidado al tocar) │         │ → 0 errores          │
└──────────────────────┘         └──────────────────────┘
                          │
                          ▼
                ┌──────────────────────┐
                │ Fase 6: Smokes +     │
                │ CLAUDE.md +          │
                │ cerrar PR            │
                └──────────────────────┘
```

## Orden de implementación

**Fase 1 antes que todo lo demás** (sin infra no corre ni un test).
**Fase 2 (a/b/c) en paralelo posible** — tests sin acoplamiento entre sí.
**Fase 3 (a/b/c) en paralelo posible** — pero después de Fase 2 porque comparten fixtures.
**Fase 4 y 5 después de tener tests** — los tests son el safety net que detecta si rompo algo al splittear schemas o al meter mypy.
**Fase 6 al final** — verificación holística.

### Por qué este orden

- **Llm + story_engine + evaluation primero** (Fase 2): no necesitan DB, son funciones puras o casi puras. Salir verde acá valida que la infra de pytest + ruff + mypy funciona, y deja patrones establecidos antes de meterse con DB.
- **Auth segundo en Fase 2** porque es el primer dominio que necesita DB real (registro / sesión) — sirve para validar que `db_session` fixture + testcontainers + `client` funcionan end-to-end. Si esto pincha, no avanzo hasta arreglarlo.
- **Admin + stories después** (Fase 3): construyen sobre la fixture `user_factory` que se establece en auth. Stories es lo más complejo (mocks de LLM en cascada), conviene tenerlo último entre los tests.
- **Schemas split después de tener tests** (Fase 4): si splitteo schemas sin tests, no tengo cómo verificar que no rompí un router. Con tests verdes en `stories/` puedo refactorear el contrato con confianza.
- **mypy último** (Fase 5): los errores de mypy son fáciles de arreglar mecánicamente; meterlo al final evita pelearme con tipos mientras todavía estoy diseñando los tests.

## Riesgos y mitigaciones

| # | Riesgo | Probabilidad | Mitigación |
|---|---|---|---|
| 1 | **testcontainers en Windows** falla por timing / permisos de docker socket | Media | Fallback inmediato: SQLite + skip de tests que usen JSONB. Documentar el skip en `pytest.ini` markers. **No** invertir >30 min peleando — bajar a fallback rápido. |
| 2 | **Migrations Alembic** rompen contra DB ephemeral (paths absolutos, env vars) | Baja | `alembic upgrade head` se ejecuta en `conftest.py` con `DATABASE_URL` overrideada al puerto del testcontainer. Verificar early en Fase 1. |
| 3 | **Fixture `mock_llm_client`** no captura todas las llamadas (provider resolution implementado en 3 lugares pre-refactor) | Media | Mockear `src.llm.factory.get_client` que es el único entry point post-PR 2. Si algún call site lo bypassea, lo detecto al correr el test (raise descriptivo desde el mock). |
| 4 | **Splittear `StoryRequest` rompe el FE** porque renombro un field accidentalmente | Media | Grep en `frontend/src/` antes de borrar/renombrar **cualquier** field. Los nuevos schemas mantienen field names idénticos a `StoryRequest` actual (solo eliminan fields no usados). |
| 5 | **mypy strict** explota con cientos de errores en `src/core` porque hay `Any` heredados | Baja-Media | Si pasa de ~20 errores no triviales, reduzco scope: solo `src/core/errors.py` + `src/core/config.py` (sin db/ ni schemas/). Documentar como carry-over en PR description. |
| 6 | **Cobertura ≥80%** difícil en módulos con I/O puro (`story_disk.py`, `story_pdf.py`) | Alta | Excluir esos módulos del threshold de cobertura via `[tool.coverage.run] omit`. Documentar que están cubiertos por e2e. |
| 7 | **Test suite muy lenta** (>30s) por testcontainers cold start + cascada de mocks | Baja | Scope `session` para `db_session` (1 boot por sesión); transaction rollback per-test es ~0ms. Si pasa de 30s, marcar tests integration como `@pytest.mark.slow` y excluir por default. |
| 8 | **Romper smokes existentes** al splittear schemas (`scripts/test-admin-roles/`) | Baja | Después de Fase 4, correr toda la batería de smokes. Si rompe alguno, revertir el cambio del schema que afecta y ajustar el router. |

## Verificación entre fases

| Fase | Verificación obligatoria antes de avanzar |
|---|---|
| Fase 1 | `docker compose exec web pytest tests/unit/conftest.py --collect-only` lista sin errores. `docker compose exec web pytest tests/unit/` con un test dummy verde. |
| Fase 2 | `pytest tests/unit/llm tests/unit/story_engine tests/unit/evaluation tests/unit/auth -v` todos verdes. Cobertura local ≥70% en esos módulos. |
| Fase 3 | `pytest tests/unit/admin tests/unit/stories -v` todos verdes. Cobertura local ≥80% en esos módulos. |
| Fase 4 | `pytest tests/unit/ -v` todos verdes (tests no deberían romperse al splittear schemas). `cd frontend && npx tsc --noEmit` sin errores. Smoke `scripts/test-admin-roles/01-roles.sh` y `scripts/test-hardening/01-pair-type-gate.sh` verdes. |
| Fase 5 | `mypy src/core src/domains/auth` con 0 errores. |
| Fase 6 | Full smoke battery (4 scripts) + `pytest tests/unit/ -v --cov=src` ≥80% en módulos tocados + `docker compose up --build` arranca limpio + e2e manual (1 generación modo 4 + 1 par evaluator). |

## Decisiones de diseño concretas (más allá del spec)

### D1 — Scope de la fixture `db_session`

**Decisión**: scope `session` para el contenedor + migrations, scope `function` con SAVEPOINT rollback para la `Session` SQLAlchemy.

```python
@pytest.fixture(scope="session")
def postgres_container():
    """Boot ephemeral Postgres + alembic upgrade head. ~3s, una vez por sesión."""
    with PostgresContainer("postgres:16-alpine") as pg:
        os.environ["DATABASE_URL"] = pg.get_connection_url()
        from alembic.config import Config
        from alembic import command
        cfg = Config("alembic.ini")
        cfg.set_main_option("sqlalchemy.url", pg.get_connection_url())
        command.upgrade(cfg, "head")
        yield pg

@pytest.fixture(scope="function")
def db_session(postgres_container):
    """Una sesión por test con SAVEPOINT rollback."""
    engine = create_engine(os.environ["DATABASE_URL"])
    conn = engine.connect()
    trans = conn.begin()
    Session = sessionmaker(bind=conn)
    session = Session()
    yield session
    session.close()
    trans.rollback()
    conn.close()
```

Pro: cada test ve DB limpia. Con: tests no pueden compartir state explícitamente — bueno para aislamiento.

### D2 — Cliente HTTP de tests

**Decisión**: `httpx.AsyncClient` con `app=app` (no via TCP), porque la app es async-first. Más rápido que `TestClient` sync.

```python
@pytest.fixture
async def client(db_session):
    app = create_app()
    app.dependency_overrides[get_db] = lambda: db_session
    async with AsyncClient(app=app, base_url="http://test") as ac:
        yield ac
```

### D3 — `user_factory` fixture

**Decisión**: factory function que crea + commitea via `db_session`, con defaults razonables:

```python
@pytest.fixture
def user_factory(db_session):
    def _create(email=None, password="Test1234!", is_admin=False, is_super=False):
        email = email or f"user-{uuid4()}@example.com"
        user = User(email=email, password_hash=hash_password(password), is_admin=is_admin)
        db_session.add(user)
        db_session.flush()
        return user
    return _create
```

### D4 — Tests del Mode 4 — cuánto profundizar

Mode 4 con interleaving comparison llama al LLM **N veces** (1 por estrategia). El mock canned tiene que devolver respuestas distinguibles para que `rank_candidates` tenga algo que rankear.

**Decisión**: 1 test happy-path con 5 candidatos canned (uno por estrategia, scores artificiales) verifica que:
- Se llama al LLM 5 veces (una por estrategia).
- `comparison_payload` tiene 5 entries.
- Winner por `mean` es el de mayor score promedio.
Tests edge (ej. 1 candidato falla) en PR follow-up.

### D5 — Cómo correr mypy en Docker

**Decisión**: agregar mypy a `requirements-dev.txt`, no a `requirements.txt`. Correr via `docker compose exec web mypy ...` (mismo patrón que ruff). Documentar en CLAUDE.md.

## Skills obligatorias a invocar

- **pytest** (si existe en `.claude/skills/`): patrones de fixtures, markers, parametrize.
- **pydantic**: para los schemas split por endpoint.
- **python-type-safety**: para mypy canarios.
- **python-code-style** (ruff): aplicar antes de commit.
- **simplify**: antes de cerrar Fase 6, revisar si hay duplicación entre tests.
- **spec-driven-development** (ya invocada): mantener spec.md vivo si surgen cambios.

## Tamaño estimado por fase

| Fase | LOC ± | Tiempo aprox |
|---|---|---|
| 1: Infra testing | +150 | 2-3h |
| 2: Tests llm/story_engine/evaluation/auth | +250 | 3-4h |
| 3: Tests admin/stories | +250 | 3-4h |
| 4: Schemas split + cleanup | +100 / -100 | 2-3h |
| 5: mypy canarios | +50 / -20 | 1-2h |
| 6: Smokes + docs + PR | +50 | 1h |
| **Total** | **~+850 / -120** | **~12-17h** |

Cabe en 2 días de trabajo focused, 3 días si surgen problemas con testcontainers en Windows.

## Carry-over (no en este PR)

- Tests Playwright e2e adicionales (los actuales se mantienen como están).
- `mypy --strict` en `src/llm/`, `src/domains/admin/`, `src/domains/stories/` (expansión gradual post-PR 5).
- Tests de integración con Postgres real para `story_disk.py` / `story_pdf.py` (I/O).
- Protocol Mode + DI puro del LLM client (R4.13.b original, deferred a PR 6).
- Schemas Create/Update/Response del admin domain (PR 5 cubre auth/stories/evaluation; admin queda con el patrón actual).

## Acción inmediata al aprobar plan

1. Pasar a fase TASKS → generar `tasks.md` con lista accionable (cada task con Acceptance + Verify + Files).
2. Confirmar con el usuario que el orden de fases tiene sentido y no hay conflictos con su agenda (no congelar features mientras se trabaja en PR 5 — es agregar, no romper).
3. Empezar Fase 1.

"""Fixtures globales para tests unit.

Patron clave (ver `docs/specs/2026-05-17-pr5-tests-schemas/notas.md` N1):
- `test_database_url` (scope=session): crea una database aislada
  `tesis_test_<uuid>` en el postgres del docker compose, corre
  `alembic upgrade head`, dropea al final. La database `tesis` (con los
  cuentos del user) **nunca se toca**.
- `db_session` (scope=function): cada test arranca con todas las tablas
  de dominio TRUNCATE-eadas (preservando alembic_version). Patron simple
  y predecible (ver N3 en notas.md para el rationale del pivot desde
  SAVEPOINT).
- `client` (scope=function): `httpx.AsyncClient` con `get_db` overrideado
  para usar la session del test.
- `mock_llm_client` (scope=function): monkeypatchea `src.llm.get_client`
  con respuestas canned por modelo. Tests overridean el dict antes de
  invocar el SUT.
- `user_factory` / `admin_factory`: crean rows User con argon2 real para
  ejercitar el flujo completo de auth.
"""

from __future__ import annotations

import os
from collections.abc import AsyncGenerator, Generator
from typing import Any
from urllib.parse import urlparse, urlunparse
from uuid import uuid4

import psycopg
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

# ─── 1. Database ephemeral dentro del postgres existente ─────────────


def _base_url() -> str:
    """URL base al cluster postgres (toma de DATABASE_URL del compose)."""
    return os.environ.get(
        "DATABASE_URL",
        "postgresql+psycopg://tesis:tesis@db:5432/tesis",
    )


def _swap_db_name(url: str, new_db: str) -> str:
    """Reemplaza el nombre de DB en una URL SQLAlchemy / libpq."""
    # Strip el +driver para que urlparse no se confunda.
    cleaned = url.replace("postgresql+psycopg://", "postgresql://")
    parsed = urlparse(cleaned)
    return urlunparse(parsed._replace(path=f"/{new_db}"))


@pytest.fixture(scope="session")
def test_database_url() -> Generator[str, None, None]:
    """Crea `tesis_test_<uuid>` en el cluster postgres del compose.

    Override `DATABASE_URL` ANTES de importar cualquier modulo de la app
    para que el engine modulo-level (`src.core.db.session`) bindee a la
    DB nueva y no a `tesis` (la de dev con cuentos del user).
    """
    db_name = f"tesis_test_{uuid4().hex[:12]}"
    base_url = _base_url()
    admin_libpq_url = _swap_db_name(base_url, "postgres")

    # CREATE DATABASE requiere autocommit + conexion fuera de transaccion.
    with psycopg.connect(admin_libpq_url, autocommit=True) as conn, conn.cursor() as cur:
        cur.execute(f'CREATE DATABASE "{db_name}"')

    test_url = _swap_db_name(base_url, db_name).replace("postgresql://", "postgresql+psycopg://")
    os.environ["DATABASE_URL"] = test_url

    # Migrations contra la DB nueva.
    from alembic.config import Config

    from alembic import command

    cfg = Config("alembic.ini")
    cfg.set_main_option("sqlalchemy.url", test_url)
    command.upgrade(cfg, "head")

    yield test_url

    # Teardown: cerrar conexiones activas y dropear.
    with psycopg.connect(admin_libpq_url, autocommit=True) as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = %s AND pid <> pg_backend_pid()",
            (db_name,),
        )
        cur.execute(f'DROP DATABASE IF EXISTS "{db_name}"')


@pytest.fixture(scope="session")
def engine(test_database_url: str) -> Engine:
    """Engine compartido por toda la sesion (1 conexion pool)."""
    return create_engine(test_database_url, pool_pre_ping=True, echo=False)


# ─── 2. Sesion SQLAlchemy con TRUNCATE al inicio (aislamiento simple) ─


def _truncate_all_tables(session: Session) -> None:
    """TRUNCATE de todas las tablas de dominio (preservando alembic_version).

    Pull dinamico de pg_tables -> auto-adapta a tablas nuevas. RESTART IDENTITY
    resetea secuencias; CASCADE elimina FKs en cascada.
    """
    tables = [
        row[0]
        for row in session.execute(
            text("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'alembic_version'")
        ).all()
    ]
    if tables:
        joined = ", ".join(f'"{t}"' for t in tables)
        session.execute(text(f"TRUNCATE TABLE {joined} RESTART IDENTITY CASCADE"))
    session.commit()


@pytest.fixture
def db_session(engine: Engine) -> Generator[Session, None, None]:
    """Una `Session` por test. TRUNCATE al inicio garantiza DB limpia.

    Patron simple y predecible: cada test arranca con todas las tablas
    de dominio vacias. El handler de la app puede commitear cuantas veces
    quiera sin romper el aislamiento. Overhead ~50-100ms/test (aceptable
    para ~30 tests = <3s de sobrecarga total).
    """
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    session = SessionLocal()
    _truncate_all_tables(session)
    yield session
    session.close()


# ─── 3. AsyncClient con get_db overrideado ───────────────────────────


@pytest_asyncio.fixture
async def client(db_session: Session) -> AsyncGenerator[AsyncClient, None]:
    """`httpx.AsyncClient` con la app real + get_db apuntando al test session."""
    from src.api.app_factory import create_app
    from src.core.db.session import get_db

    app = create_app()
    app.dependency_overrides[get_db] = lambda: db_session

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def _reset_rate_limiter() -> Generator[None, None, None]:
    """Resetea el limiter in-memory antes de cada test.

    `_dep_storage` (ver `src.api.rate_limit`) es un singleton de proceso: sin
    reset, los hits se acumulan entre tests del mismo fingerprint/IP y un test
    puede caer en 429 por culpa de otro. Aislar acá hace los tests deterministas
    ante cualquier valor de límite (p. ej. el cap de 5/minuto del evaluador)."""
    from src.api.rate_limit import _dep_storage

    _dep_storage.reset()
    yield


# ─── 4. Mock LLM client (canned por (provider, model)) ───────────────


class _FakeLLMClient:
    """Stub deterministico que devuelve respuestas canned segun el modelo."""

    def __init__(self, model_name: str, canned: dict[str, Any]) -> None:
        self.model_name = model_name
        self._canned = canned
        self.call_count = 0

    def chat_completion(self, *args: Any, **kwargs: Any) -> dict[str, Any]:
        self.call_count += 1
        if self.model_name not in self._canned:
            raise KeyError(
                f"mock_llm_client: no hay respuesta canned para '{self.model_name}'. "
                f"Agregala al fixture canned dict antes de invocar el SUT."
            )
        return self._canned[self.model_name]


@pytest.fixture
def mock_llm_client(monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    """Monkeypatchea `src.llm.factory.get_client`.

    Returns: dict mutable `canned` que los tests overridean para inyectar
    respuestas especificas por modelo.

    Uso:
        def test_x(mock_llm_client):
            mock_llm_client["gpt-5.4-mini"] = {"text": "Era una vez..."}
            ...
    """
    canned: dict[str, Any] = {}

    def _fake_get_client(model_name: str | None = None) -> _FakeLLMClient:
        return _FakeLLMClient(model_name or "default", canned)

    # `src.llm.get_client` es el unico entrypoint publico (re-export desde
    # src.llm.models). Todos los call sites del codigo de dominio pasan por
    # aca; patchear factory.* seria dead code (no existe get_client_by_model).
    monkeypatch.setattr("src.llm.get_client", _fake_get_client)
    return canned


# ─── 5. User factories ───────────────────────────────────────────────


@pytest.fixture
def user_factory(db_session: Session):
    """Factory que crea + commitea un User con argon2 real.

    Defaults: email random, password 'Test1234!', is_admin=False.
    """
    from src.core.db.models.auth_models import User
    from src.core.security.passwords import hash_password

    def _create(
        email: str | None = None,
        password: str = "Test1234!",
        is_admin: bool = False,
    ) -> User:
        email = email or f"user-{uuid4()}@example.com"
        user = User(
            email=email,
            password_hash=hash_password(password),
            is_admin=is_admin,
        )
        db_session.add(user)
        db_session.flush()
        return user

    return _create


@pytest.fixture
def admin_factory(user_factory):
    """Atajo: `user_factory(is_admin=True)`."""

    def _create(email: str | None = None, password: str = "Test1234!"):
        return user_factory(email=email, password=password, is_admin=True)

    return _create


# ─── 6. Story / generation factories ─────────────────────────────────


@pytest.fixture
def story_generation_factory(db_session: Session):
    """Factory que crea + commitea una StoryGeneration con defaults razonables.

    Permite override por kwarg. Util para tests de admin metrics / stories.
    """
    from src.core.db.models.story_models import StoryGeneration

    counter = {"n": 0}

    def _create(
        user_id: Any = None,
        mode_id: str = "0",
        generation_model: str = "gpt-5.4-mini",
        source: str | None = "requerimiento",
        story_text: str = "Era una vez un cuento de prueba.",
        is_favorite: bool = False,
        deleted_at: Any = None,
        created_at: Any = None,
    ) -> StoryGeneration:
        counter["n"] += 1
        gen = StoryGeneration(
            user_id=user_id,
            run_id=f"test-run-{uuid4().hex[:12]}-{counter['n']}",
            request_json={"plot": "trama de prueba"},
            llm_response_json={"raw": "respuesta del LLM"},
            story_text=story_text,
            mode_id=mode_id,
            generation_model=generation_model,
            source=source,
            is_favorite=is_favorite,
            deleted_at=deleted_at,
            **({"created_at": created_at} if created_at is not None else {}),
        )
        db_session.add(gen)
        db_session.flush()
        return gen

    return _create

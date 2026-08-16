"""Tests CI del round-trip de migrations (CO-10).

Defensa contra `downgrade` rotos silenciosamente. Con >40 migrations
acumuladas, el riesgo de que una sola romper el ciclo
`upgrade head -> downgrade base -> upgrade head` crece — y normalmente
nadie corre el `downgrade` hasta que hace falta en prod.

Estos tests crean una **DB efimera dedicada** (separada del fixture
session-scoped `test_database_url`) porque necesitamos arrancar desde
schema vacio y controlar el ciclo entero.
"""

from __future__ import annotations

import os
from collections.abc import Generator
from urllib.parse import urlparse, urlunparse
from uuid import uuid4

import psycopg
import pytest
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text

from alembic import command


def _base_url() -> str:
    """URL base al cluster postgres (leida de DATABASE_URL del compose).

    Hacemos failure fast: si la env var no esta seteada, levantamos en vez
    de fallback hardcodeado que llevaria a errores de DNS oscuros (`db:5432`
    no resuelve fuera del network del compose).
    """
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError(
            "DATABASE_URL no seteado. Corre los tests via "
            "docker compose -f docker-compose.yml -f docker-compose.dev.yml run "
            "--rm --entrypoint '' web pytest ..."
        )
    return url


def _swap_db_name(url: str, new_db: str) -> str:
    """Reemplaza el nombre de DB en una URL SQLAlchemy / libpq."""
    cleaned = url.replace("postgresql+psycopg://", "postgresql://")
    parsed = urlparse(cleaned)
    return urlunparse(parsed._replace(path=f"/{new_db}"))


# Tablas mas criticas del schema actual. Sirven como sanity check sobre el
# resultado de un `upgrade head` (no es exhaustivo, solo cubre las que el
# resto del codigo presupone que existen).
EXPECTED_CORE_TABLES = frozenset(
    {
        "users",
        "story_generations",
        "story_pairs",
        "judge_evaluations",
        "judge_dimension_scores",
    }
)


def _list_user_tables(engine_url: str) -> set[str]:
    """Schema fingerprint: nombres de tablas en `public` excepto `alembic_version`."""
    engine = create_engine(engine_url)
    try:
        return {t for t in inspect(engine).get_table_names() if t != "alembic_version"}
    finally:
        engine.dispose()


def _read_head_version(engine_url: str) -> str:
    """Devuelve el `version_num` actual de `alembic_version`."""
    engine = create_engine(engine_url)
    try:
        with engine.connect() as conn:
            return conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
    finally:
        engine.dispose()


@pytest.fixture
def fresh_alembic_db() -> Generator[tuple[Config, str], None, None]:
    """Crea una DB efimera limpia (sin `upgrade head` aplicado).

    A diferencia de `test_database_url` (session-scoped, ya migrada),
    aca devolvemos la config Alembic + URL ANTES de cualquier upgrade
    para que el test maneje el ciclo de migrations.
    """
    db_name = f"tesis_migrations_{uuid4().hex[:10]}"
    base_url = _base_url()
    admin_url = _swap_db_name(base_url, "postgres")

    with psycopg.connect(admin_url, autocommit=True) as conn, conn.cursor() as cur:
        cur.execute(f'CREATE DATABASE "{db_name}"')

    test_url = _swap_db_name(base_url, db_name).replace("postgresql://", "postgresql+psycopg://")

    cfg = Config("alembic.ini")
    cfg.set_main_option("sqlalchemy.url", test_url)

    try:
        yield cfg, test_url
    finally:
        # Cerrar conexiones activas y dropear.
        with psycopg.connect(admin_url, autocommit=True) as conn, conn.cursor() as cur:
            cur.execute(
                "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = %s AND pid <> pg_backend_pid()",
                (db_name,),
            )
            cur.execute(f'DROP DATABASE IF EXISTS "{db_name}"')


# ─── Test 1: upgrade head desde base limpio ────────────────────────


def test_upgrade_head_from_base_is_clean(
    fresh_alembic_db: tuple[Config, str],
) -> None:
    """`alembic upgrade head` desde una DB recien creada termina sin error
    y deja al menos las tablas criticas (sanity check de que la cadena
    de migrations es aplicable end-to-end)."""
    cfg, url = fresh_alembic_db

    command.upgrade(cfg, "head")

    tables = _list_user_tables(url)
    missing = EXPECTED_CORE_TABLES - tables
    assert not missing, f"tablas criticas faltantes post upgrade head: {missing}"


# ─── Test 2: round-trip upgrade -> downgrade base -> upgrade ───────


def test_upgrade_downgrade_base_upgrade_round_trip_is_clean(
    fresh_alembic_db: tuple[Config, str],
) -> None:
    """Ciclo `upgrade head -> downgrade base -> upgrade head`:
    - Cada paso completa sin error.
    - El schema post-segundo-upgrade contiene las mismas tablas que el primero.

    Si algun `downgrade` tiene un error (DROP de tabla inexistente, falta
    de reverse para un ALTER TYPE, etc.), este test rompe.
    """
    cfg, url = fresh_alembic_db

    command.upgrade(cfg, "head")
    tables_first = _list_user_tables(url)
    missing_first = EXPECTED_CORE_TABLES - tables_first
    assert not missing_first, f"tablas criticas faltantes post upgrade head: {missing_first}"

    command.downgrade(cfg, "base")
    tables_after_downgrade = _list_user_tables(url)
    # Cierto downgrade puede dejar ENUMs o tablas tecnicas; el invariante
    # que nos importa es que las tablas de dominio se fueron.
    domain_tables_left = tables_after_downgrade & tables_first
    assert not domain_tables_left, f"downgrade a base dejo tablas de dominio: {domain_tables_left}"

    command.upgrade(cfg, "head")
    tables_second = _list_user_tables(url)
    assert tables_second == tables_first, (
        f"schema divergente entre upgrade #1 y #2: "
        f"added={tables_second - tables_first}, "
        f"removed={tables_first - tables_second}"
    )


# ─── Test 3: el head version_num final coincide ────────────────────


def test_round_trip_preserves_head_revision(
    fresh_alembic_db: tuple[Config, str],
) -> None:
    """Post round-trip, `alembic_version.version_num` debe seguir siendo
    el head de la rama (no quedo en un downgrade intermedio)."""
    cfg, url = fresh_alembic_db

    command.upgrade(cfg, "head")
    head_v1 = _read_head_version(url)

    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    head_v2 = _read_head_version(url)

    assert head_v1 == head_v2, f"version_num divergente entre upgrades: {head_v1} -> {head_v2}"

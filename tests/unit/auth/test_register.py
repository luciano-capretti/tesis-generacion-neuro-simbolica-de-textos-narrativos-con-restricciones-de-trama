"""Tests del endpoint POST /api/auth/register."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from sqlalchemy import select

from src.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session

# ──────────────────────────────────────────────────────────────────────────────
# TEST · register
# ──────────────────────────────────────────────────────────────────────────────


async def test_register_creates_user_with_argon2_hash(
    client: AsyncClient,
    db_session: Session,
) -> None:
    from src.core.db.models.auth_models import User

    response = await client.post(
        "/api/auth/register",
        json={"email": "nuevo@example.com", "password": "Lucho2026"},
    )

    assert response.status_code == 201
    assert response.json() == {"ok": True}

    user = db_session.execute(select(User).where(User.email == "nuevo@example.com")).scalar_one()
    assert user.password_hash.startswith("$argon2")
    assert user.is_admin is False


async def test_register_rejects_duplicate_email(
    client: AsyncClient,
    user_factory,
) -> None:
    user_factory(email="ya@example.com")

    response = await client.post(
        "/api/auth/register",
        json={"email": "ya@example.com", "password": "Lucho2026"},
    )

    assert response.status_code == 409
    assert "ya está registrado" in response.json()["detail"]


async def test_register_rejects_malformed_email(client: AsyncClient) -> None:
    response = await client.post(
        "/api/auth/register",
        json={"email": "no-es-email", "password": "Lucho2026"},
    )
    assert response.status_code == 422


async def test_register_rejects_short_password(client: AsyncClient) -> None:
    response = await client.post(
        "/api/auth/register",
        json={"email": "x@example.com", "password": "corto"},
    )
    assert response.status_code == 422


async def test_register_accepts_display_name(
    client: AsyncClient,
    db_session: Session,
) -> None:
    from src.core.db.models.auth_models import User

    response = await client.post(
        "/api/auth/register",
        json={"email": "conname@example.com", "password": "Lucho2026", "display_name": "Lucho"},
    )
    assert response.status_code == 201

    user = db_session.execute(select(User).where(User.email == "conname@example.com")).scalar_one()
    assert user.display_name == "Lucho"


async def test_register_closed_returns_403(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Con el registro cerrado (caso producción) el endpoint rechaza el alta.
    monkeypatch.setattr(settings, "public_registration_enabled", False)

    response = await client.post(
        "/api/auth/register",
        json={"email": "cerrado@example.com", "password": "Lucho2026"},
    )

    assert response.status_code == 403
    assert "deshabilitado" in response.json()["detail"]


async def test_registration_status_reports_flag(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # El SPA usa este flag para decidir si ofrecer /registro. Refleja la misma
    # fuente de verdad que el gate del POST.
    monkeypatch.setattr(settings, "public_registration_enabled", True)
    assert (await client.get("/api/auth/registration")).json() == {"open": True}

    monkeypatch.setattr(settings, "public_registration_enabled", False)
    assert (await client.get("/api/auth/registration")).json() == {"open": False}

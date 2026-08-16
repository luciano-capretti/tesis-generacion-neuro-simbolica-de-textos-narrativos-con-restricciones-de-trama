"""Tests del flujo login + /api/me."""

from __future__ import annotations

from typing import TYPE_CHECKING

from src.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient

# ──────────────────────────────────────────────────────────────────────────────
# TEST · login
# ──────────────────────────────────────────────────────────────────────────────


async def test_login_with_valid_credentials_sets_session_cookie(
    client: AsyncClient,
    user_factory,
) -> None:
    user_factory(email="login@example.com", password="Lucho2026")

    response = await client.post(
        "/api/auth/login",
        json={"email": "login@example.com", "password": "Lucho2026"},
    )

    assert response.status_code == 200
    assert response.json() == {"ok": True}
    assert settings.session_cookie_name in response.cookies


async def test_login_with_unknown_email_returns_401(client: AsyncClient) -> None:
    response = await client.post(
        "/api/auth/login",
        json={"email": "nadie@example.com", "password": "Lucho2026"},
    )
    assert response.status_code == 401
    assert "incorrectos" in response.json()["detail"]


async def test_login_with_wrong_password_returns_401(
    client: AsyncClient,
    user_factory,
) -> None:
    user_factory(email="malpass@example.com", password="CorrectPassword1")

    response = await client.post(
        "/api/auth/login",
        json={"email": "malpass@example.com", "password": "WrongPassword1"},
    )

    assert response.status_code == 401
    # Mismo mensaje que email inexistente -> no leak de cual fallo.
    assert "incorrectos" in response.json()["detail"]


async def test_me_without_session_returns_401(client: AsyncClient) -> None:
    response = await client.get("/api/me")
    assert response.status_code == 401


async def test_me_with_invalid_session_returns_401(client: AsyncClient) -> None:
    response = await client.get(
        "/api/me",
        cookies={settings.session_cookie_name: "token-inventado-no-existe"},
    )
    assert response.status_code == 401


async def test_login_then_me_returns_user_data(
    client: AsyncClient,
    user_factory,
) -> None:
    user_factory(email="meflow@example.com", password="Lucho2026", is_admin=False)

    login = await client.post(
        "/api/auth/login",
        json={"email": "meflow@example.com", "password": "Lucho2026"},
    )
    assert login.status_code == 200
    token = login.cookies[settings.session_cookie_name]

    me = await client.get("/api/me", cookies={settings.session_cookie_name: token})
    assert me.status_code == 200
    body = me.json()
    assert body["email"] == "meflow@example.com"
    assert body["is_admin"] is False

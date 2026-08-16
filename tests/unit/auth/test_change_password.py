"""Tests del endpoint POST /api/auth/change-password."""

from __future__ import annotations

from typing import TYPE_CHECKING

from src.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient

# ──────────────────────────────────────────────────────────────────────────────
# TEST · change password
# ──────────────────────────────────────────────────────────────────────────────


async def _login(client: AsyncClient, email: str, password: str) -> str:
    resp = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return resp.cookies[settings.session_cookie_name]


async def test_change_password_happy_path(client: AsyncClient, user_factory) -> None:
    user_factory(email="cp@example.com", password="OldPassword1")
    token = await _login(client, "cp@example.com", "OldPassword1")

    resp = await client.post(
        "/api/auth/change-password",
        json={"current_password": "OldPassword1", "new_password": "NewPassword2"},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 200
    assert resp.json() == {"ok": True}

    # La sesión vieja quedó revocada.
    me = await client.get("/api/me", cookies={settings.session_cookie_name: token})
    assert me.status_code == 401

    # Se puede ingresar con la nueva contraseña, no con la vieja.
    relog = await client.post(
        "/api/auth/login",
        json={"email": "cp@example.com", "password": "NewPassword2"},
    )
    assert relog.status_code == 200
    oldlog = await client.post(
        "/api/auth/login",
        json={"email": "cp@example.com", "password": "OldPassword1"},
    )
    assert oldlog.status_code == 401


async def test_change_password_wrong_current_returns_401(client: AsyncClient, user_factory) -> None:
    user_factory(email="cp2@example.com", password="OldPassword1")
    token = await _login(client, "cp2@example.com", "OldPassword1")

    resp = await client.post(
        "/api/auth/change-password",
        json={"current_password": "WrongPassword9", "new_password": "NewPassword2"},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 401


async def test_change_password_same_as_current_returns_409(client: AsyncClient, user_factory) -> None:
    user_factory(email="cp3@example.com", password="OldPassword1")
    token = await _login(client, "cp3@example.com", "OldPassword1")

    resp = await client.post(
        "/api/auth/change-password",
        json={"current_password": "OldPassword1", "new_password": "OldPassword1"},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 409


async def test_change_password_requires_auth(client: AsyncClient) -> None:
    resp = await client.post(
        "/api/auth/change-password",
        json={"current_password": "whatever1", "new_password": "NewPassword2"},
    )
    assert resp.status_code == 401

"""Tests HTTP de `GET/PUT /api/admin/evaluator/balance` (config del balanceador)."""

from __future__ import annotations

from typing import TYPE_CHECKING

from src.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session

# ──────────────────────────────────────────────────────────────────────────────
# TEST · evaluator balance HTTP
# ──────────────────────────────────────────────────────────────────────────────


async def _login_as(client: AsyncClient, email: str, password: str) -> str:
    resp = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.cookies[settings.session_cookie_name]


async def test_get_balance_default_is_uniform(client: AsyncClient, db_session: Session, admin_factory) -> None:
    admin = admin_factory(email="bal-admin1@example.com", password="Lucho2026")
    db_session.commit()
    token = await _login_as(client, admin.email, "Lucho2026")

    resp = await client.get("/api/admin/evaluator/balance", cookies={settings.session_cookie_name: token})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["targets"] == {"presets": None, "pair_types": None, "models": None}
    assert set(data["options"]["pair_types"]) == {"0v3", "0v4", "3v4"}
    assert "current" in data


async def test_put_balance_persists_targets(client: AsyncClient, db_session: Session, admin_factory) -> None:
    admin = admin_factory(email="bal-admin2@example.com", password="Lucho2026")
    db_session.commit()
    token = await _login_as(client, admin.email, "Lucho2026")

    resp = await client.put(
        "/api/admin/evaluator/balance",
        json={"models": {"gpt-5.4-mini": 60, "gemini-3.5-flash": 40}},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["targets"]["models"] == {"gpt-5.4-mini": 60, "gemini-3.5-flash": 40}


async def test_put_balance_invalid_sum_is_422(client: AsyncClient, db_session: Session, admin_factory) -> None:
    admin = admin_factory(email="bal-admin3@example.com", password="Lucho2026")
    db_session.commit()
    token = await _login_as(client, admin.email, "Lucho2026")

    resp = await client.put(
        "/api/admin/evaluator/balance",
        json={"pair_types": {"0v3": 50}},  # suma 50, no 100
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 422, resp.text


async def test_put_balance_rejects_unknown_keys(client: AsyncClient, db_session: Session, admin_factory) -> None:
    admin = admin_factory(email="bal-admin4@example.com", password="Lucho2026")
    db_session.commit()
    token = await _login_as(client, admin.email, "Lucho2026")

    # Suma 100 (pasa la validación de suma) pero la key no existe en el catálogo.
    resp = await client.put(
        "/api/admin/evaluator/balance",
        json={"pair_types": {"bogus": 100}},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 422, resp.text
    assert "bogus" in resp.text


async def test_balance_requires_admin(client: AsyncClient, db_session: Session, user_factory) -> None:
    regular = user_factory(email="bal-user@example.com", password="Lucho2026")
    db_session.commit()
    token = await _login_as(client, regular.email, "Lucho2026")

    resp = await client.get("/api/admin/evaluator/balance", cookies={settings.session_cookie_name: token})
    assert resp.status_code == 403, resp.text

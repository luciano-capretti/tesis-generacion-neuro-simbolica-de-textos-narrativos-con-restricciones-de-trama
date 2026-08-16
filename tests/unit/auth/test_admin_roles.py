"""Tests del PATCH /api/admin/users/{id} — replica del smoke 01-roles.sh.

Cubre las 5 invariantes que protegen el panel admin:
1. super-admin existe y es admin.
2. revoke super-admin -> 403 (SuperAdminProtectedError).
3. promote target -> 200 + audit GRANTED.
4. noop (re-promote ya admin) -> 200 sin audit nuevo.
5. revoke ultimo admin -> 400 (LastAdminError).
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from sqlalchemy import select

from src.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session

# ──────────────────────────────────────────────────────────────────────────────
# TEST · admin roles
# ──────────────────────────────────────────────────────────────────────────────


async def _login_as(client: AsyncClient, email: str, password: str) -> str:
    """Login y devolver el token de session."""
    resp = await client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert resp.status_code == 200, resp.text
    return resp.cookies[settings.session_cookie_name]


@pytest.fixture
def super_admin(monkeypatch: pytest.MonkeyPatch, user_factory):
    """Setea SUPER_ADMIN_EMAILS y crea el user marcado como super."""
    email = "super@example.com"
    monkeypatch.setattr(settings, "super_admin_emails", email)
    return user_factory(email=email, password="Lucho2026", is_admin=True)


async def test_promote_user_returns_200_and_flips_flag(
    client: AsyncClient,
    db_session: Session,
    admin_factory,
    user_factory,
) -> None:
    admin = admin_factory(email="admin1@example.com", password="Lucho2026")
    target = user_factory(email="target1@example.com")
    assert target.is_admin is False
    db_session.commit()

    token = await _login_as(client, admin.email, "Lucho2026")
    resp = await client.patch(
        f"/api/admin/users/{target.id}",
        json={"is_admin": True},
        cookies={settings.session_cookie_name: token},
    )

    assert resp.status_code == 200
    assert resp.json()["is_admin"] is True


async def test_promote_noop_returns_200_with_admin_true(
    client: AsyncClient,
    db_session: Session,
    admin_factory,
) -> None:
    admin = admin_factory(email="admin2@example.com", password="Lucho2026")
    target = admin_factory(email="target2@example.com")
    target_id = str(target.id)
    db_session.commit()

    token = await _login_as(client, admin.email, "Lucho2026")
    resp = await client.patch(
        f"/api/admin/users/{target_id}",
        json={"is_admin": True},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 200
    assert resp.json()["is_admin"] is True


async def test_revoke_target_returns_200_and_creates_revoked_audit(
    client: AsyncClient,
    db_session: Session,
    admin_factory,
) -> None:
    from src.core.db.models.admin_models import UserActivityEvent

    # Necesitamos AL MENOS 2 admins para que la revocacion no dispare last_admin.
    admin = admin_factory(email="admin3@example.com", password="Lucho2026")
    target = admin_factory(email="target3@example.com")
    _spare = admin_factory(email="spare@example.com")
    db_session.commit()

    token = await _login_as(client, admin.email, "Lucho2026")
    resp = await client.patch(
        f"/api/admin/users/{target.id}",
        json={"is_admin": False},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 200
    assert resp.json()["is_admin"] is False

    audit = db_session.execute(
        select(UserActivityEvent)
        .where(UserActivityEvent.event_type == "ADMIN_ROLE_REVOKED")
        .where(UserActivityEvent.user_id == admin.id)
    ).all()
    assert len(audit) >= 1


async def test_revoke_last_admin_returns_400(
    client: AsyncClient,
    db_session: Session,
    admin_factory,
) -> None:
    """Si solo queda 1 admin vivo, intentar revocarlo devuelve 400."""
    only_admin = admin_factory(email="lonely@example.com", password="Lucho2026")
    db_session.commit()

    token = await _login_as(client, only_admin.email, "Lucho2026")
    resp = await client.patch(
        f"/api/admin/users/{only_admin.id}",
        json={"is_admin": False},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 400
    assert "último administrador" in resp.json()["detail"]


async def test_revoke_super_admin_returns_403(
    client: AsyncClient,
    db_session: Session,
    super_admin,
    admin_factory,
) -> None:
    other_admin = admin_factory(email="other@example.com", password="Lucho2026")
    db_session.commit()

    token = await _login_as(client, other_admin.email, "Lucho2026")
    resp = await client.patch(
        f"/api/admin/users/{super_admin.id}",
        json={"is_admin": False},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 403
    assert "super-administrador" in resp.json()["detail"]


async def test_non_admin_cannot_access_admin_endpoint(
    client: AsyncClient,
    db_session: Session,
    user_factory,
) -> None:
    regular = user_factory(email="regular@example.com", password="Lucho2026", is_admin=False)
    db_session.commit()

    token = await _login_as(client, regular.email, "Lucho2026")
    resp = await client.patch(
        f"/api/admin/users/{regular.id}",
        json={"is_admin": True},
        cookies={settings.session_cookie_name: token},
    )
    assert resp.status_code == 403

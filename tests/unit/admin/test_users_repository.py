"""Tests del AdminUsersRepository: list_users + set_admin."""

from __future__ import annotations

import uuid
from typing import TYPE_CHECKING

import pytest

from src.core.config import settings
from src.domains.admin.repositories.users_repository import AdminUsersRepository

if TYPE_CHECKING:
    from sqlalchemy.orm import Session


@pytest.fixture
def repo() -> AdminUsersRepository:
    return AdminUsersRepository()


# ─── list_users ────────────────────────────────────────────────────


def test_list_users_returns_items_and_total(
    db_session: Session,
    repo,
    user_factory,
) -> None:
    user_factory(email="a@example.com")
    user_factory(email="b@example.com")
    db_session.commit()

    result = repo.list_users(db_session)
    assert result["total"] == 2
    assert len(result["items"]) == 2


def test_list_users_filters_by_role_admin(
    db_session: Session,
    repo,
    user_factory,
    admin_factory,
) -> None:
    user_factory(email="usr@example.com")
    admin_factory(email="adm@example.com")
    db_session.commit()

    result = repo.list_users(db_session, role="admin")
    assert result["total"] == 1
    assert result["items"][0]["email"] == "adm@example.com"


def test_list_users_filters_by_query(
    db_session: Session,
    repo,
    user_factory,
) -> None:
    user_factory(email="alice@example.com")
    user_factory(email="bob@example.com")
    db_session.commit()

    result = repo.list_users(db_session, q="alice")
    assert result["total"] == 1
    assert result["items"][0]["email"] == "alice@example.com"


def test_list_users_paginates(
    db_session: Session,
    repo,
    user_factory,
) -> None:
    for i in range(5):
        user_factory(email=f"p{i}@example.com")
    db_session.commit()

    page = repo.list_users(db_session, limit=2, offset=0)
    assert page["total"] == 5
    assert len(page["items"]) == 2


def test_list_users_excludes_soft_deleted(
    db_session: Session,
    repo,
    user_factory,
) -> None:
    from datetime import UTC, datetime

    user_factory(email="vivo@example.com")
    dead = user_factory(email="muerto@example.com")
    dead.deleted_at = datetime.now(UTC)
    db_session.commit()

    result = repo.list_users(db_session)
    assert result["total"] == 1


# ─── set_admin ─────────────────────────────────────────────────────


def test_set_admin_promote_returns_changed(
    db_session: Session,
    repo,
    user_factory,
) -> None:
    target = user_factory(email="t@example.com", is_admin=False)
    # Necesitamos al menos 1 admin para que el flow no falle por edge cases.
    user_factory(email="spare@example.com", is_admin=True)
    db_session.commit()

    result = repo.set_admin(db_session, user_id=target.id, value=True)
    assert result.kind == "changed"
    assert result.user is not None
    assert result.user.is_admin is True


def test_set_admin_noop_same_value(
    db_session: Session,
    repo,
    admin_factory,
) -> None:
    target = admin_factory(email="already@example.com")
    db_session.commit()

    result = repo.set_admin(db_session, user_id=target.id, value=True)
    assert result.kind == "noop"


def test_set_admin_not_found(
    db_session: Session,
    repo,
) -> None:
    result = repo.set_admin(db_session, user_id=uuid.uuid4(), value=True)
    assert result.kind == "not_found"
    assert result.user is None


def test_set_admin_revoke_last_admin_returns_last_admin(
    db_session: Session,
    repo,
    admin_factory,
) -> None:
    only = admin_factory(email="only@example.com")
    db_session.commit()

    result = repo.set_admin(db_session, user_id=only.id, value=False)
    assert result.kind == "last_admin"


def test_set_admin_revoke_super_admin_returns_protected(
    db_session: Session,
    repo,
    admin_factory,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "super_admin_emails", "super@example.com")
    super_admin = admin_factory(email="super@example.com")
    # Otro admin vivo para que no dispare last_admin antes.
    admin_factory(email="other@example.com")
    db_session.commit()

    result = repo.set_admin(db_session, user_id=super_admin.id, value=False)
    assert result.kind == "super_admin_protected"


def test_set_admin_revoke_with_other_admins_returns_changed(
    db_session: Session,
    repo,
    admin_factory,
) -> None:
    target = admin_factory(email="target@example.com")
    admin_factory(email="other@example.com")
    db_session.commit()

    result = repo.set_admin(db_session, user_id=target.id, value=False)
    assert result.kind == "changed"
    assert result.user is not None
    assert result.user.is_admin is False

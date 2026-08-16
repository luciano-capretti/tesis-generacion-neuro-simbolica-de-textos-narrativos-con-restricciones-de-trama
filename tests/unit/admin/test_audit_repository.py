"""Tests de AuditRepository (writes) + AdminAuditQueryRepository (reads)."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from sqlalchemy import select

from src.core.db.models import ApiRequestAudit, UserActivityEvent
from src.domains.admin.audit_repository import AuditRepository
from src.domains.admin.repositories.audit_query_repository import AdminAuditQueryRepository

if TYPE_CHECKING:
    from sqlalchemy.orm import Session


@pytest.fixture
def writer() -> AuditRepository:
    return AuditRepository()


@pytest.fixture
def reader() -> AdminAuditQueryRepository:
    return AdminAuditQueryRepository()


# ─── AuditRepository (writes) ──────────────────────────────────────


def test_add_activity_inserts_row(
    db_session: Session,
    writer,
    user_factory,
) -> None:
    user = user_factory(email="actor@example.com")
    db_session.commit()

    writer.add_activity(
        db_session,
        user_id=user.id,
        event_type="LOGIN",
        metadata_json={"ip": "127.0.0.1"},
    )
    db_session.commit()

    rows = db_session.execute(select(UserActivityEvent).where(UserActivityEvent.user_id == user.id)).scalars().all()
    assert len(rows) == 1
    assert rows[0].event_type == "LOGIN"
    assert rows[0].metadata_json == {"ip": "127.0.0.1"}


def test_add_activity_accepts_none_user_id(
    db_session: Session,
    writer,
) -> None:
    """Eventos anonimos (ej: registros fallidos) pueden no tener user_id."""
    writer.add_activity(db_session, user_id=None, event_type="ANON_EVENT")
    db_session.commit()

    rows = (
        db_session.execute(select(UserActivityEvent).where(UserActivityEvent.event_type == "ANON_EVENT"))
        .scalars()
        .all()
    )
    assert len(rows) == 1
    assert rows[0].user_id is None


def test_add_api_request_inserts_row(
    db_session: Session,
    writer,
) -> None:
    writer.add_api_request(
        db_session,
        user_id=None,
        method="GET",
        path="/api/health",
        query_json=None,
        body_json=None,
        status_code=200,
        duration_ms=12,
        client_ip="127.0.0.1",
        request_id="req-1",
    )
    db_session.commit()

    rows = db_session.execute(select(ApiRequestAudit)).scalars().all()
    assert len(rows) == 1
    assert rows[0].method == "GET"
    assert rows[0].status_code == 200


# ─── AdminAuditQueryRepository.top_endpoints ───────────────────────


def test_top_endpoints_groups_by_path(
    db_session: Session,
    writer,
    reader,
) -> None:
    for _ in range(3):
        writer.add_api_request(
            db_session,
            user_id=None,
            method="GET",
            path="/api/health",
            query_json=None,
            body_json=None,
            status_code=200,
            duration_ms=10,
            client_ip=None,
            request_id=None,
        )
    writer.add_api_request(
        db_session,
        user_id=None,
        method="POST",
        path="/api/story",
        query_json=None,
        body_json=None,
        status_code=200,
        duration_ms=500,
        client_ip=None,
        request_id=None,
    )
    db_session.commit()

    result = reader.top_endpoints(db_session, hours=24, limit=10)
    by_path = {row["path"]: row for row in result}
    assert by_path["/api/health"]["count"] == 3
    assert by_path["/api/story"]["count"] == 1


def test_top_endpoints_counts_errors_correctly(
    db_session: Session,
    writer,
    reader,
) -> None:
    for status_code in (200, 200, 500, 404):
        writer.add_api_request(
            db_session,
            user_id=None,
            method="GET",
            path="/api/x",
            query_json=None,
            body_json=None,
            status_code=status_code,
            duration_ms=10,
            client_ip=None,
            request_id=None,
        )
    db_session.commit()

    result = reader.top_endpoints(db_session, hours=24)
    assert result[0]["path"] == "/api/x"
    assert result[0]["count"] == 4
    assert result[0]["errors"] == 2  # 500 + 404


def test_top_endpoints_respects_limit(
    db_session: Session,
    writer,
    reader,
) -> None:
    for path in ("/a", "/b", "/c", "/d"):
        writer.add_api_request(
            db_session,
            user_id=None,
            method="GET",
            path=path,
            query_json=None,
            body_json=None,
            status_code=200,
            duration_ms=10,
            client_ip=None,
            request_id=None,
        )
    db_session.commit()

    result = reader.top_endpoints(db_session, hours=24, limit=2)
    assert len(result) == 2


def test_top_endpoints_empty_returns_empty_list(
    db_session: Session,
    reader,
) -> None:
    assert reader.top_endpoints(db_session, hours=24) == []


# ─── recent_activity ───────────────────────────────────────────────


def test_recent_activity_returns_items_and_total(
    db_session: Session,
    writer,
    reader,
) -> None:
    for _ in range(3):
        writer.add_api_request(
            db_session,
            user_id=None,
            method="GET",
            path="/api/health",
            query_json=None,
            body_json=None,
            status_code=200,
            duration_ms=10,
            client_ip=None,
            request_id=None,
        )
    db_session.commit()

    result = reader.recent_activity(db_session, limit=50)
    assert result["total"] == 3
    assert len(result["items"]) == 3


def test_recent_activity_filters_by_method(
    db_session: Session,
    writer,
    reader,
) -> None:
    writer.add_api_request(
        db_session,
        user_id=None,
        method="GET",
        path="/a",
        query_json=None,
        body_json=None,
        status_code=200,
        duration_ms=10,
        client_ip=None,
        request_id=None,
    )
    writer.add_api_request(
        db_session,
        user_id=None,
        method="POST",
        path="/a",
        query_json=None,
        body_json=None,
        status_code=200,
        duration_ms=10,
        client_ip=None,
        request_id=None,
    )
    db_session.commit()

    only_post = reader.recent_activity(db_session, method="POST")
    assert only_post["total"] == 1
    assert only_post["items"][0]["method"] == "POST"


def test_recent_activity_filters_by_status_class_errors(
    db_session: Session,
    writer,
    reader,
) -> None:
    for status_code in (200, 404, 500):
        writer.add_api_request(
            db_session,
            user_id=None,
            method="GET",
            path="/x",
            query_json=None,
            body_json=None,
            status_code=status_code,
            duration_ms=10,
            client_ip=None,
            request_id=None,
        )
    db_session.commit()

    errors = reader.recent_activity(db_session, status_class="error")
    assert errors["total"] == 2  # 404 + 500

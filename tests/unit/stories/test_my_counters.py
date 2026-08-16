"""Tests de count_generations_by_source + endpoint GET /api/my/counters.

Cubre el fix del issue #51: antes pasaba `source="evaluadores"` (string raw
inexistente en el ENUM PG story_source) y reventaba con
psycopg.errors.InvalidTextRepresentation.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from src.core.db.enums import StorySource
from src.domains.stories.repositories.story_repository import StoryRepository

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session

# ──────────────────────────────────────────────────────────────────────────────
# TEST · my counters
# ──────────────────────────────────────────────────────────────────────────────


def test_count_generations_by_source_requerimiento(db_session: Session, user_factory, story_generation_factory) -> None:
    user = user_factory(email="counters1@example.com")
    for _ in range(3):
        story_generation_factory(user_id=user.id, source="requerimiento")
    # ruido: otro source no cuenta
    story_generation_factory(user_id=None, source="evaluator_public")

    repo = StoryRepository()
    n = repo.count_generations_by_source(db_session, user_id=user.id, source=StorySource.REQUERIMIENTO)
    assert n == 3


def test_count_generations_by_source_evaluator_public(db_session: Session, story_generation_factory) -> None:
    # invariante ck_story_gen_public_no_user: EVALUATOR_PUBLIC sin user_id.
    for _ in range(2):
        story_generation_factory(user_id=None, source="evaluator_public")

    repo = StoryRepository()
    n = repo.count_generations_by_source(db_session, user_id=None, source=StorySource.EVALUATOR_PUBLIC)
    assert n == 2


def test_count_generations_by_source_global_sums_all_users(
    db_session: Session, user_factory, story_generation_factory
) -> None:
    u1 = user_factory(email="counters2a@example.com")
    u2 = user_factory(email="counters2b@example.com")
    story_generation_factory(user_id=u1.id, source="requerimiento")
    story_generation_factory(user_id=u1.id, source="requerimiento")
    story_generation_factory(user_id=u2.id, source="requerimiento")

    repo = StoryRepository()
    total = repo.count_generations_by_source(db_session, user_id=None, source=StorySource.REQUERIMIENTO)
    assert total == 3


def test_count_generations_by_source_ignores_soft_deleted(
    db_session: Session, user_factory, story_generation_factory
) -> None:
    from datetime import UTC, datetime

    user = user_factory(email="counters3@example.com")
    story_generation_factory(user_id=user.id, source="requerimiento")
    story_generation_factory(user_id=user.id, source="requerimiento", deleted_at=datetime.now(UTC))

    repo = StoryRepository()
    n = repo.count_generations_by_source(db_session, user_id=user.id, source=StorySource.REQUERIMIENTO)
    assert n == 1


async def test_my_counters_endpoint_returns_expected_shape(
    client: AsyncClient, user_factory, story_generation_factory
) -> None:
    user_factory(email="counters_ep@example.com", password="Lucho2026")
    login = await client.post(
        "/api/auth/login",
        json={"email": "counters_ep@example.com", "password": "Lucho2026"},
    )
    assert login.status_code == 200

    res = await client.get("/api/my/counters")
    assert res.status_code == 200, res.text

    data = res.json()
    assert set(data.keys()) == {"user", "total"}
    assert set(data["user"].keys()) == {"requerimiento", "evaluadores"}
    assert set(data["total"].keys()) == {"requerimiento", "evaluadores"}
    assert all(isinstance(v, int) for v in data["user"].values())
    assert all(isinstance(v, int) for v in data["total"].values())

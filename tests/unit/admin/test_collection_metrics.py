"""Tests de `AdminCollectionRepository` (embudo + evaluadores + encuesta) y endpoints."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any

from src.core.config import settings
from src.core.db.enums import PairType
from src.core.db.models import PairEvaluation, PairSurvey, StoryPair
from src.domains.admin.repositories.collection_repository import (
    SUSPICIOUS_SECONDS,
    AdminCollectionRepository,
)

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session

_BASE = datetime(2026, 1, 1, 12, 0, 0, tzinfo=UTC)


def _make_pair(
    db,  # type: ignore[no-untyped-def]
    sgf,  # type: ignore[no-untyped-def]
    *,
    pair_type: str = "0v3",
    a_mode: str = "0",
    b_mode: str = "3",
    evaluated: bool = False,
    fingerprint: str | None = None,
    config_s: float | None = None,
    readeval_s: float | None = None,
    survey: dict[str, Any] | None = None,
) -> StoryPair:
    gen_a = sgf(mode_id=a_mode, source="evaluator_public")
    gen_b = sgf(mode_id=b_mode, source="evaluator_public")
    pair = StoryPair(
        preset_id="p",
        pair_type=PairType(pair_type),
        story_a_id=gen_a.id,
        story_b_id=gen_b.id,
        a_mode=a_mode,
        b_mode=b_mode,
        is_evaluated=evaluated,
        client_fingerprint=fingerprint,
    )
    db.add(pair)
    db.flush()
    if evaluated:
        ev = PairEvaluation(pair_id=pair.id, client_fingerprint=fingerprint)
        if config_s is not None:
            ev.time_init_config = _BASE
            ev.time_finish_config = _BASE + timedelta(seconds=config_s)
        if readeval_s is not None:
            start = _BASE + timedelta(seconds=config_s or 0)
            ev.time_init_readevaluate = start
            ev.time_finish_readevaluate = start + timedelta(seconds=readeval_s)
        db.add(ev)
        db.flush()
        if survey is not None:
            db.add(
                PairSurvey(
                    pair_evaluation_id=ev.id,
                    liked=survey.get("liked"),
                    disliked=survey.get("disliked"),
                    comments=survey.get("comments"),
                )
            )
            db.flush()
    return pair


# ─── funnel ─────────────────────────────────────────────────────────────


def test_funnel_conversion_and_pending(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    for _ in range(3):
        _make_pair(db_session, story_generation_factory, evaluated=True)
    for _ in range(2):
        _make_pair(db_session, story_generation_factory, evaluated=False)

    out = AdminCollectionRepository().funnel(db_session)
    assert out["created"] == 5
    assert out["evaluated"] == 3
    assert out["pending"] == 2
    assert out["conversion"] == 0.6
    by_pt = {r["pair_type"]: r for r in out["by_pair_type"]}
    assert by_pt["0v3"] == {"pair_type": "0v3", "created": 5, "evaluated": 3}


def test_funnel_empty_db(db_session: Session) -> None:
    out = AdminCollectionRepository().funnel(db_session)
    assert out == {"created": 0, "evaluated": 0, "pending": 0, "conversion": 0.0, "by_pair_type": []}


# ─── evaluators ───────────────────────────────────────────────────────────


def test_evaluators_unique_repeat_anonymous_and_timing(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    _make_pair(db_session, story_generation_factory, evaluated=True, fingerprint="fp1", config_s=10, readeval_s=20)
    _make_pair(db_session, story_generation_factory, evaluated=True, fingerprint="fp1", config_s=40, readeval_s=80)
    _make_pair(db_session, story_generation_factory, evaluated=True, fingerprint="fp2")
    _make_pair(db_session, story_generation_factory, evaluated=True, fingerprint=None, config_s=5, readeval_s=5)

    out = AdminCollectionRepository().evaluators(db_session)
    assert out["total_evaluations"] == 4
    assert out["unique_evaluators"] == 2  # fp1, fp2
    assert out["repeat_evaluators"] == 1  # fp1 (2 evals)
    assert out["anonymous_evaluations"] == 1
    assert out["evals_per_evaluator"] == [
        {"evaluations": 1, "evaluators": 1},  # fp2
        {"evaluations": 2, "evaluators": 1},  # fp1
    ]
    timing = out["timing"]
    assert timing["threshold_seconds"] == SUSPICIOUS_SECONDS
    assert sorted(timing["config_seconds"]) == [5.0, 10.0, 40.0]
    assert sorted(timing["readeval_seconds"]) == [5.0, 20.0, 80.0]
    assert timing["timed_evaluations"] == 3  # fp2 no tiene timing
    assert timing["suspicious_count"] == 2  # total 30s y 10s (< 60); el de 120s no


# ─── surveys ───────────────────────────────────────────────────────────────


def test_surveys_includes_scored_without_comments(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    # 2 puntuados con comentarios + 2 sin (encuesta vacía / sin fila): los 4
    # aparecen (el front distingue "sin comentarios").
    _make_pair(db_session, story_generation_factory, evaluated=True, survey={"liked": "me gustó"})
    _make_pair(db_session, story_generation_factory, evaluated=True, survey={"comments": "un comentario"})
    _make_pair(db_session, story_generation_factory, evaluated=True, survey={})  # encuesta vacía
    _make_pair(db_session, story_generation_factory, evaluated=True)  # sin fila de encuesta
    # Par NO evaluado: no cuenta (no fue puntuado).
    _make_pair(db_session, story_generation_factory, evaluated=False)

    out = AdminCollectionRepository().surveys(db_session, limit=10, offset=0)
    assert out["total"] == 4
    assert len(out["items"]) == 4
    with_comments = [it for it in out["items"] if it["liked"] or it["disliked"] or it["comments"]]
    without = [it for it in out["items"] if not (it["liked"] or it["disliked"] or it["comments"])]
    assert len(with_comments) == 2
    assert len(without) == 2
    assert all(it["pair_id"] and it["pair_type"] == "0v3" for it in out["items"])


def test_surveys_paginates(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    for _ in range(3):
        _make_pair(db_session, story_generation_factory, evaluated=True)
    page1 = AdminCollectionRepository().surveys(db_session, limit=2, offset=0)
    page2 = AdminCollectionRepository().surveys(db_session, limit=2, offset=2)
    assert page1["total"] == 3 and page2["total"] == 3
    assert len(page1["items"]) == 2 and len(page2["items"]) == 1


# ─── HTTP (auth + shape) ────────────────────────────────────────────────


async def _login_as(client: AsyncClient, email: str, password: str) -> str:
    resp = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.cookies[settings.session_cookie_name]


async def test_collection_endpoints_require_admin(client: AsyncClient) -> None:
    for path in ("/api/admin/collection/funnel", "/api/admin/collection/evaluators", "/api/admin/collection/surveys"):
        assert (await client.get(path)).status_code in (401, 403)


async def test_collection_endpoints_shape_for_admin(client: AsyncClient, db_session: Session, admin_factory) -> None:
    admin = admin_factory(email="col-admin@example.com", password="Lucho2026")
    db_session.commit()
    token = await _login_as(client, admin.email, "Lucho2026")
    cookies = {settings.session_cookie_name: token}

    f = await client.get("/api/admin/collection/funnel", cookies=cookies)
    assert f.status_code == 200 and "conversion" in f.json()
    e = await client.get("/api/admin/collection/evaluators", cookies=cookies)
    assert e.status_code == 200 and "timing" in e.json()
    s = await client.get("/api/admin/collection/surveys?limit=5", cookies=cookies)
    assert s.status_code == 200 and "items" in s.json()

"""Tests del AdminMetricsRepository: overview / breakdown.

`timeseries` se cubre con un test del shape, no del calculo de buckets
(date_trunc + fill de gaps tiene mucha complejidad de timezone que excede
PR 5; cubrir en e2e con seed real).
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest

from src.core.config import settings
from src.core.db.enums import JudgeDimension, PairSide, PairType
from src.core.db.models import (
    PairDimensionScore,
    PairEvaluation,
    PairSurvey,
    StoryPair,
)
from src.domains.admin.repositories.metrics_repository import AdminMetricsRepository
from src.domains.evaluation.judge_dimensions import DIMENSIONS

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session


@pytest.fixture
def repo() -> AdminMetricsRepository:
    return AdminMetricsRepository()


@pytest.fixture
def seed_metrics(db_session: Session, user_factory, story_generation_factory):
    """3 users + 5 generations: 2 mode 0, 1 mode 3, 2 mode 4. 2 fuentes."""
    users = [user_factory(email=f"u{i}@example.com") for i in range(3)]
    gens = [
        story_generation_factory(user_id=users[0].id, mode_id="0", source="requerimiento"),
        story_generation_factory(user_id=users[0].id, mode_id="0", source="requerimiento"),
        # source='evaluator_public' no lleva user_id (invariante DB ck_story_gen_public_no_user).
        story_generation_factory(user_id=None, mode_id="3", source="evaluator_public"),
        story_generation_factory(user_id=None, mode_id="4", source="evaluator_public"),
        story_generation_factory(user_id=users[2].id, mode_id="4", source="requerimiento"),
    ]
    db_session.commit()
    return {"users": users, "generations": gens}


# ─── overview ──────────────────────────────────────────────────────


def test_overview_returns_required_keys(db_session: Session, repo, seed_metrics) -> None:
    result = repo.overview(db_session)

    assert set(result.keys()) == {"users", "generations", "jobs", "evaluations"}
    for sub in ("users", "generations", "jobs", "evaluations"):
        assert isinstance(result[sub], dict)


def test_overview_counts_users_correctly(db_session: Session, repo, seed_metrics) -> None:
    result = repo.overview(db_session)
    assert result["users"]["total"] == 3


def test_overview_counts_generations_correctly(db_session: Session, repo, seed_metrics) -> None:
    result = repo.overview(db_session)
    assert result["generations"]["total"] == 5
    # Las recien creadas estan en los ultimos 7 dias.
    assert result["generations"]["last_7d"] == 5


def test_overview_excludes_soft_deleted_users(
    db_session: Session,
    repo,
    user_factory,
) -> None:
    from datetime import UTC, datetime

    user_factory(email="vivo@example.com")
    deleted = user_factory(email="muerto@example.com")
    deleted.deleted_at = datetime.now(UTC)
    db_session.commit()

    result = repo.overview(db_session)
    assert result["users"]["total"] == 1


def test_overview_excludes_soft_deleted_generations(
    db_session: Session,
    repo,
    user_factory,
    story_generation_factory,
) -> None:
    from datetime import UTC, datetime

    u = user_factory(email="x@example.com")
    story_generation_factory(user_id=u.id)
    story_generation_factory(user_id=u.id, deleted_at=datetime.now(UTC))
    db_session.commit()

    result = repo.overview(db_session)
    assert result["generations"]["total"] == 1


def test_overview_zero_state_returns_all_zeros(db_session: Session, repo) -> None:
    result = repo.overview(db_session)
    assert result["users"]["total"] == 0
    assert result["generations"]["total"] == 0
    assert result["jobs"]["queued"] == 0


# ─── breakdown ─────────────────────────────────────────────────────


def test_breakdown_returns_required_keys(db_session: Session, repo, seed_metrics) -> None:
    result = repo.breakdown(db_session)
    assert set(result.keys()) == {"by_source", "by_model", "by_mode", "job_status"}


def test_breakdown_by_mode_groups_correctly(db_session: Session, repo, seed_metrics) -> None:
    result = repo.breakdown(db_session)
    by_mode = {row["mode_id"]: row["count"] for row in result["by_mode"]}
    assert by_mode == {"0": 2, "3": 1, "4": 2}


def test_breakdown_by_source_groups_correctly(db_session: Session, repo, seed_metrics) -> None:
    result = repo.breakdown(db_session)
    by_source = {row["source"]: row["count"] for row in result["by_source"]}
    assert by_source == {"requerimiento": 3, "evaluator_public": 2}


def test_breakdown_by_model_groups_correctly(db_session: Session, repo, seed_metrics) -> None:
    result = repo.breakdown(db_session)
    by_model = {row["model"]: row["count"] for row in result["by_model"]}
    assert by_model == {"gpt-5.4-mini": 5}


# ─── timeseries ────────────────────────────────────────────────────


def test_timeseries_returns_required_keys(db_session: Session, repo, seed_metrics) -> None:
    result = repo.timeseries(db_session, days=7)
    assert set(result.keys()) == {"generations", "human_evaluations", "judge_evaluations", "new_users"}
    for series in result.values():
        assert isinstance(series, list)


def test_timeseries_with_days_7_fills_7_buckets(
    db_session: Session,
    repo,
    seed_metrics,
) -> None:
    result = repo.timeseries(db_session, days=7)
    # Fill de gaps -> 7 dias siempre presentes.
    assert len(result["generations"]) == 7
    # Algunas filas con count > 0 (las que cayeron en buckets de hoy).
    counts = [bucket["count"] for bucket in result["generations"]]
    assert sum(counts) == 5


# ─── list_generations_with_metrics ─────────────────────────────────


def test_list_generations_includes_public_no_user_rows(
    db_session: Session,
    repo,
    seed_metrics,
) -> None:
    result = repo.list_generations_with_metrics(db_session)

    assert result["total"] == 5
    assert len(result["items"]) == 5

    public = [it for it in result["items"] if it["user_email"] is None]
    assert len(public) == 2


def test_list_generations_total_matches_items_when_all_public(
    db_session: Session,
    repo,
    story_generation_factory,
) -> None:
    for mode in ("0", "4"):
        story_generation_factory(user_id=None, mode_id=mode, source="evaluator_public")
    db_session.commit()

    result = repo.list_generations_with_metrics(db_session)

    assert result["total"] == 2
    assert len(result["items"]) == 2
    assert all(it["user_email"] is None for it in result["items"])


def test_list_generations_filters_by_q_text_and_run_id(
    db_session: Session,
    repo,
    story_generation_factory,
) -> None:
    g1 = story_generation_factory(
        user_id=None,
        mode_id="0",
        source="evaluator_public",
        story_text="El aprendiz de botánica caminaba por el valle.",
    )
    story_generation_factory(
        user_id=None,
        mode_id="4",
        source="evaluator_public",
        story_text="Tres investigadores y un manuscrito perdido.",
    )
    db_session.commit()

    # Búsqueda por texto del cuento (case-insensitive).
    by_text = repo.list_generations_with_metrics(db_session, q="BOTÁNICA")
    assert by_text["total"] == 1
    assert len(by_text["items"]) == 1
    assert by_text["items"][0]["run_id"] == g1.run_id

    # Búsqueda por (parte de) run_id.
    by_run = repo.list_generations_with_metrics(db_session, q=g1.run_id[:18])
    assert by_run["total"] == 1
    assert by_run["items"][0]["run_id"] == g1.run_id

    # Sin match → vacío.
    none = repo.list_generations_with_metrics(db_session, q="zzz-no-existe")
    assert none["total"] == 0
    assert none["items"] == []


def test_get_generation_detail_works_for_public_no_user(
    db_session: Session,
    repo,
    story_generation_factory,
) -> None:
    gen = story_generation_factory(user_id=None, mode_id="3", source="evaluator_public")
    db_session.commit()

    detail = repo.get_generation_detail(db_session, generation_id=gen.id)

    assert detail is not None
    assert detail["id"] == str(gen.id)
    assert detail["user_email"] is None
    assert detail["pair_evaluation"] is None


# ─── scores humanos del evaluador público (pair_dimension_scores) ──


def _make_evaluated_public_pair(
    db: Session,
    story_generation_factory,
    *,
    scores_a: dict[str, int],
    scores_b: dict[str, int],
    with_survey: bool = False,
):
    """2 generaciones públicas → StoryPair → PairEvaluation → scores (5×2)."""
    gen_a = story_generation_factory(user_id=None, mode_id="0", source="evaluator_public")
    gen_b = story_generation_factory(user_id=None, mode_id="4", source="evaluator_public")
    pair = StoryPair(
        preset_id="test-preset",
        pair_type=PairType("0v4"),
        story_a_id=gen_a.id,
        story_b_id=gen_b.id,
        a_mode="0",
        b_mode="4",
        is_evaluated=True,
    )
    db.add(pair)
    db.flush()
    ev = PairEvaluation(pair_id=pair.id)
    db.add(ev)
    db.flush()
    for dim, sc in scores_a.items():
        db.add(PairDimensionScore(pair_evaluation_id=ev.id, side=PairSide.A, dimension=JudgeDimension(dim), score=sc))
    for dim, sc in scores_b.items():
        db.add(PairDimensionScore(pair_evaluation_id=ev.id, side=PairSide.B, dimension=JudgeDimension(dim), score=sc))
    if with_survey:
        db.add(PairSurvey(pair_evaluation_id=ev.id, liked="el final", disliked=None, comments="muy bueno"))
    db.commit()
    return gen_a, gen_b, pair


def test_list_generations_shows_pair_scores_for_public_stories(
    db_session: Session,
    repo,
    story_generation_factory,
) -> None:
    """Los cuentos del evaluador público toman sus scores humanos del par
    (pair_dimension_scores), cada lado con SUS scores — antes salían
    'sin rúbrica' porque solo se miraba human_evaluation_records."""
    scores_a = dict.fromkeys(DIMENSIONS, 2)
    scores_b = dict.fromkeys(DIMENSIONS, 8)
    gen_a, gen_b, _ = _make_evaluated_public_pair(
        db_session, story_generation_factory, scores_a=scores_a, scores_b=scores_b
    )

    result = repo.list_generations_with_metrics(db_session)
    by_id = {it["id"]: it for it in result["items"]}

    item_a = by_id[str(gen_a.id)]
    assert item_a["human"] is not None
    assert item_a["human"]["average"] == 2.0
    assert item_a["human"]["scores"] == scores_a
    assert item_a["human_eval_count"] == 1
    assert item_a["human_evaluated_at"] is not None

    item_b = by_id[str(gen_b.id)]
    assert item_b["human"]["average"] == 8.0
    assert item_b["human"]["scores"] == scores_b


def test_list_generations_unevaluated_pair_has_no_human(
    db_session: Session,
    repo,
    story_generation_factory,
) -> None:
    gen = story_generation_factory(user_id=None, mode_id="0", source="evaluator_public")
    db_session.commit()

    result = repo.list_generations_with_metrics(db_session)
    item = next(it for it in result["items"] if it["id"] == str(gen.id))
    assert item["human"] is None
    assert item["human_eval_count"] == 0


def test_generation_detail_includes_pair_evaluation_and_survey(
    db_session: Session,
    repo,
    story_generation_factory,
) -> None:
    scores_a = dict.fromkeys(DIMENSIONS, 3)
    scores_b = dict.fromkeys(DIMENSIONS, 7)
    gen_a, gen_b, pair = _make_evaluated_public_pair(
        db_session, story_generation_factory, scores_a=scores_a, scores_b=scores_b, with_survey=True
    )

    detail_a = repo.get_generation_detail(db_session, generation_id=gen_a.id)
    pe = detail_a["pair_evaluation"]
    assert pe is not None
    assert pe["pair_id"] == str(pair.id)
    assert pe["pair_type"] == "0v4"
    assert pe["side"] == "A"
    assert pe["scores"] == scores_a
    assert pe["average"] == 3.0
    assert pe["survey"] == {"liked": "el final", "disliked": None, "comments": "muy bueno"}

    detail_b = repo.get_generation_detail(db_session, generation_id=gen_b.id)
    assert detail_b["pair_evaluation"]["side"] == "B"
    assert detail_b["pair_evaluation"]["scores"] == scores_b


# ─── HTTP (router → facade AdminRepository) ─────────────────────────


async def _login_as(client: AsyncClient, email: str, password: str) -> str:
    resp = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.cookies[settings.session_cookie_name]


async def test_generations_endpoint_supports_q_search(
    client: AsyncClient,
    db_session: Session,
    admin_factory,
    story_generation_factory,
) -> None:
    # Cubre el path completo router → AdminRepository (facade) → metrics repo:
    # el `q` debe propagarse por el facade (regresión: 500 si no se pasa).
    story_generation_factory(
        user_id=None,
        mode_id="0",
        source="evaluator_public",
        story_text="El aprendiz de botánica.",
    )
    admin = admin_factory(email="gen-admin@example.com", password="Lucho2026")
    db_session.commit()
    token = await _login_as(client, admin.email, "Lucho2026")
    cookies = {settings.session_cookie_name: token}

    r = await client.get("/api/admin/generations?limit=5&q=bot%C3%A1nica", cookies=cookies)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["total"] == 1
    assert len(body["items"]) == 1

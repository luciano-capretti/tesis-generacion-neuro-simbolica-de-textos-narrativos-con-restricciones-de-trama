"""Tests del boundary HTTP POST /api/public/pairs/{id}/evaluation.

Defiende el contrato end-to-end:
- Pydantic en el boundary rechaza payloads invalidos con 422 (antes
  que cualquier CHECK de PG, que daria 500).
- POST valido persiste 10 filas en pair_dimension_scores.
- POST duplicado al mismo par devuelve 409.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.db.models import PairDimensionScore, PairEvaluation, StoryPair

VALID_SCORES = {
    "novelty": 7,
    "sensicality": 8,
    "pragmaticality": 6,
    "cierre_resolucion": 9,
    "desarrollo_personajes": 5,
}

VALID_TIMING = {
    "time_init_config": "2026-05-26T10:00:00+00:00",
    "time_finish_config": "2026-05-26T10:01:30+00:00",
    "time_init_readevaluate": "2026-05-26T10:02:00+00:00",
    "time_finish_readevaluate": "2026-05-26T10:05:00+00:00",
}


def _make_pair(db: Session) -> StoryPair:
    """Crea un StoryPair minimal para que el endpoint pueda evaluar."""
    pair = StoryPair(
        preset_id="test-preset",
        pair_type="0v3",
        a_mode="0",
        b_mode="3",
    )
    db.add(pair)
    db.commit()
    return pair


@pytest.mark.asyncio
async def test_post_eval_valid_scores_persists_10_dim_rows(client: AsyncClient, db_session: Session) -> None:
    pair = _make_pair(db_session)
    resp = await client.post(
        f"/api/public/pairs/{pair.id}/evaluation",
        json={"scores_a": VALID_SCORES, "scores_b": VALID_SCORES},
    )
    assert resp.status_code == 200, resp.text
    assert resp.json() == {"ok": True}

    rows = db_session.scalars(select(PairDimensionScore)).all()
    assert len(rows) == 10
    assert {r.score for r in rows} == {5, 6, 7, 8, 9}


@pytest.mark.asyncio
async def test_post_eval_score_out_of_range_returns_422(client: AsyncClient, db_session: Session) -> None:
    """Pydantic boundary rechaza antes que el CHECK de PG. 422, no 500."""
    pair = _make_pair(db_session)
    bad = {**VALID_SCORES, "novelty": 11}
    resp = await client.post(
        f"/api/public/pairs/{pair.id}/evaluation",
        json={"scores_a": bad, "scores_b": VALID_SCORES},
    )
    assert resp.status_code == 422, resp.text
    assert db_session.scalars(select(PairDimensionScore)).all() == []


@pytest.mark.asyncio
async def test_post_eval_score_zero_returns_422(client: AsyncClient, db_session: Session) -> None:
    pair = _make_pair(db_session)
    bad = {**VALID_SCORES, "sensicality": 0}
    resp = await client.post(
        f"/api/public/pairs/{pair.id}/evaluation",
        json={"scores_a": VALID_SCORES, "scores_b": bad},
    )
    assert resp.status_code == 422, resp.text


@pytest.mark.asyncio
async def test_post_eval_missing_dimension_returns_422(client: AsyncClient, db_session: Session) -> None:
    """Falta una de las 5 dims canonicas → 422 desde Pydantic."""
    pair = _make_pair(db_session)
    incomplete = {k: v for k, v in VALID_SCORES.items() if k != "novelty"}
    resp = await client.post(
        f"/api/public/pairs/{pair.id}/evaluation",
        json={"scores_a": incomplete, "scores_b": VALID_SCORES},
    )
    assert resp.status_code == 422, resp.text


@pytest.mark.asyncio
async def test_post_eval_duplicate_returns_409(client: AsyncClient, db_session: Session) -> None:
    """UNIQUE(pair_id) en pair_evaluations → segundo POST devuelve 409."""
    pair = _make_pair(db_session)
    body = {"scores_a": VALID_SCORES, "scores_b": VALID_SCORES}
    r1 = await client.post(f"/api/public/pairs/{pair.id}/evaluation", json=body)
    assert r1.status_code == 200
    r2 = await client.post(f"/api/public/pairs/{pair.id}/evaluation", json=body)
    assert r2.status_code == 409, r2.text


@pytest.mark.asyncio
async def test_post_eval_unknown_pair_returns_404(client: AsyncClient, db_session: Session) -> None:
    resp = await client.post(
        f"/api/public/pairs/{uuid.uuid4()}/evaluation",
        json={"scores_a": VALID_SCORES, "scores_b": VALID_SCORES},
    )
    assert resp.status_code == 404, resp.text


# ── Telemetría: timestamps + IP ──────────────────────────────────────


@pytest.mark.asyncio
async def test_post_evaluation_persists_timing(client: AsyncClient, db_session: Session) -> None:
    pair = _make_pair(db_session)
    resp = await client.post(
        f"/api/public/pairs/{pair.id}/evaluation",
        json={"scores_a": VALID_SCORES, "scores_b": VALID_SCORES, "timing": VALID_TIMING},
    )
    assert resp.status_code == 200, resp.text

    db_session.expire_all()
    ev = db_session.scalar(select(PairEvaluation).where(PairEvaluation.pair_id == pair.id))
    assert ev is not None
    assert ev.time_init_config == datetime(2026, 5, 26, 10, 0, 0, tzinfo=UTC)
    assert ev.time_finish_config == datetime(2026, 5, 26, 10, 1, 30, tzinfo=UTC)
    assert ev.time_init_readevaluate == datetime(2026, 5, 26, 10, 2, 0, tzinfo=UTC)
    assert ev.time_finish_readevaluate == datetime(2026, 5, 26, 10, 5, 0, tzinfo=UTC)
    assert ev.client_ip is not None  # fallback 127.0.0.1 del transport ASGI


@pytest.mark.asyncio
async def test_evaluation_captures_forwarded_ip(client: AsyncClient, db_session: Session) -> None:
    pair = _make_pair(db_session)
    resp = await client.post(
        f"/api/public/pairs/{pair.id}/evaluation",
        json={"scores_a": VALID_SCORES, "scores_b": VALID_SCORES},
        headers={"X-Forwarded-For": "1.2.3.4, 10.0.0.1"},
    )
    assert resp.status_code == 200, resp.text

    db_session.expire_all()
    ev = db_session.scalar(select(PairEvaluation).where(PairEvaluation.pair_id == pair.id))
    assert ev is not None
    # psycopg3 devuelve INET como objeto ipaddress → comparar como string.
    assert str(ev.client_ip) == "1.2.3.4"  # leftmost del XFF


@pytest.mark.asyncio
async def test_evaluation_succeeds_without_timing(client: AsyncClient, db_session: Session) -> None:
    """Best-effort: sin `timing` el submit guarda scores igual (ts NULL, IP set)."""
    pair = _make_pair(db_session)
    resp = await client.post(
        f"/api/public/pairs/{pair.id}/evaluation",
        json={"scores_a": VALID_SCORES, "scores_b": VALID_SCORES},
    )
    assert resp.status_code == 200, resp.text

    db_session.expire_all()
    ev = db_session.scalar(select(PairEvaluation).where(PairEvaluation.pair_id == pair.id))
    assert ev is not None
    assert ev.time_init_config is None
    assert ev.time_finish_config is None
    assert ev.time_init_readevaluate is None
    assert ev.time_finish_readevaluate is None
    assert ev.client_ip is not None
    assert len(db_session.scalars(select(PairDimensionScore)).all()) == 10

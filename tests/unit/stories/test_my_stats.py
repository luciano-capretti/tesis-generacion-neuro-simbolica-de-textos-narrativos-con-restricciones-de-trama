"""Tests de GET /api/my/stats (bitácora del Home).

Cubre los campos que alimentan el rediseño v2 de la Home: top_mode_count,
weekly_count y la serie densa del sparkline, además del shape y el empty-state.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from httpx import AsyncClient

# ──────────────────────────────────────────────────────────────────────────────
# TEST · my stats
# ──────────────────────────────────────────────────────────────────────────────


SPARKLINE_DAYS = 14


async def _login(client: AsyncClient, email: str) -> None:
    res = await client.post(
        "/api/auth/login",
        json={"email": email, "password": "Lucho2026"},
    )
    assert res.status_code == 200, res.text


async def test_my_stats_shape(client: AsyncClient, user_factory) -> None:
    user_factory(email="stats_shape@example.com", password="Lucho2026")
    await _login(client, "stats_shape@example.com")

    res = await client.get("/api/my/stats")
    assert res.status_code == 200, res.text
    data = res.json()

    assert set(data.keys()) == {
        "totals",
        "top_mode",
        "top_mode_count",
        "mode_breakdown",
        "current_streak",
        "weekly_count",
        "sparkline",
        "human_eval_avg",
        "human_eval_count",
    }
    assert set(data["totals"].keys()) == {"generations", "words"}
    assert isinstance(data["sparkline"], list)
    assert len(data["sparkline"]) == SPARKLINE_DAYS
    for pt in data["sparkline"]:
        assert set(pt.keys()) == {"day", "count"}
    # Ordenada ascendente y terminando hoy.
    days = [pt["day"] for pt in data["sparkline"]]
    assert days == sorted(days)
    assert days[-1] == datetime.now(UTC).date().isoformat()


async def test_top_mode_count(client: AsyncClient, user_factory, story_generation_factory) -> None:
    user = user_factory(email="stats_topmode@example.com", password="Lucho2026")
    for _ in range(3):
        story_generation_factory(user_id=user.id, mode_id="4")
    story_generation_factory(user_id=user.id, mode_id="0")
    await _login(client, "stats_topmode@example.com")

    data = (await client.get("/api/my/stats")).json()
    assert data["top_mode"] == "4"
    assert data["top_mode_count"] == 3
    breakdown = {m["mode_id"]: m["count"] for m in data["mode_breakdown"]}
    assert breakdown == {"4": 3, "0": 1}


async def test_weekly_count_only_last_7_days(client: AsyncClient, user_factory, story_generation_factory) -> None:
    user = user_factory(email="stats_delta@example.com", password="Lucho2026")
    now = datetime.now(UTC)
    # 2 dentro de la ventana de 7 días, 1 fuera.
    story_generation_factory(user_id=user.id, created_at=now)
    story_generation_factory(user_id=user.id, created_at=now - timedelta(days=3))
    story_generation_factory(user_id=user.id, created_at=now - timedelta(days=10))
    await _login(client, "stats_delta@example.com")

    data = (await client.get("/api/my/stats")).json()
    assert data["weekly_count"] == 2
    assert data["totals"]["generations"] == 3


async def test_sparkline_dense_with_zeros(client: AsyncClient, user_factory, story_generation_factory) -> None:
    user = user_factory(email="stats_spark@example.com", password="Lucho2026")
    now = datetime.now(UTC)
    story_generation_factory(user_id=user.id, created_at=now)
    story_generation_factory(user_id=user.id, created_at=now)
    story_generation_factory(user_id=user.id, created_at=now - timedelta(days=2))
    await _login(client, "stats_spark@example.com")

    data = (await client.get("/api/my/stats")).json()
    spark = {pt["day"]: pt["count"] for pt in data["sparkline"]}
    today = now.date()
    assert spark[today.isoformat()] == 2
    assert spark[(today - timedelta(days=2)).isoformat()] == 1
    # Día intermedio sin corridas → relleno con 0 (no se omite).
    assert spark[(today - timedelta(days=1)).isoformat()] == 0


async def test_ignores_soft_deleted(client: AsyncClient, user_factory, story_generation_factory) -> None:
    user = user_factory(email="stats_softdel@example.com", password="Lucho2026")
    now = datetime.now(UTC)
    story_generation_factory(user_id=user.id, created_at=now)
    story_generation_factory(user_id=user.id, created_at=now, deleted_at=now)
    await _login(client, "stats_softdel@example.com")

    data = (await client.get("/api/my/stats")).json()
    assert data["totals"]["generations"] == 1
    assert data["weekly_count"] == 1


async def test_empty_state(client: AsyncClient, user_factory) -> None:
    user_factory(email="stats_empty@example.com", password="Lucho2026")
    await _login(client, "stats_empty@example.com")

    data = (await client.get("/api/my/stats")).json()
    assert data["totals"]["generations"] == 0
    assert data["top_mode"] is None
    assert data["top_mode_count"] == 0
    assert data["weekly_count"] == 0
    assert data["current_streak"] == 0
    assert all(pt["count"] == 0 for pt in data["sparkline"])
    assert data["human_eval_avg"] is None

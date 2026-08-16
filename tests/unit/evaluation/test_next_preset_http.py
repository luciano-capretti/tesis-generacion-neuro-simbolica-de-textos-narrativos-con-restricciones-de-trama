"""Tests HTTP de `GET /api/public/presets/next` (reserva balanceada)."""

from __future__ import annotations

import uuid
from typing import TYPE_CHECKING

from sqlalchemy import func, select

from src.core.db.models import EvaluatorPresetReservation

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session

# ──────────────────────────────────────────────────────────────────────────────
# TEST · next preset HTTP
# ──────────────────────────────────────────────────────────────────────────────


async def test_next_preset_reserves_and_returns_ids(client: AsyncClient, db_session: Session) -> None:
    resp = await client.get("/api/public/presets/next")
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["reservation_id"] is not None
    assert data["preset_id"] is not None
    # next_preset_id == preset_id (compat con el campo histórico).
    assert data["next_preset_id"] == data["preset_id"]

    res = db_session.get(EvaluatorPresetReservation, uuid.UUID(data["reservation_id"]))
    assert res is not None
    assert res.consumed_at is None
    assert res.preset_id == data["preset_id"]


async def test_next_preset_two_calls_reserve_distinct_presets(client: AsyncClient, db_session: Session) -> None:
    """Dos mounts seguidos (sin fingerprint) no reciben el mismo preset (Casos A/B1)."""
    first = (await client.get("/api/public/presets/next")).json()
    second = (await client.get("/api/public/presets/next")).json()
    assert first["preset_id"] != second["preset_id"]


async def test_next_preset_reuses_reservation_for_same_fingerprint(client: AsyncClient, db_session: Session) -> None:
    """Mismo fingerprint (re-mount/refetch) reutiliza la reserva: no infla la tabla."""
    headers = {"x-client-fingerprint": "fp-reuse"}
    first = (await client.get("/api/public/presets/next", headers=headers)).json()
    second = (await client.get("/api/public/presets/next", headers=headers)).json()
    assert first["reservation_id"] == second["reservation_id"]

    count = db_session.execute(
        select(func.count(EvaluatorPresetReservation.id)).where(
            EvaluatorPresetReservation.client_fingerprint == "fp-reuse"
        )
    ).scalar_one()
    assert count == 1

"""Tests del resolver de input del par (trama + personajes) para el detalle admin."""

from __future__ import annotations

from decimal import Decimal
from typing import TYPE_CHECKING

from src.api.routers.admin import _normalize_input_characters, _pair_user_input
from src.core.config import settings
from src.core.db.enums import PairType
from src.core.db.models import StoryGenerationPrompt, StoryPair

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session


def _pair(*, preset_id: str, plot_override=None, characters_override=None) -> StoryPair:
    return StoryPair(
        preset_id=preset_id,
        pair_type=PairType("0v4"),
        a_mode="0",
        b_mode="4",
        plot_override=plot_override,
        characters_override_json=characters_override,
    )


def test_user_input_prefers_overrides() -> None:
    pair = _pair(
        preset_id="exp_t1_01",
        plot_override="Mi trama editada",
        characters_override=[{"name": "Ana", "description": "protagonista"}],
    )
    ui = _pair_user_input(pair)
    assert ui is not None
    assert ui.plot == "Mi trama editada"
    assert [c.name for c in ui.characters] == ["Ana"]
    assert ui.characters[0].description == "protagonista"


def test_user_input_falls_back_to_preset() -> None:
    # Sin overrides → toma trama + personajes del preset real del JSON.
    pair = _pair(preset_id="exp_t1_01")
    ui = _pair_user_input(pair)
    assert ui is not None
    assert ui.plot and ui.plot.startswith("Una ciudad costera")
    assert "Aurelia" in [c.name for c in ui.characters]


def test_user_input_none_when_preset_unknown_and_no_overrides() -> None:
    pair = _pair(preset_id="preset-inexistente-xyz")
    assert _pair_user_input(pair) is None


def test_normalize_drops_malformed_characters() -> None:
    raw = [
        {"name": "Bien", "description": "ok"},
        {"description": "sin nombre"},  # se descarta
        "no-es-dict",  # se descarta
        {"name": "SoloNombre"},
    ]
    out = _normalize_input_characters(raw)
    assert [c.name for c in out] == ["Bien", "SoloNombre"]
    assert out[1].description is None


# ─── pair detail: temperatura + interleaving (4.2) ──────────────────────────


async def _login_as(client: AsyncClient, email: str, password: str) -> str:
    resp = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.cookies[settings.session_cookie_name]


async def test_pair_detail_exposes_temperature_and_interleaving(
    client: AsyncClient,
    db_session: Session,
    admin_factory,  # type: ignore[no-untyped-def]
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    admin = admin_factory(email="pair-admin@example.com", password="Lucho2026")
    gen_a = story_generation_factory(mode_id="0", source="evaluator_public")
    gen_b = story_generation_factory(mode_id="4", source="evaluator_public")
    gen_a.temperature = Decimal("0.6666")  # del propio gen
    db_session.add(StoryGenerationPrompt(story_generation_id=gen_a.id, interleaving_strategy="aoi_directo"))
    pair = StoryPair(
        preset_id="p",
        pair_type=PairType("0v4"),
        story_a_id=gen_a.id,
        story_b_id=gen_b.id,
        a_mode="0",
        b_mode="4",
    )
    db_session.add(pair)
    db_session.commit()

    token = await _login_as(client, admin.email, "Lucho2026")
    resp = await client.get(f"/api/admin/pairs/{pair.id}", cookies={settings.session_cookie_name: token})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert abs(body["story_a"]["temperature"] - 0.6666) < 1e-6
    assert body["story_a"]["interleaving_strategy"] == "aoi_directo"
    # story_b: sin temperatura ni satélite → NULL.
    assert body["story_b"]["temperature"] is None
    assert body["story_b"]["interleaving_strategy"] is None

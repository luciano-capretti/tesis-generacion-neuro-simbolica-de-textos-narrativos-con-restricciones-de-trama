"""Tests de los registries: get_modes() + list_of_aoi.

Garantiza el shape que consume el FE via /api/modes y /api/aois.
"""

from __future__ import annotations

from src.story_engine.aois.registry import list_of_aoi
from src.story_engine.aois.schemas import AxisOfInterest
from src.story_engine.modes.modes import get_modes

# ─── get_modes() ──────────────────────────────────────────────────


def test_get_modes_returns_five_entries() -> None:
    modes = get_modes()
    assert len(modes) == 5


def test_get_modes_ids_are_0_to_4_in_order() -> None:
    modes = get_modes()
    assert [m["id"] for m in modes] == ["0", "1", "2", "3", "4"]


def test_get_modes_each_entry_has_required_keys() -> None:
    for mode in get_modes():
        assert set(mode.keys()) >= {"id", "name", "description"}
        assert isinstance(mode["id"], str)
        assert mode["name"], f"name vacio en mode {mode['id']}"
        assert mode["description"], f"description vacio en mode {mode['id']}"


# ─── list_of_aoi ──────────────────────────────────────────────────


def test_list_of_aoi_has_entries() -> None:
    assert len(list_of_aoi) >= 10, "Esperamos al menos 10 AOIs definidos"


def test_list_of_aoi_all_are_axis_of_interest_instances() -> None:
    for aoi in list_of_aoi:
        assert isinstance(aoi, AxisOfInterest), f"{aoi!r} no es AxisOfInterest"


def test_list_of_aoi_have_unique_names() -> None:
    names = [aoi.name for aoi in list_of_aoi]
    assert len(names) == len(set(names)), "Hay AOIs con nombres duplicados"

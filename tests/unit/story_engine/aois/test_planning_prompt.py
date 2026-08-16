"""Tests del prompt de planificación del Modo 2 (build_planning_prompt) y del
parser de objeto JSON (extract_plot_schema_json)."""

from __future__ import annotations

import pytest

from src.story_engine.aois.planning_prompt import (
    PLANNING_SYSTEM_PROMPT,
    build_planning_prompt,
    extract_plot_schema_json,
)
from src.story_engine.aois.schemas import AxisOfInterest, PlotAtom, PlotSpan


def _aoi(name: str) -> AxisOfInterest:
    return AxisOfInterest(
        id=name.lower(),
        name=name,
        protagonist_role="hero",
        description=f"{name} desc",
        roles=["hero"],
        plot_spans=[
            PlotSpan(
                axis_of_interest=name,
                name=f"{name}_span",
                description="span desc",
                plots_atoms=[
                    PlotAtom(name=f"{name}_atom", characters={"hero": "Hero"}, objects={}, description="atom desc")
                ],
            )
        ],
    )


# ─── build_planning_prompt ────────────────────────────────────────────────────


def test_planning_prompt_returns_system_and_user() -> None:
    system, user = build_planning_prompt(
        plot="Un viaje al norte",
        genre=None,
        arc=None,
        aois=[_aoi("JOURNEY")],
        characters_section="- Ana",
    )
    assert system == PLANNING_SYSTEM_PROMPT
    # El user prompt incluye los AOIs seleccionados, sus spans y el contrato de salida.
    assert "JOURNEY" in user
    assert "JOURNEY_span" in user
    assert "plots_span" in user


def test_planning_prompt_isolates_premise_and_characters() -> None:
    _, user = build_planning_prompt(
        plot="PREMISA_SECRETA",
        genre=None,
        arc=None,
        aois=[_aoi("JOURNEY")],
        characters_section="PERSONAJE_X",
    )
    # El input de usuario va envuelto en el fence anti-injection (spotlighting).
    assert "<<<USER_DATA_BEGIN_" in user
    assert "PREMISA_SECRETA" in user
    assert "PERSONAJE_X" in user


def test_planning_prompt_includes_genre_and_arc_when_present() -> None:
    _, user = build_planning_prompt(
        plot="x",
        genre="terror",
        arc="viaje del héroe",
        aois=[_aoi("JOURNEY")],
        characters_section="- Ana",
    )
    assert "terror" in user
    assert "viaje del héroe" in user


# ─── extract_plot_schema_json ─────────────────────────────────────────────────


def test_extract_json_object_parses_surrounded_object() -> None:
    text = 'Acá va el schema:\n```json\n{"id": "s", "plots_span": []}\n```\nlisto.'
    data = extract_plot_schema_json(text)
    assert data == {"id": "s", "plots_span": []}


def test_extract_json_object_raises_on_array() -> None:
    with pytest.raises(ValueError):
        extract_plot_schema_json("[1, 2, 3]")


def test_extract_json_object_raises_on_garbage() -> None:
    with pytest.raises(ValueError):
        extract_plot_schema_json("no hay json acá")

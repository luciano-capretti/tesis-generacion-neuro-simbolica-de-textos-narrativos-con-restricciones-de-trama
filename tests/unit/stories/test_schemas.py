"""Tests del schema de dominio stories (StoryGenerationResponse + Params)."""

from __future__ import annotations

from dataclasses import FrozenInstanceError

import pytest
from pydantic import ValidationError

from src.domains.stories.schemas import (
    StoryGenerationParams,
    StoryGenerationResponse,
)
from src.story_engine.schemas import StoryRequest

# ─── StoryGenerationResponse ─────────────────────────────────────


def test_response_minimal_passes() -> None:
    resp = StoryGenerationResponse(
        run_id="abc-123",
        story="Era una vez",
        mode="0",
        model="gpt-5.4-mini",
    )
    assert resp.run_id == "abc-123"
    assert resp.judge_model is None
    assert resp.num_candidates is None


def test_response_with_judge_model_and_candidates() -> None:
    resp = StoryGenerationResponse(
        run_id="abc",
        story="Cuento",
        mode="4",
        model="gpt-5.4-mini",
        judge_model="gemini-3-flash-preview",
        num_candidates=5,
    )
    assert resp.num_candidates == 5
    assert resp.judge_model == "gemini-3-flash-preview"


def test_response_accepts_extra_keys() -> None:
    """El service mete plot_schema, llm_completion, etc. condicionalmente."""
    resp = StoryGenerationResponse(
        run_id="abc",
        story="Cuento",
        mode="3",
        model="gpt-5.4-mini",
        plot_schema={"spans": []},
        comparison_payload={"candidates": [1, 2, 3]},
    )
    # extra="allow" preserva las keys.
    assert resp.model_dump()["plot_schema"] == {"spans": []}


def test_response_missing_required_field_raises() -> None:
    # `story` es el único obligatorio; run_id/mode/model pasaron a opcionales
    # para matchear el wire real y evitar 500s del response_model.
    with pytest.raises(ValidationError):
        StoryGenerationResponse(run_id="abc", mode="0")  # falta story
    # omitir mode/model ya NO levanta.
    StoryGenerationResponse(story="x")


def test_response_num_candidates_validates_ge_1() -> None:
    with pytest.raises(ValidationError):
        StoryGenerationResponse(
            run_id="abc",
            story="x",
            mode="0",
            model="gpt-5.4-mini",
            num_candidates=0,
        )


# ─── StoryGenerationParams ───────────────────────────────────────


def test_params_from_request_roundtrip() -> None:
    req = StoryRequest(
        plot="Era una vez",
        characters=["Lina"],
        mode="0",
    )
    params = StoryGenerationParams.from_request(
        req,
        resolved_mode="0",
        resolved_model="gpt-5.4-mini",
        resolved_judge_model="gemini-3-flash-preview",
    )
    assert params.plot == "Era una vez"
    assert params.mode == "0"
    assert params.model == "gpt-5.4-mini"
    assert params.judge_model == "gemini-3-flash-preview"
    assert params.characters == ["Lina"]
    assert params.interleaving_aois is None  # No seteado


def test_params_is_frozen() -> None:
    params = StoryGenerationParams(
        plot="x",
        mode="0",
        model="m",
        judge_model="j",
        characters=[],
        num_candidates=1,
    )
    # StoryGenerationParams es un @dataclass(frozen=True), no un BaseModel:
    # assignment levanta FrozenInstanceError en runtime.
    with pytest.raises(FrozenInstanceError):
        params.plot = "y"  # type: ignore[misc]


def test_params_from_request_preserves_mode4_attributes() -> None:
    req = StoryRequest(
        plot="Era una vez",
        characters=["Hero"],
        mode="4",
        interleaving_aois=["JOURNEY", "CONFLICT"],
        interleaving_strategy="llm",
        character_attributes=[
            {
                "name": "Hero",
                "attributes": {
                    "valentia": 5,
                    "bondad": 4,
                    "astucia": 4,
                    "maldad": 1,
                    "carisma": 5,
                },
            }
        ],
    )
    params = StoryGenerationParams.from_request(
        req,
        resolved_mode="4",
        resolved_model="gpt-5.4-mini",
        resolved_judge_model="gemini-3-flash-preview",
    )
    assert params.interleaving_aois == ["JOURNEY", "CONFLICT"]
    assert params.interleaving_strategy == "llm"
    assert params.character_attributes is not None
    assert len(params.character_attributes) == 1


def test_params_to_request_dict_excludes_nones() -> None:
    params = StoryGenerationParams(
        plot="x",
        mode="0",
        model="m",
        judge_model="j",
        characters=["A"],
        num_candidates=1,
    )
    d = params.to_request_dict()
    assert "plot" in d
    assert "mode" in d
    # `genre`, `arc`, etc. son None -> no aparecen
    assert "genre" not in d
    assert "arc" not in d

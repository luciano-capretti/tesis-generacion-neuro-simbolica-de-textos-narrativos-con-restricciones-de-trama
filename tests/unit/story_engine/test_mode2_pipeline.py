"""Tests del pipeline de dos llamadas del Modo 2: planificación (LLM arma el
PlotSchema) → realización (LLM redacta el cuento), con retry + fallback."""

from __future__ import annotations

import json
from typing import Any

from src.story_engine.aois.registry import list_of_aoi
from src.story_engine.modes.mode2 import _plan_schema, generate_story_mode2
from src.story_engine.schemas import StoryRequest

_AOIS = [list_of_aoi[0].name, list_of_aoi[1].name]


def _completion(text: str, raw: dict[str, Any] | None = None) -> dict[str, Any]:
    return {
        "text": text,
        "finish_reason": "stop",
        "prompt_tokens": 1,
        "completion_tokens": 1,
        "total_tokens": 2,
        "raw": raw,
    }


class _StubClient:
    """Cliente LLM stub que devuelve respuestas canned en orden de llamada."""

    def __init__(self, responses: list[dict[str, Any]]) -> None:
        self._responses = list(responses)
        self.calls: list[dict[str, Any]] = []

    def generate_completion(
        self, prompt: str, *, system_prompt: str | None = None, temperature: float = 0.7, max_tokens: int | None = None
    ) -> dict[str, Any]:
        self.calls.append({"prompt": prompt, "system_prompt": system_prompt})
        if not self._responses:
            raise AssertionError("StubClient: más llamadas que respuestas canned")
        return self._responses.pop(0)


def _valid_schema_json() -> str:
    schema = {
        "id": "s1",
        "name": "Plan",
        "description": "trama planificada",
        "plots_span": [
            {
                "axis_of_interest": name,
                "name": f"{name}_span",
                "description": "desc",
                "plots_atoms": [{"name": "a", "characters": {"hero": "Ana"}, "objects": {}, "description": "d"}],
            }
            for name in _AOIS
        ],
    }
    return json.dumps(schema, ensure_ascii=False)


def _request() -> StoryRequest:
    return StoryRequest(plot="Una premisa de prueba", mode="2", plot_schema_aois=_AOIS, characters=["Ana"])


def test_mode2_happy_path_two_calls() -> None:
    client = _StubClient([_completion(_valid_schema_json()), _completion("Había una vez un cuento.")])
    out: dict[str, Any] = {}
    story, schema = generate_story_mode2(_request(), client, llm_completion_out=out)

    assert story == "Había una vez un cuento."
    assert len(client.calls) == 2  # planificación + realización
    assert [span["axis_of_interest"] for span in schema["plots_span"]] == _AOIS
    # Realización capturada (contrato estándar) + planificación (claves planning_*).
    assert out["system_prompt"] and out["user_prompt"]
    assert out["planning_system_prompt"] and out["planning_user_prompt"]


def test_mode2_invalid_planning_falls_back() -> None:
    # Planificación devuelve basura dos veces → fallback determinístico → realización.
    client = _StubClient([_completion("no json"), _completion("tampoco json"), _completion("Cuento del fallback.")])
    story, schema = generate_story_mode2(_request(), client)

    assert story == "Cuento del fallback."
    assert len(client.calls) == 3  # 2 intentos de planificación + 1 realización
    assert schema["plots_span"]  # el fallback produce un schema válido con spans


def test_plan_schema_rejects_unselected_aoi_then_falls_back() -> None:
    bad = json.dumps(
        {
            "id": "s",
            "name": "n",
            "description": "d",
            "plots_span": [
                {
                    "axis_of_interest": "AOI_INEXISTENTE",
                    "name": "x",
                    "description": "d",
                    "plots_atoms": [{"name": "a", "characters": {}, "objects": {}, "description": "d"}],
                }
            ],
        }
    )
    client = _StubClient([_completion(bad), _completion(bad)])
    schema, capture = _plan_schema(_request(), client, _AOIS, "- Ana", temperature=0.7, max_tokens=100)

    # Cayó al fallback (sequential), que sólo usa los AOIs seleccionados.
    assert {span.axis_of_interest for span in schema.plots_span} <= set(_AOIS)
    assert capture["planning_system_prompt"]

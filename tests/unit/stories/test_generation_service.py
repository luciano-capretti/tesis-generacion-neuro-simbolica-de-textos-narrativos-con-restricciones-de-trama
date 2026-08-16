"""Tests del StoryGenerationService.

Scope acotado: helpers de resolucion (model / judge_model / mode) +
list_experiments_payload. El flujo completo `.generate()` invoca LLM real
N veces y persiste a disco/DB; eso se cubre con e2e + smoke bash
(R5.6.2) y no via unit tests para evitar mockear todo el provider stack.
"""

from __future__ import annotations

import pytest
from fastapi import HTTPException

from src.domains.stories.services.story.generation_service import (
    AVAILABLE_MODELS,
    DEFAULT_JUDGE_MODEL,
    DEFAULT_MODEL,
    StoryGenerationService,
    list_experiments_payload,
)
from src.story_engine.modes.modes import get_modes


@pytest.fixture
def service() -> StoryGenerationService:
    return StoryGenerationService()


# ─── resolve_model ─────────────────────────────────────────────────


def test_resolve_model_none_returns_default(service) -> None:
    assert service.resolve_model(None) == DEFAULT_MODEL


def test_resolve_model_known_model_returns_it(service) -> None:
    assert service.resolve_model("gpt-5.4-mini") == "gpt-5.4-mini"


def test_resolve_model_unknown_raises_400(service) -> None:
    with pytest.raises(HTTPException) as exc_info:
        service.resolve_model("modelo-inventado")
    assert exc_info.value.status_code == 400
    assert "no habilitado" in exc_info.value.detail


# ─── resolve_judge_model ───────────────────────────────────────────


def test_resolve_judge_model_none_returns_settings_or_default(service) -> None:
    # Cualquiera de los dos es aceptable; verificamos que sea un modelo valido.
    result = service.resolve_judge_model(None)
    assert result in AVAILABLE_MODELS


def test_resolve_judge_model_known_returns_it(service) -> None:
    assert service.resolve_judge_model("gemini-3-flash-preview") == "gemini-3-flash-preview"


def test_resolve_judge_model_unknown_raises_400(service) -> None:
    with pytest.raises(HTTPException) as exc_info:
        service.resolve_judge_model("juez-inventado")
    assert exc_info.value.status_code == 400
    assert "no habilitado" in exc_info.value.detail


def test_default_judge_model_is_in_available_models() -> None:
    """Regression: si cambias DEFAULT_JUDGE_MODEL hace falta agregarlo al MODELS list."""
    assert DEFAULT_JUDGE_MODEL in AVAILABLE_MODELS


# ─── resolve_mode ──────────────────────────────────────────────────


def test_resolve_mode_none_returns_first(service) -> None:
    modes = get_modes()
    result = service.resolve_mode(None, modes)
    assert result["id"] == modes[0]["id"]


def test_resolve_mode_known_id_returns_it(service) -> None:
    modes = get_modes()
    result = service.resolve_mode("3", modes)
    assert result["id"] == "3"


def test_resolve_mode_unknown_raises_400(service) -> None:
    modes = get_modes()
    with pytest.raises(HTTPException) as exc_info:
        service.resolve_mode("99", modes)
    assert exc_info.value.status_code == 400
    assert "Modo de creación desconocido" in exc_info.value.detail


# ─── list_experiments_payload ──────────────────────────────────────


def test_list_experiments_payload_returns_dict() -> None:
    payload = list_experiments_payload()
    assert isinstance(payload, dict)


def test_list_experiments_payload_has_experiments_key() -> None:
    """El FE consume payload['experiments']. Si cambia la key, rompe la UI."""
    payload = list_experiments_payload()
    assert "experiments" in payload
    assert isinstance(payload["experiments"], list)


def test_list_experiments_payload_entries_have_expected_shape() -> None:
    """Cada experiment lleva las keys que el FE necesita para renderizar.

    Nota: este SUT (`experiments/data.py:get_experiments()`) devuelve presets
    **mode 1/2** (plot schema generation), por eso assertea `plot_schema_aois`.
    Los presets mode 3/4 (interleaving comparison) viven en
    `src/domains/evaluation/interleaving_experiments.json` y usan
    `interleaving_aois` — son consumidos por otro path (pairs.py).
    """
    payload = list_experiments_payload()
    if not payload["experiments"]:
        pytest.skip("experiments/data.py vacio en este checkout")
    sample = payload["experiments"][0]
    for key in ("plot_schema_aois", "arc", "characters", "genre"):
        assert key in sample, f"falta key '{key}' en experiment: {list(sample.keys())}"

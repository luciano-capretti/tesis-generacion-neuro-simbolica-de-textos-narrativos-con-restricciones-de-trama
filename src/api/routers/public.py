from __future__ import annotations

from fastapi import APIRouter

from src.api.constants import GENERATION_METHODS, STRATEGIES
from src.api.global_schemas import UiConfigResponse
from src.core.config import settings
from src.domains.stories.schemas import (
    AoiInfo,
    AoisResponse,
    ExperimentsResponse,
    LabeledOption,
    OptionsResponse,
)
from src.domains.stories.services.story.generation_service import list_experiments_payload
from src.llm import get_models
from src.llm.models import (
    DEFAULT_GENERATION_MODEL,
    DEFAULT_JUDGE_MODEL,
)
from src.story_engine.aois.registry import list_of_aoi
from src.story_engine.modes.modes import get_modes

# ──────────────────────────────────────────────────────────────────────────────
# ROUTER · público (config, options, experiments, aois)
# ──────────────────────────────────────────────────────────────────────────────

router = APIRouter(tags=["public"])

_AVAILABLE_MODELS = get_models()
_DEFAULT_MODEL = DEFAULT_GENERATION_MODEL if DEFAULT_GENERATION_MODEL in _AVAILABLE_MODELS else _AVAILABLE_MODELS[0]
_DEFAULT_JUDGE_MODEL = DEFAULT_JUDGE_MODEL if DEFAULT_JUDGE_MODEL in _AVAILABLE_MODELS else _AVAILABLE_MODELS[0]
_MODES = get_modes()
_DEFAULT_MODE = _MODES[0]["id"]
_AOI_NAMES = sorted({aoi.name for aoi in list_of_aoi})


@router.get("/api/config")
def ui_config() -> UiConfigResponse:
    # Flags de UI que dependen del entorno y el SPA consulta al arrancar. Hoy:
    # si el modo oscuro está disponible (deshabilitado en producción).
    return UiConfigResponse(dark_mode_enabled=settings.dark_mode_available)


@router.get("/api/options")
def list_options() -> OptionsResponse:
    return OptionsResponse(
        models=_AVAILABLE_MODELS,
        default_model=_DEFAULT_MODEL,
        default_judge_model=_DEFAULT_JUDGE_MODEL,
        default_mode=_DEFAULT_MODE,
        modes=[LabeledOption.model_validate(m) for m in _MODES],
        aoi_names=_AOI_NAMES,
        strategies=[LabeledOption.model_validate(s) for s in STRATEGIES],
        generation_methods=[LabeledOption.model_validate(g) for g in GENERATION_METHODS],
    )


@router.get("/api/experiments")
def list_experiment_payloads() -> ExperimentsResponse:
    return ExperimentsResponse.model_validate(list_experiments_payload())


@router.get("/api/aois")
def list_aois() -> AoisResponse:
    aois = [AoiInfo(id=aoi.id, name=aoi.name, description=aoi.description, roles=aoi.roles) for aoi in list_of_aoi]
    strategies = [
        LabeledOption(id="sequential", name="Sequential", description="Concatena todos los spans en orden"),
        LabeledOption(id="round_robin", name="Round Robin", description="Alterna entre AOIs circularmente"),
        LabeledOption(
            id="weighted_round_robin",
            name="Weighted Round Robin",
            description="En cada turno toma N spans según el peso fijo por AOI",
        ),
        LabeledOption(id="random", name="Random", description="Selección aleatoria respetando orden interno"),
        LabeledOption(id="llm", name="LLM", description="El LLM decide el orden completo"),
    ]
    return AoisResponse(aois=aois, strategies=strategies)

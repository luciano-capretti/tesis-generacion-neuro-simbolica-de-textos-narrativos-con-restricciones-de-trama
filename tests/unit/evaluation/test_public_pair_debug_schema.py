"""Contrato entre el productor del debug (`_extract_side_debug` + el dict de
`pairs.py`) y el schema de respuesta `PublicPairDebug`.

El endpoint `POST /api/public/pairs` (modo dev) hace
`PublicPairDebug.model_validate(result.debug_info)`. `debug_info` se arma con
LLM real, así que acá validamos el SHAPE contra el productor real sin generar:
si alguien cambia `_extract_side_debug`, este test rompe antes que el endpoint
devuelva un 500 en runtime.
"""

from __future__ import annotations

from src.domains.evaluation.schemas import PublicPairDebug
from src.domains.stories.services.story.pairs import _extract_side_debug
from src.story_engine.schemas import StoryRequest

# ──────────────────────────────────────────────────────────────────────────────
# TEST · public pair debug schema
# ──────────────────────────────────────────────────────────────────────────────


def _build_debug_info(req: StoryRequest, *, mode_a: str, mode_b: str) -> dict:
    # Espeja exactamente el dict que arma pairs.py cuando hay pair_type override.
    return {
        "pair_type": "3v4",
        "preset_id": "exp_t3_01",
        "sides": {
            "a": _extract_side_debug(req, mode_a),
            "b": _extract_side_debug(req, mode_b),
        },
    }


def test_public_pair_debug_validates_full_side() -> None:
    req = StoryRequest(
        plot="Era una vez un faro en la niebla",
        characters=["Aurelia", "Bruno"],
        genre="fantasia",
        arc="viaje",
        interleaving_aois=["JOURNEY", "CONFLICT"],
        interleaving_strategy="round_robin",
        temperature=0.6666,
        character_descriptions=[{"name": "Aurelia", "description": "la guardiana"}],
        character_attributes=[
            {
                "name": "Bruno",
                "description": "el astuto",
                "attributes": {"valentia": 5, "bondad": 4, "astucia": 3, "maldad": 1, "carisma": 5},
            }
        ],
    )

    debug = PublicPairDebug.model_validate(_build_debug_info(req, mode_a="3", mode_b="4"))

    assert debug.pair_type == "3v4"
    assert debug.preset_id == "exp_t3_01"
    assert debug.sides.a.mode == "3"
    assert debug.sides.b.mode == "4"
    assert debug.sides.a.plot_effective == "Era una vez un faro en la niebla"
    assert debug.sides.a.interleaving_aois == ["JOURNEY", "CONFLICT"]
    assert debug.sides.a.temperature == 0.6666
    # character_attributes se aplana (name/description + los 5 attrs).
    assert debug.sides.a.character_attributes is not None
    assert debug.sides.a.character_attributes[0].carisma == 5
    assert debug.sides.a.character_descriptions is not None
    assert debug.sides.a.character_descriptions[0].name == "Aurelia"


def test_public_pair_debug_validates_minimal_side() -> None:
    # Sin personajes: character_descriptions / character_attributes = None.
    req = StoryRequest(plot="Una historia breve sin personajes")

    debug = PublicPairDebug.model_validate(_build_debug_info(req, mode_a="0", mode_b="0"))

    assert debug.sides.a.character_descriptions is None
    assert debug.sides.a.character_attributes is None
    assert debug.sides.a.genre is None
    assert debug.sides.a.temperature is None

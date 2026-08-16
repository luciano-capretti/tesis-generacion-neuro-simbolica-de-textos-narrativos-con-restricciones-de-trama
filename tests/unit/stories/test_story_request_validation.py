"""Tests de validacion del schema StoryRequest tras tightenar tipos con Literal."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from src.story_engine.schemas import StoryRequest

# ─── mode (ModeId Literal "0".."4") ──────────────────────────────


def test_mode_accepts_valid_values() -> None:
    # Mode 3 y 4 requieren interleaving_aois (validator). Mode 0/1/2 no.
    for mode in ("0", "1", "2"):
        req = StoryRequest(plot="Era una vez", mode=mode)
        assert req.mode == mode
    for mode in ("3", "4"):
        req = StoryRequest(plot="Era una vez", mode=mode, interleaving_aois=["JOURNEY"])
        assert req.mode == mode


def test_mode_accepts_none() -> None:
    req = StoryRequest(plot="Era una vez", mode=None)
    assert req.mode is None


def test_mode_rejects_invalid_value() -> None:
    with pytest.raises(ValidationError):
        StoryRequest(plot="Era una vez", mode="5")


def test_mode_rejects_arbitrary_string() -> None:
    with pytest.raises(ValidationError):
        StoryRequest(plot="Era una vez", mode="potato")


# ─── interleaving_strategy + plot_schema_strategy (InterleavingStrategy Literal) ─


def test_interleaving_strategy_accepts_all_valid_values() -> None:
    for s in ("sequential", "round_robin", "weighted_round_robin", "random", "llm"):
        req = StoryRequest(plot="Era una vez", interleaving_strategy=s)
        assert req.interleaving_strategy == s


def test_interleaving_strategy_rejects_invalid() -> None:
    with pytest.raises(ValidationError):
        StoryRequest(plot="Era una vez", interleaving_strategy="cualquier")


def test_plot_schema_strategy_field_rejects_invalid() -> None:
    """Mismo Literal que interleaving_strategy."""
    with pytest.raises(ValidationError):
        StoryRequest(plot="Era una vez", plot_schema_strategy="cualquier")


# ─── generation_method (GenerationMethod) ────────────────────────


def test_generation_method_accepts_valid() -> None:
    for gm in ("gramatica", "aoi_directo"):
        req = StoryRequest(plot="Era una vez", generation_method=gm)
        assert req.generation_method == gm


def test_generation_method_rejects_invalid() -> None:
    with pytest.raises(ValidationError):
        StoryRequest(plot="Era una vez", generation_method="markov")


# ─── selection_policies (list[SelectionPolicy]) ──────────────────


def test_selection_policies_accepts_valid_list() -> None:
    req = StoryRequest(plot="Era una vez", selection_policies=["mean", "weighted"])
    assert req.selection_policies == ["mean", "weighted"]


def test_selection_policies_rejects_invalid_entry() -> None:
    with pytest.raises(ValidationError):
        StoryRequest(plot="Era una vez", selection_policies=["mean", "random_policy"])


# ─── source (SourceFlow) — ya estaba Literal, regression ─────────


def test_source_rejects_invalid() -> None:
    with pytest.raises(ValidationError):
        StoryRequest(plot="Era una vez", source="otro_flow")


# ─── Validators cross-field existentes ──────────────────────────


def test_character_descriptions_without_characters_raises() -> None:
    with pytest.raises(ValidationError, match="requiere personajes"):
        StoryRequest(
            plot="Era una vez",
            character_descriptions=[{"name": "Lina", "description": "valiente"}],
        )


def test_character_descriptions_with_unknown_name_raises() -> None:
    with pytest.raises(ValidationError, match="sin personaje correspondiente"):
        StoryRequest(
            plot="Era una vez",
            characters=["Alice"],
            character_descriptions=[{"name": "Bob", "description": "x"}],
        )


# ─── Cross-field: mode 3/4 requiere interleaving_aois ────────────


def test_mode3_without_interleaving_aois_raises() -> None:
    with pytest.raises(ValidationError, match="requiere al menos un AOI"):
        StoryRequest(plot="Era una vez", mode="3")


def test_mode4_without_interleaving_aois_raises() -> None:
    with pytest.raises(ValidationError, match="requiere al menos un AOI"):
        StoryRequest(plot="Era una vez", mode="4")


def test_mode4_with_empty_aois_list_raises() -> None:
    with pytest.raises(ValidationError, match="requiere al menos un AOI"):
        StoryRequest(plot="Era una vez", mode="4", interleaving_aois=[])


def test_mode3_with_interleaving_aois_passes() -> None:
    req = StoryRequest(plot="Era una vez", mode="3", interleaving_aois=["JOURNEY"])
    assert req.interleaving_aois == ["JOURNEY"]


def test_mode0_1_2_without_interleaving_aois_pass() -> None:
    """Modes simples no requieren interleaving_aois (usan plot_schema_aois o nada)."""
    for mode in ("0", "1", "2"):
        req = StoryRequest(plot="Era una vez", mode=mode)
        assert req.mode == mode


def test_mode_none_without_interleaving_aois_passes() -> None:
    """Legacy clients sin mode no se rompen."""
    req = StoryRequest(plot="Era una vez")
    assert req.mode is None
    assert req.interleaving_aois is None


# ─── Cross-field: pipeline XOR (CO-1 review) ────────────────────


def test_mode1_rejects_interleaving_aois() -> None:
    with pytest.raises(ValidationError, match="usa plot_schema"):
        StoryRequest(plot="Era una vez", mode="1", interleaving_aois=["JOURNEY"])


def test_mode2_rejects_interleaving_strategy() -> None:
    with pytest.raises(ValidationError, match="usa plot_schema"):
        StoryRequest(plot="Era una vez", mode="2", interleaving_strategy="sequential")


def test_mode3_rejects_plot_schema_aois() -> None:
    with pytest.raises(ValidationError, match="usa interleaving"):
        StoryRequest(plot="Era una vez", mode="3", interleaving_aois=["JOURNEY"], plot_schema_aois=["TASK"])


def test_mode4_rejects_plot_schema_strategy() -> None:
    with pytest.raises(ValidationError, match="usa interleaving"):
        StoryRequest(
            plot="Era una vez",
            mode="4",
            interleaving_aois=["JOURNEY"],
            plot_schema_strategy="sequential",
        )


def test_mode_none_allows_both_for_legacy_compat() -> None:
    """Sin mode no enforzamos XOR (legacy clients sin field mode)."""
    req = StoryRequest(plot="Era una vez", plot_schema_aois=["X"], interleaving_aois=["Y"])
    assert req.plot_schema_aois == ["X"]
    assert req.interleaving_aois == ["Y"]


# ─── Smoke: payload tipico del FE pasa ───────────────────────────


def test_fe_typical_mode4_payload_passes() -> None:
    """Replica el payload que envia Requerimiento.tsx en mode 4."""
    req = StoryRequest(
        plot="Era una vez una niña curiosa",
        story_title="cuento-test",
        genre="Aventura",
        arc="viaje_del_heroe",
        characters=["Lina", "Eloy"],
        mode="4",
        model="gpt-5.4-mini",
        num_candidates=3,
        interleaving_strategy="llm",
        interleaving_aois=["JOURNEY", "CONFLICT"],
        character_attributes=[
            {
                "name": "Lina",
                "attributes": {
                    "valentia": 5,
                    "bondad": 4,
                    "astucia": 4,
                    "maldad": 1,
                    "carisma": 5,
                },
            }
        ],
        source="requerimiento",
    )
    assert req.mode == "4"
    assert req.interleaving_strategy == "llm"

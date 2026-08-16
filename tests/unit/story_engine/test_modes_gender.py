"""Tests del override de género explícito en modo 3 (`_apply_explicit_genders`).

Blinda el key-matching entre `desc.name` y las keys que `assign_character_names`
dejó en `character_genders`: el género del FE debe ganar sobre la inferencia, y
los personajes sin género explícito deben quedar con lo inferido.
"""

from __future__ import annotations

from src.story_engine.aois.schemas import CharacterDescriptionSchema, PlotSchema
from src.story_engine.modes.modes import _apply_explicit_genders

# ──────────────────────────────────────────────────────────────────────────────
# TEST · modes gender
# ──────────────────────────────────────────────────────────────────────────────


def _schema(genders: dict[str, str]) -> PlotSchema:
    return PlotSchema(id="t", name="t", description="t", plots_span=[], character_genders=dict(genders))


def test_explicit_gender_overrides_inferred() -> None:
    # 'Bruno' fue inferido 'm'; el FE manda 'f' → gana el explícito.
    schema = _schema({"Bruno": "m", "Aurelia": "f"})
    _apply_explicit_genders(schema, [CharacterDescriptionSchema(name="Bruno", description="x", gender="f")])
    assert schema.character_genders is not None
    assert schema.character_genders["Bruno"] == "f"
    # 'Aurelia' no vino en las descriptions → queda como lo dejó la inferencia.
    assert schema.character_genders["Aurelia"] == "f"


def test_missing_explicit_gender_keeps_inferred() -> None:
    schema = _schema({"Bruno": "m"})
    _apply_explicit_genders(schema, [CharacterDescriptionSchema(name="Bruno", description="x", gender=None)])
    assert schema.character_genders is not None
    assert schema.character_genders["Bruno"] == "m"


def test_none_descriptions_is_noop() -> None:
    schema = _schema({"Bruno": "m"})
    _apply_explicit_genders(schema, None)
    assert schema.character_genders == {"Bruno": "m"}

"""Tests de CharacterNameAssigner: consistencia intra-span, allow_reuse, attribute-based."""

from __future__ import annotations

import logging

import pytest

from src.story_engine.aois.character_assigner import (
    CharacterNameAssigner,
    assign_character_names,
    assign_character_names_by_attributes,
)
from src.story_engine.aois.character_attributes import Character, CharacterAttributes
from src.story_engine.aois.schemas import PlotAtom, PlotSchema, PlotSpan


def _make_schema(spans_spec: list[tuple[str, list[list[str]]]]) -> PlotSchema:
    """Construye un PlotSchema con un span por (aoi_name, atoms_roles_list).

    Cada atom dentro del span recibe los roles indicados como placeholders.
    """
    spans: list[PlotSpan] = []
    for idx, (aoi_name, atom_roles_list) in enumerate(spans_spec):
        atoms = [
            PlotAtom(
                name=f"atom_{idx}_{i}",
                characters={role: role for role in roles},
                objects={},
                description="d",
            )
            for i, roles in enumerate(atom_roles_list)
        ]
        spans.append(
            PlotSpan(
                axis_of_interest=aoi_name,
                name=f"span_{idx}",
                description="d",
                plots_atoms=atoms,
            )
        )
    return PlotSchema(id="t", name="t", description="t", plots_span=spans)


# ─── assign_names (random) ────────────────────────────────────────


def test_assign_names_consistency_within_span() -> None:
    # Mismo role en distintos atoms del span → mismo nombre asignado.
    schema = _make_schema([("CONFLICT", [["attacker", "defender"], ["attacker", "defender"]])])
    assigner = CharacterNameAssigner(seed=42)
    out = assigner.assign_names(schema, ["Alice", "Bob"])
    atoms = out.plots_span[0].plots_atoms
    assert atoms[0].characters["attacker"] == atoms[1].characters["attacker"]
    assert atoms[0].characters["defender"] == atoms[1].characters["defender"]


def test_assign_names_empty_names_raises() -> None:
    schema = _make_schema([("CONFLICT", [["attacker", "defender"]])])
    with pytest.raises(ValueError):
        CharacterNameAssigner().assign_names(schema, [])


def test_assign_names_unknown_aoi_raises() -> None:
    schema = _make_schema([("INVENTED_AOI_XYZ", [["hero"]])])
    with pytest.raises(ValueError, match="No se encontró el AOI"):
        CharacterNameAssigner().assign_names(schema, ["Alice"])


# ─── Género explícito vs inferencia (fallback) ────────────────────


def _char(name: str, gender: str | None) -> Character:
    attrs = CharacterAttributes(valentia=3, bondad=3, astucia=3, maldad=3, carisma=3)
    return Character(name=name, attributes=attrs, gender=gender)


def test_explicit_gender_wins_over_name_inference() -> None:
    """'Bruno' infiere 'm', pero gender='f' explícito debe ganar (sin inferir)."""
    schema = _make_schema([("CONFLICT", [["attacker", "defender"]])])
    out = CharacterNameAssigner(seed=42).assign_names_by_attributes(schema, [_char("Bruno", "f")])
    assert out.character_genders is not None
    assert out.character_genders["Bruno"] == "f"


def test_missing_gender_falls_back_to_inference() -> None:
    """Sin género explícito (None), se infiere por nombre: 'Aurelia' → 'f'."""
    schema = _make_schema([("CONFLICT", [["attacker", "defender"]])])
    out = CharacterNameAssigner(seed=42).assign_names_by_attributes(schema, [_char("Aurelia", None)])
    assert out.character_genders is not None
    assert out.character_genders["Aurelia"] == "f"


def test_assign_names_allow_reuse_false_uses_unique_per_span() -> None:
    # Dos spans, sin reuso global: nombres usados en span1 no aparecen en span2.
    schema = _make_schema(
        [
            ("CONFLICT", [["attacker", "defender"]]),
            ("JOURNEY", [["traveller"]]),
        ]
    )
    assigner = CharacterNameAssigner(seed=42)
    out = assigner.assign_names(schema, ["Alice", "Bob", "Charlie"], allow_reuse=False)
    names_span1 = set(out.plots_span[0].plots_atoms[0].characters.values())
    names_span2 = set(out.plots_span[1].plots_atoms[0].characters.values())
    assert not (names_span1 & names_span2)


def test_assign_names_allow_reuse_false_insufficient_raises() -> None:
    schema = _make_schema([("CONFLICT", [["attacker", "defender", "winner"]])])
    with pytest.raises(ValueError, match="No hay suficientes nombres únicos"):
        CharacterNameAssigner().assign_names(schema, ["Alice", "Bob"], allow_reuse=False)


def test_assign_names_recycles_if_more_roles_than_names_with_reuse() -> None:
    schema = _make_schema([("CONFLICT", [["attacker", "defender", "winner"]])])
    out = CharacterNameAssigner(seed=1).assign_names(schema, ["OnlyOne"], allow_reuse=True)
    chars = out.plots_span[0].plots_atoms[0].characters
    assert all(name == "OnlyOne" for name in chars.values())


def test_convenience_function_seed_is_deterministic() -> None:
    schema = _make_schema([("CONFLICT", [["attacker", "defender"]])])
    out1 = assign_character_names(schema, ["Alice", "Bob"], seed=7)
    out2 = assign_character_names(schema, ["Alice", "Bob"], seed=7)
    assert out1.plots_span[0].plots_atoms[0].characters == out2.plots_span[0].plots_atoms[0].characters


# ─── assign_names_by_attributes ───────────────────────────────────


def test_assign_by_attributes_picks_best_match() -> None:
    schema = _make_schema([("CONFLICT", [["attacker", "defender"]])])
    chars = [
        Character(
            name="Heroic",
            attributes=CharacterAttributes(valentia=5, bondad=5, astucia=3, maldad=1, carisma=4),
        ),
        Character(
            name="Evil",
            attributes=CharacterAttributes(valentia=4, bondad=1, astucia=4, maldad=5, carisma=3),
        ),
    ]
    out = assign_character_names_by_attributes(schema, chars)
    chars_map = out.plots_span[0].plots_atoms[0].characters
    assert chars_map["attacker"] == "Evil"
    assert chars_map["defender"] == "Heroic"


def test_assign_by_attributes_empty_characters_raises() -> None:
    schema = _make_schema([("CONFLICT", [["attacker"]])])
    with pytest.raises(ValueError):
        assign_character_names_by_attributes(schema, [])


def test_assign_by_attributes_logs_debug_with_extras(caplog: pytest.LogCaptureFixture) -> None:
    schema = _make_schema([("CONFLICT", [["attacker", "defender"]])])
    chars = [
        Character(
            name="A",
            attributes=CharacterAttributes(valentia=5, bondad=5, astucia=3, maldad=1, carisma=4),
        ),
        Character(
            name="B",
            attributes=CharacterAttributes(valentia=4, bondad=1, astucia=4, maldad=5, carisma=3),
        ),
    ]
    # alembic.ini usa fileConfig (default disable_existing_loggers=True). Cuando
    # el fixture session-scope `test_database_url` corre `alembic upgrade head`,
    # los loggers existentes quedan disabled=True y dropean records sin emitirlos.
    # Re-habilitamos el logger destino y aseguramos propagación + level.
    target_logger = logging.getLogger("src.story_engine.aois.character_assigner")
    original_state = (target_logger.disabled, target_logger.propagate, target_logger.level)
    target_logger.disabled = False
    target_logger.propagate = True
    target_logger.setLevel(logging.DEBUG)
    try:
        with caplog.at_level(logging.DEBUG, logger="src.story_engine.aois.character_assigner"):
            assign_character_names_by_attributes(schema, chars)
    finally:
        target_logger.disabled, target_logger.propagate, target_logger.level = original_state
    # Hay al menos un registro estructurado por rol asignado, con la key 'distance' en extras.
    assigned_records = [r for r in caplog.records if r.message == "Personaje asignado a rol"]
    assert assigned_records, "Esperaba logs estructurados de asignación"
    for record in assigned_records:
        assert hasattr(record, "aoi")
        assert hasattr(record, "role")
        assert hasattr(record, "distance")


# ─── get_character_summary ────────────────────────────────────────


def test_get_character_summary_groups_per_aoi_and_role() -> None:
    schema = _make_schema([("CONFLICT", [["attacker", "defender"]])])
    assigned = CharacterNameAssigner(seed=1).assign_names(schema, ["Alice", "Bob"])
    summary = CharacterNameAssigner().get_character_summary(assigned)
    assert "CONFLICT" in summary
    assert set(summary["CONFLICT"].keys()) == {"attacker", "defender"}
    flat = {n for names in summary["CONFLICT"].values() for n in names}
    assert flat == {"Alice", "Bob"}

"""Tests de normalize_characters + coerce_mode4_attrs."""

from __future__ import annotations

from src.domains.stories.services.story.normalization import (
    DEFAULT_M4_ATTRIBUTE,
    coerce_mode4_attrs,
    normalize_characters,
)

# ─── normalize_characters ──────────────────────────────────────────


def test_normalize_characters_list_of_strings() -> None:
    result = normalize_characters(["Alice", "Bob"])
    assert result == [
        {"name": "Alice", "description": ""},
        {"name": "Bob", "description": ""},
    ]


def test_normalize_characters_list_of_dicts() -> None:
    raw = [
        {"name": "Alice", "description": "valiente"},
        {"name": "Bob", "description": "astuto"},
    ]
    assert normalize_characters(raw) == raw


def test_normalize_characters_mixed_strings_and_dicts() -> None:
    result = normalize_characters(["Alice", {"name": "Bob", "description": "astuto"}])
    assert result == [
        {"name": "Alice", "description": ""},
        {"name": "Bob", "description": "astuto"},
    ]


def test_normalize_characters_preserves_attributes_for_mode4() -> None:
    raw = [{"name": "Hero", "description": "", "attributes": {"valentia": 5, "bondad": 4}}]
    result = normalize_characters(raw)
    assert result[0]["attributes"] == {"valentia": 5, "bondad": 4}


def test_normalize_characters_strips_whitespace_in_names() -> None:
    result = normalize_characters(["  Alice  ", {"name": "  Bob  ", "description": "x"}])
    assert result[0]["name"] == "Alice"
    assert result[1]["name"] == "Bob"


def test_normalize_characters_filters_empty_names() -> None:
    result = normalize_characters(["", "   ", {"name": "", "description": "x"}, "Real"])
    assert result == [{"name": "Real", "description": ""}]


def test_normalize_characters_empty_list_returns_empty() -> None:
    assert normalize_characters([]) == []


def test_normalize_characters_non_list_returns_empty() -> None:
    assert normalize_characters(None) == []
    assert normalize_characters("not a list") == []
    assert normalize_characters({"name": "X"}) == []
    assert normalize_characters(42) == []


def test_normalize_characters_dict_without_description_uses_empty_string() -> None:
    result = normalize_characters([{"name": "Solo"}])
    assert result == [{"name": "Solo", "description": ""}]


def test_normalize_characters_ignores_attributes_when_not_dict() -> None:
    result = normalize_characters([{"name": "X", "description": "y", "attributes": "wrong-shape"}])
    assert "attributes" not in result[0]


# ─── coerce_mode4_attrs ────────────────────────────────────────────


def test_coerce_mode4_attrs_default_returns_all_3() -> None:
    schema = coerce_mode4_attrs(None)
    assert schema.valentia == DEFAULT_M4_ATTRIBUTE
    assert schema.bondad == DEFAULT_M4_ATTRIBUTE
    assert schema.astucia == DEFAULT_M4_ATTRIBUTE
    assert schema.maldad == DEFAULT_M4_ATTRIBUTE
    assert schema.carisma == DEFAULT_M4_ATTRIBUTE


def test_coerce_mode4_attrs_uses_provided_values() -> None:
    schema = coerce_mode4_attrs({"valentia": 5, "bondad": 2, "astucia": 4})
    assert schema.valentia == 5
    assert schema.bondad == 2
    assert schema.astucia == 4
    # No provistos -> default
    assert schema.maldad == DEFAULT_M4_ATTRIBUTE


def test_coerce_mode4_attrs_clamps_above_5() -> None:
    schema = coerce_mode4_attrs({"valentia": 10})
    assert schema.valentia == 5


def test_coerce_mode4_attrs_clamps_below_1() -> None:
    schema = coerce_mode4_attrs({"valentia": 0, "maldad": -3})
    assert schema.valentia == 1
    assert schema.maldad == 1


def test_coerce_mode4_attrs_floats_are_truncated_to_int() -> None:
    schema = coerce_mode4_attrs({"valentia": 4.7})
    assert schema.valentia == 4  # int() trunca


def test_coerce_mode4_attrs_ignores_non_numeric_values() -> None:
    schema = coerce_mode4_attrs({"valentia": "high"})
    assert schema.valentia == DEFAULT_M4_ATTRIBUTE


def test_coerce_mode4_attrs_non_dict_returns_all_defaults() -> None:
    schema = coerce_mode4_attrs("not-a-dict")
    assert schema.valentia == DEFAULT_M4_ATTRIBUTE

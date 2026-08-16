"""Tests del parseo del JSON que devuelve el LaaJ."""

from __future__ import annotations

import pytest

from src.domains.evaluation.judge_dimensions import (
    DIMENSIONS,
    JudgeParseError,
    _extract_json,
    _normalize_dimensions,
    _strip_scratchpad,
    _to_score,
)

# ─── _strip_scratchpad ────────────────────────────────────────────


def test_strip_scratchpad_removes_block() -> None:
    raw = '<scratchpad>razonamiento interno</scratchpad>\n{"sensicality": 8}'
    assert _strip_scratchpad(raw) == '{"sensicality": 8}'


def test_strip_scratchpad_no_block_returns_trimmed() -> None:
    assert _strip_scratchpad('  {"x": 1}  ') == '{"x": 1}'


def test_strip_scratchpad_empty_returns_empty() -> None:
    assert _strip_scratchpad("") == ""


# ─── _extract_json: happy paths ───────────────────────────────────


def test_extract_json_plain_object() -> None:
    out = _extract_json('{"sensicality": 8, "novelty": 7}')
    assert out == {"sensicality": 8, "novelty": 7}


def test_extract_json_with_markdown_fence() -> None:
    raw = '```json\n{"sensicality": 8}\n```'
    assert _extract_json(raw) == {"sensicality": 8}


def test_extract_json_with_surrounding_garbage_via_brace_matching() -> None:
    raw = 'aca hay texto antes {"sensicality": 8} y despues'
    assert _extract_json(raw) == {"sensicality": 8}


def test_extract_json_with_scratchpad_and_fence() -> None:
    raw = '<scratchpad>...</scratchpad>\n```json\n{"novelty": 5}\n```'
    assert _extract_json(raw) == {"novelty": 5}


# ─── _extract_json: error paths ───────────────────────────────────


def test_extract_json_no_object_raises_judge_parse_error() -> None:
    with pytest.raises(JudgeParseError, match="Could not extract"):
        _extract_json("no hay json en este texto")


def test_extract_json_malformed_raises() -> None:
    with pytest.raises(JudgeParseError):
        _extract_json('{"sensicality": 8, "novelty"')  # comilla sin cerrar


def test_judge_parse_error_is_value_error_subclass() -> None:
    """Preserva backward compat para callers con `except ValueError`."""
    assert issubclass(JudgeParseError, ValueError)


# ─── _to_score: normalizacion ─────────────────────────────────────


def test_to_score_int_in_range_passthrough() -> None:
    assert _to_score(7) == 7


def test_to_score_float_rounds() -> None:
    assert _to_score(7.6) == 8
    assert _to_score(7.4) == 7


def test_to_score_string_castable() -> None:
    assert _to_score("8") == 8


def test_to_score_clamps_above_max() -> None:
    assert _to_score(15) == 10


def test_to_score_clamps_below_min() -> None:
    assert _to_score(-3) == 1


def test_to_score_non_numeric_returns_none() -> None:
    assert _to_score("nada") is None
    assert _to_score(None) is None


# ─── _normalize_dimensions ────────────────────────────────────────


def test_normalize_dimensions_returns_all_5_keys() -> None:
    raw = dict.fromkeys(DIMENSIONS, 5)
    out = _normalize_dimensions(raw)
    assert set(out.keys()) == set(DIMENSIONS)


def test_normalize_dimensions_missing_dim_becomes_none() -> None:
    raw = {"sensicality": 8}  # solo 1 de las 5
    out = _normalize_dimensions(raw)
    assert out["sensicality"] == 8
    for dim in DIMENSIONS:
        if dim != "sensicality":
            assert out[dim] is None


def test_normalize_dimensions_extra_keys_ignored() -> None:
    raw = dict.fromkeys(DIMENSIONS, 5)
    raw["dimension_inventada"] = 10
    out = _normalize_dimensions(raw)
    assert "dimension_inventada" not in out

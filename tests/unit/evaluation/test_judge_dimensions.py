"""Tests del schema HumanRubricEvaluationRequest + constantes de scoring."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from src.api.global_schemas import RUBRIC_CRITERIA_KEYS, HumanRubricEvaluationRequest
from src.domains.evaluation.judge_dimensions import DIMENSIONS, SCORE_MAX, SCORE_MIN

# ─── Constantes (regression contra hardcoded values) ───────────────


def test_score_bounds_are_1_to_10() -> None:
    assert SCORE_MIN == 1
    assert SCORE_MAX == 10


def test_rubric_criteria_keys_match_judge_dimensions() -> None:
    """RUBRIC_CRITERIA_KEYS (schema FE) y DIMENSIONS (LaaJ) son las mismas 5."""
    assert set(RUBRIC_CRITERIA_KEYS) == set(DIMENSIONS)


# ─── HumanRubricEvaluationRequest.scores ───────────────────────────


def _valid_scores() -> dict[str, int]:
    return dict.fromkeys(RUBRIC_CRITERIA_KEYS, 5)


def test_valid_scores_pass() -> None:
    req = HumanRubricEvaluationRequest(scores=_valid_scores())
    assert all(req.scores[k] == 5 for k in RUBRIC_CRITERIA_KEYS)


def test_missing_dimension_raises_validation_error() -> None:
    bad = _valid_scores()
    bad.pop("novelty")
    with pytest.raises(ValidationError, match="Falta la puntuación para: novelty"):
        HumanRubricEvaluationRequest(scores=bad)


def test_score_above_max_raises() -> None:
    bad = _valid_scores()
    bad["novelty"] = 11
    with pytest.raises(ValidationError, match="entre 1 y 10"):
        HumanRubricEvaluationRequest(scores=bad)


def test_score_below_min_raises() -> None:
    bad = _valid_scores()
    bad["novelty"] = 0
    with pytest.raises(ValidationError, match="entre 1 y 10"):
        HumanRubricEvaluationRequest(scores=bad)


def test_non_numeric_score_raises() -> None:
    bad = _valid_scores()
    bad["novelty"] = "no-numero"  # type: ignore[assignment]
    with pytest.raises(ValidationError, match="debe ser un número"):
        HumanRubricEvaluationRequest(scores=bad)


def test_float_score_gets_rounded_to_int() -> None:
    """Pydantic acepta float y el validator castea a int via round."""
    scores = _valid_scores()
    scores["novelty"] = 7.6  # type: ignore[assignment]
    req = HumanRubricEvaluationRequest(scores=scores)
    assert req.scores["novelty"] == 8


# ─── story_source validation ──────────────────────────────────────


def test_story_source_accepts_known_values() -> None:
    for source in ("requerimiento", "evaluadores", None):
        req = HumanRubricEvaluationRequest(scores=_valid_scores(), story_source=source)
        assert req.story_source == source


def test_story_source_rejects_unknown_value() -> None:
    with pytest.raises(ValidationError, match="story_source debe ser"):
        HumanRubricEvaluationRequest(scores=_valid_scores(), story_source="otro")


# ─── run_id sanitization ──────────────────────────────────────────


def test_run_id_rejects_path_traversal() -> None:
    for evil in ("../etc", "a/b", "a\\b", "x\0y"):
        with pytest.raises(ValidationError, match="run_id inválido"):
            HumanRubricEvaluationRequest(scores=_valid_scores(), run_id=evil)


def test_run_id_strips_whitespace_and_accepts_empty_as_none() -> None:
    req = HumanRubricEvaluationRequest(scores=_valid_scores(), run_id="  ")
    assert req.run_id is None

"""Tests de rank_candidates (selection policies)."""

from __future__ import annotations

import pytest

from src.domains.evaluation.judge_dimensions import DIMENSIONS
from src.domains.evaluation.selection_policies import rank_candidates


def _make_candidate(cid: str, scores: dict[str, int]) -> dict:
    """Helper: candidato con la dimension shape esperada."""
    return {
        "candidate_id": cid,
        "evaluation": {"dimensions": {dim: scores.get(dim, 5) for dim in DIMENSIONS}},
    }


def _uniform(value: int) -> dict[str, int]:
    return dict.fromkeys(DIMENSIONS, value)


# ─── happy paths ──────────────────────────────────────────────────


def test_rank_single_candidate_wins() -> None:
    cand = _make_candidate("c1", _uniform(5))
    result = rank_candidates([cand])

    assert result["policies"] == ["mean"]
    assert result["winners"]["mean"]["candidate_id"] == "c1"
    assert result["winners"]["mean"]["policy_score"] == 5.0


def test_rank_mean_picks_highest_average() -> None:
    cands = [
        _make_candidate("low", _uniform(3)),
        _make_candidate("high", _uniform(9)),
        _make_candidate("mid", _uniform(6)),
    ]
    result = rank_candidates(cands)

    assert result["winners"]["mean"]["candidate_id"] == "high"
    assert result["rankings"]["mean"][0]["candidate_id"] == "high"
    assert result["rankings"]["mean"][-1]["candidate_id"] == "low"


def test_rank_weighted_uses_normalized_weights() -> None:
    cands = [
        _make_candidate("nov_high", {"novelty": 10, "sensicality": 1, "pragmaticality": 1}),
        _make_candidate("sens_high", {"novelty": 1, "sensicality": 10, "pragmaticality": 1}),
    ]
    # Mas peso a novelty -> gana nov_high.
    weights = dict.fromkeys(DIMENSIONS, 0.0)
    weights["novelty"] = 1.0
    weights["sensicality"] = 0.0  # 0 explicito para no afectar

    result = rank_candidates(cands, policies=["weighted"], weighted_policy_weights=weights)

    assert result["winners"]["weighted"]["candidate_id"] == "nov_high"


def test_rank_multiple_policies_returns_both() -> None:
    cands = [_make_candidate("c1", _uniform(5)), _make_candidate("c2", _uniform(7))]
    weights = dict.fromkeys(DIMENSIONS, 1.0)

    result = rank_candidates(cands, policies=["mean", "weighted"], weighted_policy_weights=weights)

    assert set(result["policies"]) == {"mean", "weighted"}
    assert "mean" in result["winners"]
    assert "weighted" in result["winners"]


def test_rank_weighted_weights_get_normalized() -> None:
    cands = [_make_candidate("c1", _uniform(8))]
    weights = dict.fromkeys(DIMENSIONS, 1.0)  # all equal -> normalized to 1/5 each

    result = rank_candidates(cands, policies=["weighted"], weighted_policy_weights=weights)

    normalized = result["weighted_policy_weights_normalized"]
    assert normalized is not None
    # Cada peso normalizado = 1/5 = 0.2.
    for dim in DIMENSIONS:
        assert normalized[dim] == pytest.approx(0.2)


# ─── error paths ──────────────────────────────────────────────────


def test_rank_empty_candidates_raises() -> None:
    with pytest.raises(ValueError, match="No candidates provided"):
        rank_candidates([])


def test_rank_weighted_without_weights_raises() -> None:
    cands = [_make_candidate("c1", _uniform(5))]
    with pytest.raises(ValueError, match="weighted_policy_weights is missing"):
        rank_candidates(cands, policies=["weighted"])


def test_rank_weighted_missing_dim_in_weights_raises() -> None:
    cands = [_make_candidate("c1", _uniform(5))]
    # Falta una dim
    weights = dict.fromkeys(DIMENSIONS, 1.0)
    del weights["novelty"]
    with pytest.raises(ValueError, match="Missing weight for 'novelty'"):
        rank_candidates(cands, policies=["weighted"], weighted_policy_weights=weights)


def test_rank_weighted_zero_total_weights_raises() -> None:
    cands = [_make_candidate("c1", _uniform(5))]
    weights = dict.fromkeys(DIMENSIONS, 0.0)
    with pytest.raises(ValueError, match="positive value"):
        rank_candidates(cands, policies=["weighted"], weighted_policy_weights=weights)


def test_rank_unsupported_policy_raises() -> None:
    cands = [_make_candidate("c1", _uniform(5))]
    with pytest.raises(ValueError, match="Unsupported policies"):
        rank_candidates(cands, policies=["random"])


def test_rank_empty_policies_defaults_to_mean() -> None:
    cands = [_make_candidate("c1", _uniform(5))]
    result = rank_candidates(cands, policies=[])
    assert result["policies"] == ["mean"]


def test_rank_dimension_none_treated_as_missing() -> None:
    """Candidato con dimension None no se cae; mean ignora la None."""
    cand = {
        "candidate_id": "c1",
        "evaluation": {"dimensions": {**_uniform(8), "novelty": None}},
    }
    result = rank_candidates([cand])
    # Mean = (8+8+8+8) / 4 = 8 (ignora novelty=None).
    assert result["winners"]["mean"]["policy_score"] == 8.0


def test_rank_all_dimensions_none_returns_none_score() -> None:
    cand = {
        "candidate_id": "c1",
        "evaluation": {"dimensions": dict.fromkeys(DIMENSIONS)},
    }
    result = rank_candidates([cand])
    assert result["winners"]["mean"]["policy_score"] is None

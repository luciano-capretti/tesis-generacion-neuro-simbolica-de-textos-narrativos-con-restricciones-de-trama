"""Tests del PairEvaluationsRepository.upsert_dimension_scores.

Defiende la normalizacion de scores_a/scores_b (JSONB) a
pair_dimension_scores (10 filas relacionales por eval).
"""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.core.db.enums import JudgeDimension, PairSide
from src.core.db.models import PairDimensionScore, PairEvaluation, StoryPair
from src.domains.stories.repositories.pair_evaluation_repository import (
    PairEvaluationsRepository,
)

CANONICAL_SCORES_A: dict[JudgeDimension, int] = {
    JudgeDimension.NOVELTY: 7,
    JudgeDimension.SENSICALITY: 8,
    JudgeDimension.PRAGMATICALITY: 6,
    JudgeDimension.CIERRE_RESOLUCION: 9,
    JudgeDimension.DESARROLLO_PERSONAJES: 5,
}
CANONICAL_SCORES_B: dict[JudgeDimension, int] = {
    JudgeDimension.NOVELTY: 4,
    JudgeDimension.SENSICALITY: 3,
    JudgeDimension.PRAGMATICALITY: 2,
    JudgeDimension.CIERRE_RESOLUCION: 1,
    JudgeDimension.DESARROLLO_PERSONAJES: 6,
}

# ──────────────────────────────────────────────────────────────────────────────
# TEST · pair evaluation repository
# ──────────────────────────────────────────────────────────────────────────────


def _make_pair_eval(db: Session) -> PairEvaluation:
    """Helper: crea StoryPair + PairEvaluation minimal para los tests."""
    pair = StoryPair(
        preset_id="test-preset",
        pair_type="0v3",
        a_mode="0",
        b_mode="3",
    )
    db.add(pair)
    db.flush()
    pe = PairEvaluation(pair_id=pair.id)
    db.add(pe)
    db.flush()
    return pe


def test_upsert_inserts_10_rows(db_session: Session) -> None:
    pe = _make_pair_eval(db_session)
    repo = PairEvaluationsRepository()
    repo.upsert_dimension_scores(
        db_session,
        pair_evaluation_id=pe.id,
        scores_a=CANONICAL_SCORES_A,
        scores_b=CANONICAL_SCORES_B,
    )
    db_session.commit()

    rows = db_session.scalars(select(PairDimensionScore).where(PairDimensionScore.pair_evaluation_id == pe.id)).all()
    assert len(rows) == 10
    a_count = sum(1 for r in rows if r.side == PairSide.A)
    b_count = sum(1 for r in rows if r.side == PairSide.B)
    assert a_count == 5
    assert b_count == 5


def test_upsert_replaces_on_reupsert(db_session: Session) -> None:
    pe = _make_pair_eval(db_session)
    repo = PairEvaluationsRepository()
    repo.upsert_dimension_scores(
        db_session,
        pair_evaluation_id=pe.id,
        scores_a=CANONICAL_SCORES_A,
        scores_b=CANONICAL_SCORES_B,
    )
    db_session.commit()

    new_a: dict[JudgeDimension, int] = dict.fromkeys(JudgeDimension, 10)
    new_b: dict[JudgeDimension, int] = dict.fromkeys(JudgeDimension, 1)
    repo.upsert_dimension_scores(
        db_session,
        pair_evaluation_id=pe.id,
        scores_a=new_a,
        scores_b=new_b,
    )
    db_session.commit()

    rows = db_session.scalars(select(PairDimensionScore).where(PairDimensionScore.pair_evaluation_id == pe.id)).all()
    assert len(rows) == 10
    assert {r.score for r in rows if r.side == PairSide.A} == {10}
    assert {r.score for r in rows if r.side == PairSide.B} == {1}


def test_get_scores_dicts_reconstructs_contract_shape(db_session: Session) -> None:
    pe = _make_pair_eval(db_session)
    repo = PairEvaluationsRepository()
    repo.upsert_dimension_scores(
        db_session,
        pair_evaluation_id=pe.id,
        scores_a=CANONICAL_SCORES_A,
        scores_b=CANONICAL_SCORES_B,
    )
    db_session.commit()

    a, b = repo.get_scores_dicts(db_session, pair_evaluation_id=pe.id)
    assert a == {dim.value: score for dim, score in CANONICAL_SCORES_A.items()}
    assert b == {dim.value: score for dim, score in CANONICAL_SCORES_B.items()}


@pytest.mark.parametrize("bad_score", [0, 11, -1, 100])
def test_check_score_out_of_range_raises(db_session: Session, bad_score: int) -> None:
    pe = _make_pair_eval(db_session)
    bad_scores = dict(CANONICAL_SCORES_A)
    bad_scores[JudgeDimension.NOVELTY] = bad_score

    repo = PairEvaluationsRepository()
    with pytest.raises(IntegrityError):
        repo.upsert_dimension_scores(
            db_session,
            pair_evaluation_id=pe.id,
            scores_a=bad_scores,
            scores_b=CANONICAL_SCORES_B,
        )
        db_session.commit()
    db_session.rollback()


def test_fk_cascade_drops_dim_scores_on_pair_eval_delete(db_session: Session) -> None:
    pe = _make_pair_eval(db_session)
    PairEvaluationsRepository().upsert_dimension_scores(
        db_session,
        pair_evaluation_id=pe.id,
        scores_a=CANONICAL_SCORES_A,
        scores_b=CANONICAL_SCORES_B,
    )
    db_session.commit()
    pe_id = pe.id

    db_session.delete(pe)
    db_session.commit()

    remaining = db_session.scalars(
        select(PairDimensionScore).where(PairDimensionScore.pair_evaluation_id == pe_id)
    ).all()
    assert remaining == []


def test_upsert_for_unknown_pair_eval_raises(db_session: Session) -> None:
    """FK constraint protege contra inserts huerfanos."""
    repo = PairEvaluationsRepository()
    with pytest.raises(IntegrityError):
        repo.upsert_dimension_scores(
            db_session,
            pair_evaluation_id=uuid.uuid4(),
            scores_a=CANONICAL_SCORES_A,
            scores_b=CANONICAL_SCORES_B,
        )
        db_session.commit()
    db_session.rollback()

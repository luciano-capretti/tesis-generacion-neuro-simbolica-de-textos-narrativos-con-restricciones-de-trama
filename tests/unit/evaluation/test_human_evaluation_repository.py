"""Tests del HumanEvaluationRepository.upsert_dimension_scores.

Defiende la normalizacion de payload_json.scores (JSONB) a
human_evaluation_dimension_scores (5 filas relacionales por eval).
"""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.core.db.enums import JudgeDimension
from src.core.db.models import HumanEvaluationDimensionScore, HumanEvaluationRecord
from src.domains.evaluation.repositories.human_evaluation_repository import (
    HumanEvaluationRepository,
)

CANONICAL_SCORES: dict[JudgeDimension, int] = {
    JudgeDimension.NOVELTY: 7,
    JudgeDimension.SENSICALITY: 8,
    JudgeDimension.PRAGMATICALITY: 6,
    JudgeDimension.CIERRE_RESOLUCION: 9,
    JudgeDimension.DESARROLLO_PERSONAJES: 5,
}

PAYLOAD_AUDIT_FIELDS = {
    "source": "human_rubric",
    "saved_at": "2026-05-17T22:00:00+00:00",
    "scores": {dim.value: 5 for dim in JudgeDimension},
    "average": 5.0,
    "document_snapshot": {"title": "Test doc"},
}

# ──────────────────────────────────────────────────────────────────────────────
# TEST · human evaluation repository
# ──────────────────────────────────────────────────────────────────────────────


def _make_record(db: Session, user_factory) -> HumanEvaluationRecord:
    user = user_factory(email=f"u-{uuid.uuid4().hex[:8]}@example.com")
    repo = HumanEvaluationRepository()
    row = repo.create(
        db,
        user_id=user.id,
        run_id=f"test-run-{uuid.uuid4().hex[:8]}",
        payload_json=dict(PAYLOAD_AUDIT_FIELDS),
    )
    db.flush()
    return row


def test_upsert_inserts_5_rows(db_session: Session, user_factory) -> None:
    row = _make_record(db_session, user_factory)
    repo = HumanEvaluationRepository()
    repo.upsert_dimension_scores(
        db_session,
        human_evaluation_id=row.id,
        scores=CANONICAL_SCORES,
    )
    db_session.commit()

    rows = db_session.scalars(
        select(HumanEvaluationDimensionScore).where(HumanEvaluationDimensionScore.human_evaluation_id == row.id)
    ).all()
    assert len(rows) == 5
    assert {r.dimension for r in rows} == set(JudgeDimension)


def test_upsert_replaces_on_reupsert(db_session: Session, user_factory) -> None:
    row = _make_record(db_session, user_factory)
    repo = HumanEvaluationRepository()
    repo.upsert_dimension_scores(db_session, human_evaluation_id=row.id, scores=CANONICAL_SCORES)
    db_session.commit()

    new_scores: dict[JudgeDimension, int] = dict.fromkeys(JudgeDimension, 10)
    repo.upsert_dimension_scores(db_session, human_evaluation_id=row.id, scores=new_scores)
    db_session.commit()

    rows = db_session.scalars(
        select(HumanEvaluationDimensionScore).where(HumanEvaluationDimensionScore.human_evaluation_id == row.id)
    ).all()
    assert len(rows) == 5
    assert {r.score for r in rows} == {10}


def test_payload_json_preserves_audit_fields(db_session: Session, user_factory) -> None:
    """`payload_json` queda intacto despues del upsert de dim_scores
    (audit trail con document_snapshot, saved_at, source, etc.)."""
    row = _make_record(db_session, user_factory)
    HumanEvaluationRepository().upsert_dimension_scores(
        db_session,
        human_evaluation_id=row.id,
        scores=CANONICAL_SCORES,
    )
    db_session.commit()

    refreshed = db_session.get(HumanEvaluationRecord, row.id)
    assert refreshed is not None
    assert refreshed.payload_json["source"] == "human_rubric"
    assert refreshed.payload_json["saved_at"] == "2026-05-17T22:00:00+00:00"
    assert "document_snapshot" in refreshed.payload_json
    assert refreshed.payload_json["document_snapshot"]["title"] == "Test doc"


def test_get_scores_dict_reconstructs_contract_shape(db_session: Session, user_factory) -> None:
    row = _make_record(db_session, user_factory)
    repo = HumanEvaluationRepository()
    repo.upsert_dimension_scores(db_session, human_evaluation_id=row.id, scores=CANONICAL_SCORES)
    db_session.commit()

    result = repo.get_scores_dict(db_session, human_evaluation_id=row.id)
    assert result == {dim.value: score for dim, score in CANONICAL_SCORES.items()}


@pytest.mark.parametrize("bad_score", [0, 11, -1, 100])
def test_check_score_out_of_range_raises(db_session: Session, user_factory, bad_score: int) -> None:
    row = _make_record(db_session, user_factory)
    bad_scores = dict(CANONICAL_SCORES)
    bad_scores[JudgeDimension.NOVELTY] = bad_score

    repo = HumanEvaluationRepository()
    with pytest.raises(IntegrityError):
        repo.upsert_dimension_scores(db_session, human_evaluation_id=row.id, scores=bad_scores)
        db_session.commit()
    db_session.rollback()


def test_fk_cascade_drops_dim_scores_on_record_delete(db_session: Session, user_factory) -> None:
    row = _make_record(db_session, user_factory)
    HumanEvaluationRepository().upsert_dimension_scores(
        db_session,
        human_evaluation_id=row.id,
        scores=CANONICAL_SCORES,
    )
    db_session.commit()
    row_id = row.id

    db_session.delete(row)
    db_session.commit()

    remaining = db_session.scalars(
        select(HumanEvaluationDimensionScore).where(HumanEvaluationDimensionScore.human_evaluation_id == row_id)
    ).all()
    assert remaining == []

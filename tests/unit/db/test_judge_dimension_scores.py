"""Round-trip + integridad de `judge_dimension_scores` (PR-DB3 / migration 0023).

Cubre:
- CRUD basico (insertar 5 filas + leer via relationship).
- FK CASCADE: borrar judge_evaluation borra los 5 scores.
- UNIQUE por PK compuesta: duplicar (judge_evaluation_id, dimension) rechaza.
- CHECK score range: score=0 y score=11 rechazan.
"""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.core.db.enums import JudgeDimension
from src.core.db.models import JudgeDimensionScore, JudgeEvaluation, StoryGeneration

# ──────────────────────────────────────────────────────────────────────────────
# TEST · judge dimension scores
# ──────────────────────────────────────────────────────────────────────────────


def _make_story_and_eval(db: Session, user_factory) -> JudgeEvaluation:
    user = user_factory(email=f"u-{uuid.uuid4().hex[:8]}@example.com")
    gen = StoryGeneration(
        user_id=user.id,
        run_id=f"jds-{uuid.uuid4().hex[:8]}",
        request_json={},
        llm_response_json={},
        story_text="cuento",
        mode_id="0",
        source="requerimiento",
    )
    db.add(gen)
    db.flush()
    eval_row = JudgeEvaluation(
        story_generation_id=gen.id,
        run_id=gen.run_id,
        source="requerimiento",
        judge_model="gemini-3.1-pro-preview",
        payload_json={"dummy": True},
    )
    db.add(eval_row)
    db.flush()
    return eval_row


def test_insert_five_dims_roundtrip(db_session: Session, user_factory) -> None:
    eval_row = _make_story_and_eval(db_session, user_factory)
    for dim in JudgeDimension:
        db_session.add(
            JudgeDimensionScore(
                judge_evaluation_id=eval_row.id,
                dimension=dim,
                score=7,
                explanation="ok",
                missing_for_excellence="mas profundidad",
            )
        )
    db_session.commit()

    rows = db_session.scalars(
        select(JudgeDimensionScore).where(JudgeDimensionScore.judge_evaluation_id == eval_row.id)
    ).all()
    assert len(rows) == 5
    assert {r.dimension for r in rows} == set(JudgeDimension)


def test_fk_cascade_deletes_scores(db_session: Session, user_factory) -> None:
    eval_row = _make_story_and_eval(db_session, user_factory)
    db_session.add(
        JudgeDimensionScore(
            judge_evaluation_id=eval_row.id,
            dimension=JudgeDimension.NOVELTY,
            score=5,
        )
    )
    db_session.commit()

    db_session.delete(eval_row)
    db_session.commit()

    remaining = db_session.scalars(
        select(JudgeDimensionScore).where(JudgeDimensionScore.judge_evaluation_id == eval_row.id)
    ).all()
    assert remaining == []


def test_duplicate_dimension_rejected(db_session: Session, user_factory) -> None:
    eval_row = _make_story_and_eval(db_session, user_factory)
    db_session.add(
        JudgeDimensionScore(
            judge_evaluation_id=eval_row.id,
            dimension=JudgeDimension.SENSICALITY,
            score=8,
        )
    )
    db_session.add(
        JudgeDimensionScore(
            judge_evaluation_id=eval_row.id,
            dimension=JudgeDimension.SENSICALITY,
            score=9,
        )
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


@pytest.mark.parametrize("bad_score", [0, 11, -1, 99])
def test_score_out_of_range_rejected(db_session: Session, user_factory, bad_score: int) -> None:
    eval_row = _make_story_and_eval(db_session, user_factory)
    db_session.add(
        JudgeDimensionScore(
            judge_evaluation_id=eval_row.id,
            dimension=JudgeDimension.NOVELTY,
            score=bad_score,
        )
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

"""Invariante story_pairs: (story_a_id NULL) = (story_b_id NULL).

Un par esta completo (ambos cuentos) o vacio (cancelacion / cleanup).
Nunca medio fantasma con un solo cuento.
"""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.core.db.models.pairing_models import StoryPair
from src.core.db.models.story_models import StoryGeneration

# ──────────────────────────────────────────────────────────────────────────────
# TEST · pair invariant
# ──────────────────────────────────────────────────────────────────────────────


def _make_eval_public_gen(db: Session, mode: str) -> StoryGeneration:
    gen = StoryGeneration(
        user_id=None,
        run_id=f"pair-{uuid.uuid4().hex[:8]}",
        request_json={},
        llm_response_json={},
        story_text="cuento",
        mode_id=mode,
        source="evaluator_public",
    )
    db.add(gen)
    db.flush()
    return gen


def test_pair_with_a_but_no_b_violates_check(db_session: Session) -> None:
    a = _make_eval_public_gen(db_session, "0")
    pair = StoryPair(
        preset_id="test-preset",
        pair_type="0v3",
        story_a_id=a.id,
        story_b_id=None,
        a_mode="0",
        b_mode="3",
    )
    db_session.add(pair)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_pair_with_both_null_is_valid(db_session: Session) -> None:
    pair = StoryPair(
        preset_id="test-preset",
        pair_type="0v4",
        story_a_id=None,
        story_b_id=None,
        a_mode="0",
        b_mode="4",
    )
    db_session.add(pair)
    db_session.commit()


def test_pair_with_both_set_is_valid(db_session: Session) -> None:
    a = _make_eval_public_gen(db_session, "3")
    b = _make_eval_public_gen(db_session, "4")
    pair = StoryPair(
        preset_id="test-preset",
        pair_type="3v4",
        story_a_id=a.id,
        story_b_id=b.id,
        a_mode="3",
        b_mode="4",
    )
    db_session.add(pair)
    db_session.commit()

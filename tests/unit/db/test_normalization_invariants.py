"""Invariants del refactor de normalizacion (PR-NORM1/2/3).

Cubre los CHECK constraints que NO estan cubiertos en otros tests:
- `anchor_end > anchor_start` en story_annotations + llm_text_suggestions
  (migration 0038, PR-NORM2 review fix).
- `anchor_start >= 0` en ambas (defiende contra valores negativos).

CHECKs `score 1..10` de las 3 tablas dim_scores estan cubiertos en:
- `tests/unit/db/test_judge_dimension_scores.py`
- `tests/unit/evaluation/test_pair_evaluation_repository.py`
- `tests/unit/evaluation/test_human_evaluation_repository.py`

FK CASCADE de pair_dim_scores cubierto en
`test_pair_evaluation_repository.py:test_fk_cascade_drops_dim_scores_on_pair_eval_delete`.
"""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

# ──────────────────────────────────────────────────────────────────────────────
# TEST · normalization invariants
# ──────────────────────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("anchor_start", "anchor_end", "reason"),
    [
        (10, 5, "end < start"),
        (5, 5, "end == start"),
        (-1, 10, "start negativo"),
    ],
)
def test_story_annotations_anchor_range_check(
    db_session: Session, anchor_start: int, anchor_end: int, reason: str
) -> None:
    """Migration 0038: CHECK `anchor_start >= 0 AND anchor_end > anchor_start`."""
    with pytest.raises(IntegrityError):
        db_session.execute(
            text(
                "INSERT INTO story_annotations "
                "(id, story_document_id, kind, anchor_start, anchor_end) "
                "VALUES (:id, :doc, 'highlight', :s, :e)"
            ),
            {"id": uuid.uuid4(), "doc": uuid.uuid4(), "s": anchor_start, "e": anchor_end},
        )
        db_session.commit()
    db_session.rollback()


@pytest.mark.parametrize(
    ("anchor_start", "anchor_end", "reason"),
    [
        (10, 5, "end < start"),
        (5, 5, "end == start"),
        (-1, 10, "start negativo"),
    ],
)
def test_llm_text_suggestions_anchor_range_check(
    db_session: Session, anchor_start: int, anchor_end: int, reason: str
) -> None:
    """Migration 0038 (PR-NORM2 review fix): mismo CHECK en suggestions."""
    with pytest.raises(IntegrityError):
        db_session.execute(
            text(
                "INSERT INTO llm_text_suggestions "
                "(id, story_document_id, anchor_start, anchor_end, status) "
                "VALUES (:id, :doc, :s, :e, 'pending')"
            ),
            {"id": uuid.uuid4(), "doc": uuid.uuid4(), "s": anchor_start, "e": anchor_end},
        )
        db_session.commit()
    db_session.rollback()


def test_story_annotations_valid_anchor_passes(db_session: Session, user_factory) -> None:
    """Sanidad: un anchor valido (0, 100) NO debe romper el CHECK.

    Insert con FK real a un documento creado en el mismo test (en vez de
    UUID inventado + assert sobre string del error). Asi el test queda
    invariante al wording del IntegrityError (code review PR-NORM4).
    """
    from src.core.db.models import StoryDocument

    user = user_factory(email=f"anchor-{uuid.uuid4().hex[:8]}@test", password="Lucho2026")
    doc = StoryDocument(
        user_id=user.id,
        run_id=f"run-{uuid.uuid4().hex[:10]}",
        title="t",
        body_plain="hola",
        body_editor_json={},
    )
    db_session.add(doc)
    db_session.flush()

    # Si el CHECK rechazara un anchor valido, esto raiseria IntegrityError.
    db_session.execute(
        text(
            "INSERT INTO story_annotations "
            "(id, story_document_id, kind, anchor_start, anchor_end) "
            "VALUES (:id, :doc, 'highlight', 0, 100)"
        ),
        {"id": uuid.uuid4(), "doc": doc.id},
    )
    db_session.commit()

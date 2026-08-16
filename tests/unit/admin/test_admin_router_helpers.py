"""Tests para los helpers del router admin (en src/api/routers/admin.py).

Carry-over del code review de PR-DB3: defender el early-return de
`_judge_avgs_by_story` cuando recibe lista vacia (evita query inutil).
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from src.api.routers.admin import _judge_avgs_by_story

# ──────────────────────────────────────────────────────────────────────────────
# TEST · admin router helpers
# ──────────────────────────────────────────────────────────────────────────────


def test_judge_avgs_by_story_empty_list_returns_empty_dict(db_session: Session) -> None:
    assert _judge_avgs_by_story(db_session, []) == {}

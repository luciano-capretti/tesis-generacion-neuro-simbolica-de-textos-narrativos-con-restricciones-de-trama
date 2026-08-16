"""Cada Python StrEnum de src/core/db/enums.py coincide 1:1 con el PG ENUM.

Si alguien agrega un valor al enum Python sin tocar la migration (o vice
versa), este test rompe antes de que llegue a prod.
"""

from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.orm import Session

from src.core.db.enums import (
    JudgeDimension,
    PairSide,
    PairType,
    RevisionAuthorKind,
    StoryMode,
    StorySource,
)

_PAIRS = (
    ("story_source", StorySource),
    ("story_mode", StoryMode),
    ("pair_type", PairType),
    ("revision_author_kind", RevisionAuthorKind),
    ("judge_dimension", JudgeDimension),  # PR-DB3
    ("pair_side", PairSide),  # PR-NORM1
)

# ──────────────────────────────────────────────────────────────────────────────
# TEST · enums PG sync
# ──────────────────────────────────────────────────────────────────────────────


def _pg_enum_values(db: Session, name: str) -> set[str]:
    rows = db.execute(
        text("SELECT e.enumlabel FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid WHERE t.typname = :name"),
        {"name": name},
    ).all()
    return {row.enumlabel for row in rows}


def test_pg_enums_match_python_strenums(db_session: Session) -> None:
    for pg_name, enum_cls in _PAIRS:
        pg_values = _pg_enum_values(db_session, pg_name)
        py_values = {m.value for m in enum_cls}
        assert pg_values == py_values, f"Drift en ENUM {pg_name}: PG={pg_values} vs Python={py_values}"

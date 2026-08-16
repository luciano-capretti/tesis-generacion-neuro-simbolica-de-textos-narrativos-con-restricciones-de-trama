"""Tests del backfill de migration 0041 — la query SQL que rellena
story_generations.temperature desde request_json['temperature'].

La query filtra por (a) clave presente, (b) jsonb_typeof = 'number',
(c) valor en rango [0, 2]. Verificamos que respeta esos 3 filtros sobre
shapes raros del JSONB legacy.
"""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from src.core.db.enums import StorySource
from src.core.db.models import StoryGeneration

# Subset de la query del upgrade() en 0041 (idempotente; corre solo si
# temperature IS NULL para no pisar valores ya backfileados).
BACKFILL_SQL = text(
    """
    UPDATE story_generations
    SET temperature = (request_json->>'temperature')::numeric
    WHERE temperature IS NULL
      AND request_json ? 'temperature'
      AND jsonb_typeof(request_json->'temperature') = 'number'
      AND (request_json->>'temperature')::numeric BETWEEN 0 AND 2
    """
)

# ──────────────────────────────────────────────────────────────────────────────
# TEST · temperature backfill
# ──────────────────────────────────────────────────────────────────────────────


def _add_gen(db: Session, request_json: dict) -> uuid.UUID:
    # EVALUATOR_PUBLIC permite user_id=NULL (los flows con user_id requieren
    # row en users, complejo de setup; este source basta para probar el SQL).
    row = StoryGeneration(
        run_id=f"r-{uuid.uuid4().hex[:12]}",
        request_json=request_json,
        llm_response_json={},
        source=StorySource.EVALUATOR_PUBLIC,
        temperature=None,
    )
    db.add(row)
    db.flush()
    return row.id


def _read_temperature(db: Session, gen_id: uuid.UUID) -> float | None:
    row = db.get(StoryGeneration, gen_id)
    return float(row.temperature) if row.temperature is not None else None


def test_backfill_populates_valid_number(db_session: Session) -> None:
    """Caso happy: temperature=0.7 en JSONB → 0.7000 en columna."""
    gid = _add_gen(db_session, {"temperature": 0.7, "plot": "x"})
    db_session.execute(BACKFILL_SQL)
    db_session.flush()
    assert _read_temperature(db_session, gid) == pytest.approx(0.7)


def test_backfill_preserves_4_decimals(db_session: Session) -> None:
    """Preset trae 0.6666 → columna NUMERIC(5,4) preserva exactos 4 decimales."""
    gid = _add_gen(db_session, {"temperature": 0.6666})
    db_session.execute(BACKFILL_SQL)
    db_session.flush()
    assert _read_temperature(db_session, gid) == pytest.approx(0.6666, abs=1e-5)


def test_backfill_skips_missing_key(db_session: Session) -> None:
    """request_json sin la clave 'temperature' → columna queda NULL."""
    gid = _add_gen(db_session, {"plot": "x"})
    db_session.execute(BACKFILL_SQL)
    db_session.flush()
    assert _read_temperature(db_session, gid) is None


def test_backfill_skips_null_value(db_session: Session) -> None:
    """temperature=null en JSONB → jsonb_typeof='null', no se backfilla."""
    gid = _add_gen(db_session, {"temperature": None})
    db_session.execute(BACKFILL_SQL)
    db_session.flush()
    assert _read_temperature(db_session, gid) is None


def test_backfill_skips_string_value(db_session: Session) -> None:
    """temperature='0.7' (string) → jsonb_typeof='string', no se backfilla."""
    gid = _add_gen(db_session, {"temperature": "0.7"})
    db_session.execute(BACKFILL_SQL)
    db_session.flush()
    assert _read_temperature(db_session, gid) is None


def test_backfill_skips_out_of_range_high(db_session: Session) -> None:
    """temperature=3.5 (fuera de [0, 2]) → no se backfilla (defensa contra noise)."""
    gid = _add_gen(db_session, {"temperature": 3.5})
    db_session.execute(BACKFILL_SQL)
    db_session.flush()
    assert _read_temperature(db_session, gid) is None


def test_backfill_skips_out_of_range_negative(db_session: Session) -> None:
    """temperature=-0.1 → fuera del CHECK 0..2, no se backfilla."""
    gid = _add_gen(db_session, {"temperature": -0.1})
    db_session.execute(BACKFILL_SQL)
    db_session.flush()
    assert _read_temperature(db_session, gid) is None


def test_backfill_accepts_boundary_zero(db_session: Session) -> None:
    """0.0 esta en el rango cerrado [0, 2] — se backfilla."""
    gid = _add_gen(db_session, {"temperature": 0.0})
    db_session.execute(BACKFILL_SQL)
    db_session.flush()
    assert _read_temperature(db_session, gid) == pytest.approx(0.0)


def test_backfill_accepts_boundary_two(db_session: Session) -> None:
    """2.0 esta en el rango cerrado [0, 2] — se backfilla."""
    gid = _add_gen(db_session, {"temperature": 2.0})
    db_session.execute(BACKFILL_SQL)
    db_session.flush()
    assert _read_temperature(db_session, gid) == pytest.approx(2.0)

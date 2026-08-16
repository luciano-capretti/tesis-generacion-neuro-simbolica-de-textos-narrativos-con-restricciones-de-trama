"""Tests del repo de config de balanceo (fila singleton)."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from src.core.db.models import EvaluatorBalanceConfig
from src.domains.admin.repositories.balance_repository import BalanceConfigRepository

# ──────────────────────────────────────────────────────────────────────────────
# TEST · balance repository
# ──────────────────────────────────────────────────────────────────────────────

_repo = BalanceConfigRepository()


def test_read_without_row_returns_none(db_session: Session) -> None:
    assert _repo.read(db_session) is None
    assert _repo.get_targets(db_session) == {"presets": None, "pair_types": None, "models": None}


def test_update_inserts_and_rereads(db_session: Session) -> None:
    _repo.update(
        db_session,
        presets={"exp_t1_01": 100},
        pair_types={"0v3": 50, "0v4": 30, "3v4": 20},
        models={"gpt-5.4-mini": 60, "gemini-3.5-flash": 40},
        updated_by=None,
    )
    db_session.commit()

    targets = _repo.get_targets(db_session)
    assert targets["pair_types"] == {"0v3": 50, "0v4": 30, "3v4": 20}
    assert targets["models"]["gpt-5.4-mini"] == 60


def test_update_is_singleton_upsert(db_session: Session) -> None:
    _repo.update(db_session, presets=None, pair_types={"0v3": 100}, models=None, updated_by=None)
    _repo.update(db_session, presets=None, pair_types={"3v4": 100}, models=None, updated_by=None)
    db_session.commit()

    count = db_session.execute(select(func.count(EvaluatorBalanceConfig.id))).scalar_one()
    assert count == 1
    assert _repo.get_targets(db_session)["pair_types"] == {"3v4": 100}

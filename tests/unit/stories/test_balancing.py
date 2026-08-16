"""Tests del núcleo de balanceo (`balancing.py`).

Cubre la selección ponderada (`pick_weighted`), la normalización de targets, el
conteo (story_pairs + reservas abiertas) y la reserva atómica + su ciclo de vida.
La sección crítica con advisory lock se ejerce de forma secuencial (el lock se
libera al commitear): dos reservas seguidas con slots libres no repiten preset.
"""

from __future__ import annotations

import random
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from src.core.db.models import EvaluatorBalanceConfig, EvaluatorPresetReservation, StoryPair
from src.domains.stories.services.story import balancing


def _make_pair(db: Session, *, preset_id: str, pair_type: str, model: str | None) -> StoryPair:
    pair = StoryPair(
        preset_id=preset_id,
        pair_type=pair_type,
        a_mode="0",
        b_mode="3",
        generation_model=model,
    )
    db.add(pair)
    db.flush()
    return pair


def _make_reservation(
    db: Session,
    *,
    preset_id: str = "exp_t1_01",
    pair_type: str = "0v3",
    model: str = "gpt-5.4-mini",
    expires_in_minutes: int = 15,
    consumed: bool = False,
) -> EvaluatorPresetReservation:
    now = datetime.now(UTC)
    res = EvaluatorPresetReservation(
        preset_id=preset_id,
        pair_type=pair_type,
        generation_model=model,
        expires_at=now + timedelta(minutes=expires_in_minutes),
        consumed_at=now if consumed else None,
    )
    db.add(res)
    db.flush()
    return res


# ─── pick_weighted ─────────────────────────────────────────────────


def test_pick_weighted_uniform_picks_least_used() -> None:
    """Target uniforme == min-count: siempre elige entre los menos usados."""
    options = ["a", "b", "c"]
    target = dict.fromkeys(options, 1 / 3)
    counts = {"a": 5, "b": 1, "c": 1}
    for _ in range(50):
        assert balancing.pick_weighted(counts, target, options) in {"b", "c"}


def test_pick_weighted_zero_counts_prefers_highest_target() -> None:
    options = ["a", "b", "c"]
    target = {"a": 0.7, "b": 0.2, "c": 0.1}
    assert balancing.pick_weighted({}, target, options) == "a"


def test_pick_weighted_converges_to_biased_target() -> None:
    """Aplicado iterativamente, la distribución real se acerca al objetivo."""
    random.seed(1234)
    options = ["0v3", "0v4", "3v4"]
    target = {"0v3": 0.5, "0v4": 0.3, "3v4": 0.2}
    counts = dict.fromkeys(options, 0)
    n = 600
    for _ in range(n):
        choice = balancing.pick_weighted(counts, target, options)
        counts[choice] += 1
    for o in options:
        assert abs(counts[o] / n - target[o]) < 0.03


# ─── _normalize_targets ────────────────────────────────────────────


def test_normalize_targets_none_is_uniform() -> None:
    assert balancing._normalize_targets(None, ["a", "b", "c", "d"]) == {
        "a": 0.25,
        "b": 0.25,
        "c": 0.25,
        "d": 0.25,
    }


def test_normalize_targets_full_config_normalizes_to_one() -> None:
    out = balancing._normalize_targets({"a": 50, "b": 30, "c": 20}, ["a", "b", "c"])
    assert abs(sum(out.values()) - 1.0) < 1e-9
    assert abs(out["a"] - 0.5) < 1e-9


def test_normalize_targets_missing_option_inherits_mean() -> None:
    """Una opción ausente (catálogo creció) hereda el promedio, no queda en 0."""
    out = balancing._normalize_targets({"a": 60, "b": 40}, ["a", "b", "c"])
    assert abs(sum(out.values()) - 1.0) < 1e-9
    assert out["c"] > 0  # no se queda en cero


def test_normalize_targets_empty_present_falls_back_uniform() -> None:
    out = balancing._normalize_targets({"x": "bad", "y": True}, ["a", "b"])
    assert out == {"a": 0.5, "b": 0.5}


# ─── resolve_targets ───────────────────────────────────────────────


def test_resolve_targets_no_config_is_uniform(db_session: Session) -> None:
    targets = balancing.resolve_targets(db_session)
    for dim in ("preset", "pair_type", "model"):
        vals = list(targets[dim].values())
        assert abs(sum(vals) - 1.0) < 1e-9
        assert len({round(v, 9) for v in vals}) == 1  # todos iguales (uniforme)


# ─── current_counts ────────────────────────────────────────────────


def test_current_counts_sums_pairs_and_open_reservations(db_session: Session) -> None:
    _make_pair(db_session, preset_id="exp_t1_01", pair_type="0v3", model="gpt-5.4-mini")
    _make_pair(db_session, preset_id="exp_t1_01", pair_type="0v4", model="gemini-3.5-flash")
    _make_reservation(db_session, preset_id="exp_t1_01", pair_type="0v3", model="gpt-5.4-mini")
    db_session.commit()

    counts = balancing.current_counts(db_session)
    assert counts["preset"]["exp_t1_01"] == 3  # 2 pares + 1 reserva abierta
    assert counts["pair_type"]["0v3"] == 2
    assert counts["model"]["gpt-5.4-mini"] == 2


def test_current_counts_ignores_consumed_and_expired_reservations(db_session: Session) -> None:
    _make_pair(db_session, preset_id="exp_t1_02", pair_type="0v3", model="gpt-5.4-mini")
    _make_reservation(db_session, preset_id="exp_t1_02", consumed=True)
    _make_reservation(db_session, preset_id="exp_t1_02", expires_in_minutes=-5)
    db_session.commit()

    counts = balancing.current_counts(db_session)
    assert counts["preset"]["exp_t1_02"] == 1  # solo el par; reservas no cuentan


# ─── reserve_assignment + ciclo de vida ────────────────────────────


def test_reserve_assignment_sets_open_reservation(db_session: Session) -> None:
    res = balancing.reserve_assignment(db_session, client_fingerprint="fp-1")
    assert res.id is not None
    assert res.consumed_at is None
    assert res.expires_at > datetime.now(UTC)
    assert res.preset_id in balancing.preset_options()
    assert res.generation_model in balancing.model_options()


def test_reserve_assignment_two_calls_pick_distinct_presets(db_session: Session) -> None:
    """La 1ª reserva entra al conteo, así la 2ª no repite preset (Casos A/B1)."""
    first = balancing.reserve_assignment(db_session)
    second = balancing.reserve_assignment(db_session)
    assert first.preset_id != second.preset_id


def test_reserve_assignment_reuses_open_reservation_for_same_fingerprint(
    db_session: Session,
) -> None:
    """Mismo fingerprint con reserva abierta → la reutiliza (no inserta otra)."""
    first = balancing.reserve_assignment(db_session, client_fingerprint="fp-x")
    second = balancing.reserve_assignment(db_session, client_fingerprint="fp-x")
    assert first.id == second.id
    count = db_session.execute(
        select(func.count(EvaluatorPresetReservation.id)).where(EvaluatorPresetReservation.client_fingerprint == "fp-x")
    ).scalar_one()
    assert count == 1
    # Fingerprint distinto → reserva nueva.
    other = balancing.reserve_assignment(db_session, client_fingerprint="fp-y")
    assert other.id != first.id


def test_claim_reservation_filters_consumed_and_expired(db_session: Session) -> None:
    open_res = _make_reservation(db_session)
    consumed = _make_reservation(db_session, consumed=True)
    expired = _make_reservation(db_session, expires_in_minutes=-1)
    db_session.commit()

    claimed = balancing.claim_reservation(db_session, open_res.id)
    assert claimed is not None
    assert claimed.id == open_res.id
    assert balancing.claim_reservation(db_session, consumed.id) is None
    assert balancing.claim_reservation(db_session, expired.id) is None
    assert balancing.claim_reservation(db_session, uuid.uuid4()) is None
    assert balancing.claim_reservation(db_session, "not-a-uuid") is None


def test_claim_reservation_is_single_use(db_session: Session) -> None:
    """Doble-submit del mismo reservation_id: solo el primer claim obtiene la terna."""
    res = balancing.reserve_assignment(db_session)
    first = balancing.claim_reservation(db_session, res.id)
    second = balancing.claim_reservation(db_session, res.id)
    assert first is not None
    assert second is None  # ya consumida → no se reclama dos veces
    refreshed = db_session.get(EvaluatorPresetReservation, res.id)
    assert refreshed is not None and refreshed.consumed_at is not None


def test_link_reservation_pair_sets_pair_id(db_session: Session) -> None:
    res = balancing.reserve_assignment(db_session)
    balancing.claim_reservation(db_session, res.id)
    pair = _make_pair(db_session, preset_id=res.preset_id, pair_type=str(res.pair_type), model=res.generation_model)
    db_session.flush()
    balancing.link_reservation_pair(db_session, res.id, pair.id)
    db_session.commit()

    refreshed = db_session.get(EvaluatorPresetReservation, res.id)
    assert refreshed is not None
    assert refreshed.pair_id == pair.id


def test_config_singleton_feeds_resolve_targets(db_session: Session) -> None:
    cfg = EvaluatorBalanceConfig(
        id=1,
        models_target_json={"gpt-5.4-mini": 70, "gemini-3.5-flash": 30},
    )
    db_session.add(cfg)
    db_session.commit()

    targets = balancing.resolve_targets(db_session)
    assert abs(targets["model"]["gpt-5.4-mini"] - 0.7) < 1e-9
    assert abs(targets["model"]["gemini-3.5-flash"] - 0.3) < 1e-9

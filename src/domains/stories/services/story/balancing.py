"""Balanceo ponderado + reserva atómica del evaluador público.

El balanceo empuja la distribución real de cada dimensión —preset, pair_type,
modelo— hacia una distribución objetivo (%) configurable desde admin. Con
targets uniformes reproduce el min-count histórico (cada opción tiende a
igualarse). El conteo se basa en `story_pairs` committeados + reservas abiertas
(`consumed_at IS NULL AND expires_at > now()`); las reservas vencidas dejan de
contar (limpieza lazy).

`reserve_assignment` serializa la selección bajo un advisory lock de Postgres
(scope transacción): dos requests concurrentes ven la reserva de la otra y no
eligen lo mismo (Casos A/B1). El lock se libera al commitear — NUNCA se sostiene
durante la generación LLM (eso ocurre después, al consumir la reserva).
"""

from __future__ import annotations

import random
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import ColumnElement, and_, func, select, update
from sqlalchemy.orm import Session

from src.core.config import settings
from src.core.db.enums import PairType
from src.core.db.models import (
    EvaluatorBalanceConfig,
    EvaluatorPresetReservation,
    StoryPair,
)
from src.domains.stories.services.story.presets import _load_presets

# ──────────────────────────────────────────────────────────────────────────────
# BALANCEO · ponderado + reserva atómica (evaluador público)
# ──────────────────────────────────────────────────────────────────────────────

# Clave fija del advisory lock del balanceador ("EVBL" en hex). Dedicada: no
# colisiona con otros locks de la app. La sección crítica es de milisegundos.
_ADVISORY_LOCK_KEY = 0x4556424C

_DIMENSIONS = ("preset", "pair_type", "model")
_CONFIG_SINGLETON_ID = 1


# ── Opciones por dimensión ────────────────────────────────────────────────────


def preset_options() -> list[str]:
    """IDs de preset del catálogo (`interleaving_experiments.json`)."""
    return [str(e["id"]) for e in _load_presets().get("experiments", []) if e.get("id")]


def pair_type_options() -> list[str]:
    """Valores del ENUM pair_type: ['0v3', '0v4', '3v4']."""
    return [pt.value for pt in PairType]


def model_options() -> list[str]:
    """Pool 50/50 del generador (env vars openai/gemini)."""
    return list(settings.evaluator_public_model_pool)


# ── Selección ponderada ───────────────────────────────────────────────────────


def pick_weighted(counts: dict[str, int], target_pct: dict[str, float], options: list[str]) -> str:
    """Elige la opción con mayor déficit `target_share − current_share`.

    `target_pct` son fracciones (suman ~1.0). Con `counts` en cero el déficit es
    el propio target → arranca por la opción de mayor objetivo. Tie-break random.
    """
    if not options:
        raise ValueError("pick_weighted requiere al menos una opción")
    total = sum(counts.get(o, 0) for o in options)
    n = len(options)

    def deficit(option: str) -> float:
        target = target_pct.get(option, 1.0 / n)
        current = (counts.get(option, 0) / total) if total else 0.0
        # Redondeo para que la comparación de empates no sufra ruido de float.
        return round(target - current, 6)

    best = max(deficit(o) for o in options)
    candidates = [o for o in options if deficit(o) == best]
    return random.choice(candidates)


# ── Conteo actual (story_pairs + reservas abiertas) ───────────────────────────


def _open_reservation_filter() -> ColumnElement[bool]:
    return and_(
        EvaluatorPresetReservation.consumed_at.is_(None),
        EvaluatorPresetReservation.expires_at > func.now(),
    )


def current_counts(db: Session) -> dict[str, dict[str, int]]:
    """Conteo por dimensión = `story_pairs` committeados + reservas abiertas."""
    out: dict[str, dict[str, int]] = {dim: {} for dim in _DIMENSIONS}

    pair_cols = (
        (StoryPair.preset_id, "preset"),
        (StoryPair.pair_type, "pair_type"),
        (StoryPair.generation_model, "model"),
    )
    for col, dim in pair_cols:
        for value, n in db.execute(select(col, func.count(StoryPair.id)).group_by(col)).all():
            if value is None:
                continue
            out[dim][str(value)] = out[dim].get(str(value), 0) + int(n)

    res_filter = _open_reservation_filter()
    res_cols = (
        (EvaluatorPresetReservation.preset_id, "preset"),
        (EvaluatorPresetReservation.pair_type, "pair_type"),
        (EvaluatorPresetReservation.generation_model, "model"),
    )
    for col, dim in res_cols:
        rows = db.execute(select(col, func.count(EvaluatorPresetReservation.id)).where(res_filter).group_by(col)).all()
        for value, n in rows:
            if value is None:
                continue
            out[dim][str(value)] = out[dim].get(str(value), 0) + int(n)

    return out


# ── Targets (config admin → fracciones normalizadas) ──────────────────────────


def _normalize_targets(raw: dict[str, object] | None, options: list[str]) -> dict[str, float]:
    """Normaliza el JSON de targets a fracciones que suman 1.0 sobre `options`.

    Sin config (o vacía) → uniforme. Opciones ausentes en una config no vacía
    (ej. preset nuevo agregado al catálogo después) heredan el promedio de las
    presentes, para no quedar starved. Valores negativos se clampean a 0.
    """
    n = len(options)
    if n == 0:
        return {}
    uniform = dict.fromkeys(options, 1.0 / n)
    if not raw:
        return uniform

    present: dict[str, float] = {}
    for o in options:
        val = raw.get(o)
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            present[o] = max(0.0, float(val))
    if not present:
        return uniform

    mean = sum(present.values()) / len(present)
    weights = {o: present.get(o, mean) for o in options}
    total = sum(weights.values())
    if total <= 0:
        return uniform
    return {o: weights[o] / total for o in options}


def resolve_targets(db: Session) -> dict[str, dict[str, float]]:
    """Lee la config singleton y devuelve targets normalizados por dimensión."""
    cfg = db.get(EvaluatorBalanceConfig, _CONFIG_SINGLETON_ID)
    return {
        "preset": _normalize_targets(cfg.presets_target_json if cfg else None, preset_options()),
        "pair_type": _normalize_targets(cfg.pair_types_target_json if cfg else None, pair_type_options()),
        "model": _normalize_targets(cfg.models_target_json if cfg else None, model_options()),
    }


# ── Reserva (sección crítica con advisory lock) ───────────────────────────────


def _find_open_reservation_for_fingerprint(db: Session, fingerprint: str) -> EvaluatorPresetReservation | None:
    """Reserva abierta más reciente de ese fingerprint (o None)."""
    stmt = (
        select(EvaluatorPresetReservation)
        .where(
            EvaluatorPresetReservation.client_fingerprint == fingerprint,
            _open_reservation_filter(),
        )
        .order_by(EvaluatorPresetReservation.created_at.desc())
        .limit(1)
    )
    return db.execute(stmt).scalars().first()


def reserve_assignment(db: Session, *, client_fingerprint: str | None = None) -> EvaluatorPresetReservation:
    """Elige y reserva atómicamente la terna (preset, pair_type, modelo).

    Serializado por `pg_advisory_xact_lock`: el lock se sostiene solo durante el
    select+insert y se libera al commitear (no envuelve la generación LLM).

    Si el `client_fingerprint` ya tiene una reserva abierta, la reutiliza en vez
    de insertar otra: hace `/presets/next` idempotente entre re-mounts/refetch del
    mismo visitante y acota la tabla a ~1 reserva abierta por fingerprint.
    """
    fp = (client_fingerprint or "").strip()[:512] or None
    db.execute(select(func.pg_advisory_xact_lock(_ADVISORY_LOCK_KEY)))

    if fp is not None:
        existing = _find_open_reservation_for_fingerprint(db, fp)
        if existing is not None:
            db.commit()  # libera el lock sin escribir
            return existing

    counts = current_counts(db)
    targets = resolve_targets(db)
    preset_id = pick_weighted(counts["preset"], targets["preset"], preset_options())
    pair_type_value = pick_weighted(counts["pair_type"], targets["pair_type"], pair_type_options())
    model = pick_weighted(counts["model"], targets["model"], model_options())

    ttl = timedelta(minutes=settings.evaluator_reservation_ttl_minutes)
    reservation = EvaluatorPresetReservation(
        preset_id=preset_id,
        pair_type=PairType(pair_type_value),
        generation_model=model,
        client_fingerprint=fp,
        expires_at=datetime.now(UTC) + ttl,
    )
    db.add(reservation)
    db.commit()
    db.refresh(reservation)
    return reservation


# ── Ciclo de vida de la reserva (consumo atómico) ─────────────────────────────


@dataclass(frozen=True)
class ClaimedReservation:
    """Terna de una reserva recién reclamada (consumida) atómicamente."""

    id: uuid.UUID
    preset_id: str
    pair_type: PairType
    generation_model: str


def claim_reservation(db: Session, reservation_id: str | uuid.UUID) -> ClaimedReservation | None:
    """Marca la reserva como consumida y devuelve su terna, en UN solo UPDATE
    condicional (`WHERE consumed_at IS NULL AND expires_at > now()`).

    Idempotente bajo doble-submit/retry: dos `POST /pairs` con el mismo
    `reservation_id` no generan dos pares — solo el primero obtiene la terna; el
    resto recibe None (la fila ya no matchea) y cae al sorteo on-the-fly. El UPDATE
    commitea de inmediato para no sostener el row-lock durante la generación LLM.
    Devuelve None si está vencida/consumida/inexistente o el id es inválido.
    """
    try:
        rid = reservation_id if isinstance(reservation_id, uuid.UUID) else uuid.UUID(str(reservation_id))
    except (ValueError, AttributeError):
        return None
    stmt = (
        update(EvaluatorPresetReservation)
        .where(
            EvaluatorPresetReservation.id == rid,
            EvaluatorPresetReservation.consumed_at.is_(None),
            EvaluatorPresetReservation.expires_at > func.now(),
        )
        .values(consumed_at=func.now())
        .returning(
            EvaluatorPresetReservation.id,
            EvaluatorPresetReservation.preset_id,
            EvaluatorPresetReservation.pair_type,
            EvaluatorPresetReservation.generation_model,
        )
    )
    row = db.execute(stmt).first()
    db.commit()
    if row is None:
        return None
    return ClaimedReservation(
        id=row.id,
        preset_id=row.preset_id,
        pair_type=row.pair_type,
        generation_model=row.generation_model,
    )


def link_reservation_pair(db: Session, reservation_id: uuid.UUID, pair_id: uuid.UUID) -> None:
    """Linkea la reserva ya consumida al par generado (en la txn del par)."""
    db.execute(
        update(EvaluatorPresetReservation)
        .where(EvaluatorPresetReservation.id == reservation_id)
        .values(pair_id=pair_id)
    )
    db.flush()

"""Tests de pairs.py — helpers determinísticos + happy path via mock.

`generate_evaluator_pair` end-to-end se cubre con smoke bash
(`scripts/test-hardening/01-pair-type-gate.sh`) y con e2e manual en R5.6.2.
Aca verificamos los helpers + invariantes que el FE necesita + el sorteo 50/50
del modelo generador + que el flujo público NO persiste juez ni features (se
corren a posteriori).
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.db.models import (
    EvaluatorPresetReservation,
    JudgeDimensionScore,
    JudgeEvaluation,
    StoryFeatures,
    StoryGeneration,
    StoryPair,
)
from src.core.errors import LLMTimeoutError
from src.domains.stories.services.story import balancing
from src.domains.stories.services.story import pairs as pairs_module
from src.domains.stories.services.story.pairs import (
    PAIR_TYPES,
    _build_request_for_pair_mode,
    _modes_for_pair_type,
    generate_evaluator_pair,
)

# ─── PAIR_TYPES constant ───────────────────────────────────────────


def test_pair_types_are_exactly_three() -> None:
    """0v3, 0v4, 3v4 — el FE y la migration 0012 dependen de este set exacto."""
    assert set(PAIR_TYPES) == {"0v3", "0v4", "3v4"}


# ─── _modes_for_pair_type ──────────────────────────────────────────


def test_modes_for_pair_type_0v3_returns_modes_0_and_3() -> None:
    a, b = _modes_for_pair_type("0v3")
    assert {a, b} == {"0", "3"}


def test_modes_for_pair_type_0v4_returns_modes_0_and_4() -> None:
    a, b = _modes_for_pair_type("0v4")
    assert {a, b} == {"0", "4"}


def test_modes_for_pair_type_3v4_returns_modes_3_and_4() -> None:
    a, b = _modes_for_pair_type("3v4")
    assert {a, b} == {"3", "4"}


def test_modes_for_pair_type_invalid_raises_400() -> None:
    with pytest.raises(HTTPException) as exc_info:
        _modes_for_pair_type("9v10")
    assert exc_info.value.status_code == 400
    assert "pair_type inválido" in exc_info.value.detail


def test_modes_for_pair_type_shuffles_position() -> None:
    """Sobre 200 iteraciones esperamos ver ambos ordenes (no determinismo)."""
    orders = {tuple(_modes_for_pair_type("0v3")) for _ in range(200)}
    # Si solo viera 1 orden el shuffle estaria roto.
    assert len(orders) == 2


# ─── Género explícito del override → schema (FE → BE) ──────────────


def test_build_request_mode3_threads_explicit_gender() -> None:
    """El `gender` del override público llega a character_descriptions[*].gender
    en modo 3 (nombre masculino 'Bruno' + gender='f' → 'f', no se infiere)."""
    req = _build_request_for_pair_mode(
        mode_id="3",
        preset={"plot": "Una historia de prueba.", "interleaving_aois": ["naturaleza"]},
        plot_override=None,
        characters_override=[{"name": "Bruno", "description": "el guía", "gender": "f"}],
    )
    assert req.character_descriptions is not None
    assert req.character_descriptions[0].gender == "f"


def test_build_request_mode4_threads_explicit_gender() -> None:
    """Idem en modo 4 → character_attributes[*].gender."""
    req = _build_request_for_pair_mode(
        mode_id="4",
        preset={"plot": "Una historia de prueba.", "interleaving_aois": ["naturaleza"]},
        plot_override=None,
        characters_override=[{"name": "Bruno", "description": "el guía", "gender": "f"}],
    )
    assert req.character_attributes is not None
    assert req.character_attributes[0].gender == "f"


def test_build_request_without_gender_leaves_none_for_fallback() -> None:
    """Sin `gender` en el override, el schema queda en None → el assigner infiere
    por nombre (fallback intacto)."""
    req = _build_request_for_pair_mode(
        mode_id="3",
        preset={"plot": "Una historia de prueba.", "interleaving_aois": ["naturaleza"]},
        plot_override=None,
        characters_override=[{"name": "Aurelia", "description": "la aprendiz"}],
    )
    assert req.character_descriptions is not None
    assert req.character_descriptions[0].gender is None


# ─── Regresión: LLMTimeoutError → 504 ──────────────────────────────


def test_generate_evaluator_pair_maps_llm_timeout_to_504(monkeypatch: pytest.MonkeyPatch) -> None:
    """Regresión: si el LLM se cuelga durante la generación del par, el caller
    recibe 504 con el mensaje de LLMTimeoutError, NO un 500 genérico."""

    def _raise_timeout(**_kwargs: object) -> object:
        raise LLMTimeoutError()

    monkeypatch.setattr(pairs_module, "_generate_one", _raise_timeout)

    db = MagicMock()
    with pytest.raises(HTTPException) as exc_info:
        generate_evaluator_pair(
            db,
            preset_id=None,
            plot_override=None,
            characters_override=None,
            pair_type_override="0v3",
        )
    assert exc_info.value.status_code == 504
    assert "tardó demasiado" in exc_info.value.detail


# ─── Stub de generación (sin LLM real, sin juez ni features) ────────


def _fake_one(*, request, mode_id, model, run_id_suffix=None):
    """Stub de `_generate_one`: resultado canned sin invocar el LLM.
    `generation_model` refleja el `model` recibido (para testear el sorteo)."""
    return {
        "run_id": f"pair-test-{uuid.uuid4().hex[:8]}-{mode_id}",
        "story_text": f"Cuento de prueba mode {mode_id}",
        "plot_schema": None,
        "latency_generation_ms": 100,
        "generation_model": model,
        "llm_generation": {
            "usage": {"prompt_tokens": 100, "completion_tokens": 200, "total_tokens": 300},
            "finish_reason": "stop",
        },
    }


# ─── Sorteo 50/50 del modelo generador ─────────────────────────────


def test_pick_pair_model_samples_both_pool_models() -> None:
    """Sobre N sorteos aparecen los 2 modelos del pool (no determinismo)."""
    seen = {pairs_module._pick_pair_model() for _ in range(60)}
    assert seen == set(pairs_module.settings.evaluator_public_model_pool)


def test_pick_pair_model_rejects_model_outside_catalog(monkeypatch: pytest.MonkeyPatch) -> None:
    """Si el modelo sorteado no está en el catálogo (`AVAILABLE_MODELS`), 500."""
    monkeypatch.setattr(pairs_module.random, "choice", lambda _seq: "modelo-fantasma")
    with pytest.raises(HTTPException) as exc_info:
        pairs_module._pick_pair_model()
    assert exc_info.value.status_code == 500


# ─── Persistencia: un modelo por par, sin juez ni features ──────────


def test_generate_evaluator_pair_uses_one_pool_model_for_both_sides(
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """El modelo se sortea una vez por par: ambos cuentos comparten
    `generation_model` y ese modelo pertenece al pool.

    NOTA: monkeypatchea `_generate_one` (prefijo `_`). Es el único seam
    razonable para cortar el LLM real. Si se renombra, actualizar el patch.
    """
    monkeypatch.setattr(pairs_module, "_generate_one", _fake_one)

    result = generate_evaluator_pair(
        db_session,
        preset_id=None,  # default preset
        plot_override=None,
        characters_override=None,
        pair_type_override="0v3",
    )

    pair = db_session.scalar(select(StoryPair).where(StoryPair.id == result.pair_id))
    assert pair is not None
    assert pair.story_a_id is not None and pair.story_b_id is not None

    gens = db_session.scalars(
        select(StoryGeneration).where(StoryGeneration.id.in_([pair.story_a_id, pair.story_b_id]))
    ).all()
    assert len(gens) == 2
    for gen in gens:
        assert gen.user_id is None  # public, anonymous

    models = {gen.generation_model for gen in gens}
    assert len(models) == 1, "ambos lados del par deben compartir el modelo sorteado"
    assert models.pop() in pairs_module.settings.evaluator_public_model_pool


def test_generate_evaluator_pair_does_not_persist_judge_or_features(
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """El flujo público ya no corre juez ni features en runtime (se corren a
    posteriori): tras generar el par hay 0 judge_evaluations,
    0 judge_dimension_scores y 0 story_features.
    """
    monkeypatch.setattr(pairs_module, "_generate_one", _fake_one)

    result = generate_evaluator_pair(
        db_session,
        preset_id=None,
        plot_override=None,
        characters_override=None,
        pair_type_override="0v3",
    )

    pair = db_session.scalar(select(StoryPair).where(StoryPair.id == result.pair_id))
    assert pair is not None
    story_ids = [pair.story_a_id, pair.story_b_id]

    assert (
        db_session.scalars(select(JudgeEvaluation).where(JudgeEvaluation.story_generation_id.in_(story_ids))).all()
        == []
    )
    assert db_session.scalars(select(JudgeDimensionScore)).all() == []
    assert db_session.scalars(select(StoryFeatures).where(StoryFeatures.story_generation_id.in_(story_ids))).all() == []


# ─── Consumo de la reserva (balanceador) ───────────────────────────


def test_generate_evaluator_pair_consumes_open_reservation(
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Con una reserva abierta, el par usa su terna (preset/pair_type/modelo) y
    la reserva queda consumida + linkeada al par."""
    monkeypatch.setattr(pairs_module, "_generate_one", _fake_one)
    reservation = balancing.reserve_assignment(db_session)
    db_session.commit()

    result = generate_evaluator_pair(
        db_session,
        preset_id=None,
        plot_override=None,
        characters_override=None,
        reservation_id=str(reservation.id),
    )

    pair = db_session.scalar(select(StoryPair).where(StoryPair.id == result.pair_id))
    assert pair is not None
    assert pair.preset_id == reservation.preset_id
    assert str(pair.pair_type) == str(reservation.pair_type)
    assert pair.generation_model == reservation.generation_model

    refreshed = db_session.get(EvaluatorPresetReservation, reservation.id)
    assert refreshed is not None
    assert refreshed.consumed_at is not None
    assert refreshed.pair_id == pair.id


def test_generate_evaluator_pair_expired_reservation_falls_back(
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Una reserva vencida no se usa: el par se genera igual (fallback al sorteo)
    y la reserva NO queda consumida."""
    monkeypatch.setattr(pairs_module, "_generate_one", _fake_one)
    expired = EvaluatorPresetReservation(
        preset_id="exp_t1_01",
        pair_type="0v3",
        generation_model="gpt-5.4-mini",
        expires_at=datetime.now(UTC) - timedelta(minutes=1),
    )
    db_session.add(expired)
    db_session.commit()

    result = generate_evaluator_pair(
        db_session,
        preset_id=None,
        plot_override=None,
        characters_override=None,
        reservation_id=str(expired.id),
    )

    pair = db_session.scalar(select(StoryPair).where(StoryPair.id == result.pair_id))
    assert pair is not None  # se generó por fallback
    refreshed = db_session.get(EvaluatorPresetReservation, expired.id)
    assert refreshed is not None
    assert refreshed.consumed_at is None  # la vencida no se consumió

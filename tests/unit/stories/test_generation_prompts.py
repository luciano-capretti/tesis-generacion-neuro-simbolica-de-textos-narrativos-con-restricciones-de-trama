"""Tests de la tabla satélite `story_generation_prompts` (prompt ensamblado +
respuesta cruda del LLM) y del helper `pop_generation_artifacts`.

El flujo público (`generate_evaluator_pair`) persiste una fila por lado del par
cuando `_generate_one` devuelve `generation_artifacts`; si no los devuelve (p. ej.
modo 2 o un stub viejo), no escribe nada.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.db.models import StoryGenerationPrompt, StoryPair
from src.domains.stories.repositories.story_repository import StoryRepository
from src.domains.stories.services.story import pairs as pairs_module
from src.domains.stories.services.story.helpers import pop_generation_artifacts
from src.domains.stories.services.story.pairs import generate_evaluator_pair

# ─── pop_generation_artifacts (puro) ───────────────────────────────


def test_pop_generation_artifacts_extracts_and_mutates_capture() -> None:
    capture = {
        "text": "cuento",
        "finish_reason": "stop",
        "total_tokens": 300,
        "system_prompt": "SYS",
        "user_prompt": "USR",
        "raw": {"id": "resp-1", "model": "gpt-5.5"},
    }
    art = pop_generation_artifacts(capture)
    assert art == {
        "system_prompt": "SYS",
        "user_prompt": "USR",
        "llm_raw_response": {"id": "resp-1", "model": "gpt-5.5"},
        # Modo 2 hace 2 llamadas; en una sola llamada estas quedan None.
        "planning_system_prompt": None,
        "planning_user_prompt": None,
        "planning_llm_raw_response": None,
    }
    # Los blobs pesados se sacaron del capture (no deben ir a llm_response_json).
    assert "system_prompt" not in capture
    assert "user_prompt" not in capture
    assert "raw" not in capture
    # Lo demás queda intacto.
    assert capture["text"] == "cuento"
    assert capture["total_tokens"] == 300


def test_pop_generation_artifacts_extracts_planning_keys() -> None:
    capture = {
        "text": "cuento",
        "system_prompt": "SYS",
        "user_prompt": "USR",
        "raw": {"id": "real-1"},
        "planning_system_prompt": "PLAN_SYS",
        "planning_user_prompt": "PLAN_USR",
        "planning_raw": {"id": "plan-1"},
    }
    art = pop_generation_artifacts(capture)
    assert art is not None
    assert art["planning_system_prompt"] == "PLAN_SYS"
    assert art["planning_user_prompt"] == "PLAN_USR"
    assert art["planning_llm_raw_response"] == {"id": "plan-1"}
    # Los blobs de planificación también se sacaron del capture.
    assert "planning_system_prompt" not in capture
    assert "planning_user_prompt" not in capture
    assert "planning_raw" not in capture


def test_pop_generation_artifacts_returns_none_when_nothing_to_save() -> None:
    assert pop_generation_artifacts(None) is None
    assert pop_generation_artifacts({}) is None
    # Capture sin los campos pesados → None (no fila satélite).
    assert pop_generation_artifacts({"text": "x", "finish_reason": "stop"}) is None


# ─── Persistencia del satélite en el flujo público ─────────────────


def _fake_one_with_artifacts(*, request, mode_id, model, run_id_suffix=None):  # type: ignore[no-untyped-def]
    """Stub de `_generate_one` que incluye `generation_artifacts` (como hace el
    `_generate_one` real tras pasar por modes.py)."""
    return {
        "run_id": f"pair-test-{uuid.uuid4().hex[:8]}-{mode_id}",
        "story_text": f"Cuento de prueba mode {mode_id}",
        "plot_schema": None,
        "latency_generation_ms": 10,
        "generation_model": model,
        "llm_generation": {
            "usage": {"prompt_tokens": 100, "completion_tokens": 200, "total_tokens": 300},
            "finish_reason": "stop",
        },
        "generation_artifacts": {
            "system_prompt": f"SYS prompt mode {mode_id}",
            "user_prompt": f"USR prompt mode {mode_id}",
            "llm_raw_response": {"id": f"raw-{mode_id}", "model": model},
        },
        "generation_method": "aoi_directo",
        "interleaving_strategy": "sequential",
    }


def _fake_one_without_artifacts(*, request, mode_id, model, run_id_suffix=None):  # type: ignore[no-untyped-def]
    """Stub sin `generation_artifacts` (p. ej. modo 2 o path no estándar)."""
    return {
        "run_id": f"pair-test-{uuid.uuid4().hex[:8]}-{mode_id}",
        "story_text": f"Cuento de prueba mode {mode_id}",
        "plot_schema": None,
        "latency_generation_ms": 10,
        "generation_model": model,
        "llm_generation": {"finish_reason": "stop"},
    }


def test_generate_evaluator_pair_persists_prompt_satellite(
    db_session: Session,
    monkeypatch,  # type: ignore[no-untyped-def]
) -> None:
    """Una fila en `story_generation_prompts` por cada lado del par, con el
    prompt ensamblado + la respuesta cruda + el contexto del armado."""
    monkeypatch.setattr(pairs_module, "_generate_one", _fake_one_with_artifacts)

    result = generate_evaluator_pair(
        db_session,
        preset_id=None,
        plot_override=None,
        characters_override=None,
        pair_type_override="0v3",
    )

    pair = db_session.scalar(select(StoryPair).where(StoryPair.id == result.pair_id))
    assert pair is not None

    prompts = db_session.scalars(
        select(StoryGenerationPrompt).where(
            StoryGenerationPrompt.story_generation_id.in_([pair.story_a_id, pair.story_b_id])
        )
    ).all()
    assert len(prompts) == 2
    for p in prompts:
        assert p.system_prompt is not None and p.system_prompt.startswith("SYS prompt mode ")
        assert p.user_prompt is not None and p.user_prompt.startswith("USR prompt mode ")
        assert p.llm_raw_response_json is not None
        assert str(p.llm_raw_response_json["id"]).startswith("raw-")
        assert p.generation_method == "aoi_directo"
        assert p.interleaving_strategy == "sequential"


def test_add_generation_prompt_persists_planning_columns(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    """El satélite guarda los artefactos de la 1ª llamada del Modo 2 (planificación)
    en las columnas `planning_*`, junto a los de la realización."""
    gen = story_generation_factory(mode_id="2", source=None)
    StoryRepository().add_generation_prompt(
        db_session,
        story_generation_id=gen.id,
        system_prompt="SYS realización",
        user_prompt="USR realización",
        planning_system_prompt="SYS planificación",
        planning_user_prompt="USR planificación",
        planning_llm_raw_response_json={"id": "plan-raw-1"},
    )
    db_session.flush()

    row = db_session.scalar(select(StoryGenerationPrompt).where(StoryGenerationPrompt.story_generation_id == gen.id))
    assert row is not None
    assert row.system_prompt == "SYS realización"
    assert row.planning_system_prompt == "SYS planificación"
    assert row.planning_user_prompt == "USR planificación"
    assert row.planning_llm_raw_response_json == {"id": "plan-raw-1"}


def test_generate_evaluator_pair_without_artifacts_writes_no_satellite(
    db_session: Session,
    monkeypatch,  # type: ignore[no-untyped-def]
) -> None:
    monkeypatch.setattr(pairs_module, "_generate_one", _fake_one_without_artifacts)

    result = generate_evaluator_pair(
        db_session,
        preset_id=None,
        plot_override=None,
        characters_override=None,
        pair_type_override="0v3",
    )

    pair = db_session.scalar(select(StoryPair).where(StoryPair.id == result.pair_id))
    assert pair is not None
    prompts = db_session.scalars(
        select(StoryGenerationPrompt).where(
            StoryGenerationPrompt.story_generation_id.in_([pair.story_a_id, pair.story_b_id])
        )
    ).all()
    assert prompts == []

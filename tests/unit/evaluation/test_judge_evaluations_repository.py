"""Integration tests del JudgeEvaluationsRepository.upsert.

Carry-over del code review de PR-DB3: cubrir end-to-end que upsert
persiste atomicamente 1 row en judge_evaluations + 5 filas en
judge_dimension_scores, y que re-upsert reemplaza los scores.
"""

from __future__ import annotations

import uuid

import pytest
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.db.enums import JudgeDimension
from src.core.db.models import JudgeDimensionScore, JudgeEvaluation, StoryGeneration
from src.core.schemas.jsonb import JudgeEvaluationPayload
from src.domains.evaluation.repositories.judge_evaluations_repository import (
    JudgeEvaluationsRepository,
    _build_dimension_scores,
)


def _make_story(db: Session, user_factory) -> StoryGeneration:
    user = user_factory(email=f"u-{uuid.uuid4().hex[:8]}@example.com")
    gen = StoryGeneration(
        user_id=user.id,
        run_id=f"je-test-{uuid.uuid4().hex[:8]}",
        request_json={},
        llm_response_json={},
        story_text="cuento de prueba",
        mode_id="4",
        source="requerimiento",
    )
    db.add(gen)
    db.flush()
    return gen


def _make_payload(run_id: str, scores: dict[str, int]) -> JudgeEvaluationPayload:
    return JudgeEvaluationPayload.model_validate(
        {
            "run_id": run_id,
            "source": "requerimiento",
            "mode": "4",
            "judge_model": "gemini-3.1-pro-preview",
            "evaluation": {
                "dimensions": scores,
                "rationales": {
                    dim: {"explanation": f"exp-{dim}", "missing_for_excellence": f"miss-{dim}"} for dim in scores
                },
                "average_score": sum(scores.values()) / len(scores),
                "justification": "lorem ipsum",
            },
        }
    )


def test_upsert_creates_one_eval_plus_five_dims(db_session: Session, user_factory) -> None:
    gen = _make_story(db_session, user_factory)
    payload = _make_payload(
        gen.run_id,
        {
            "novelty": 7,
            "sensicality": 10,
            "pragmaticality": 9,
            "cierre_resolucion": 8,
            "desarrollo_personajes": 6,
        },
    )

    repo = JudgeEvaluationsRepository()
    eval_row = repo.upsert(db_session, story_generation_id=gen.id, run_id=gen.run_id, payload=payload)
    db_session.commit()

    assert eval_row.story_generation_id == gen.id
    assert eval_row.judge_model == "gemini-3.1-pro-preview"

    score_rows = db_session.scalars(
        select(JudgeDimensionScore).where(JudgeDimensionScore.judge_evaluation_id == eval_row.id)
    ).all()
    by_dim = {r.dimension: r.score for r in score_rows}
    assert by_dim == {
        JudgeDimension.NOVELTY: 7,
        JudgeDimension.SENSICALITY: 10,
        JudgeDimension.PRAGMATICALITY: 9,
        JudgeDimension.CIERRE_RESOLUCION: 8,
        JudgeDimension.DESARROLLO_PERSONAJES: 6,
    }
    for r in score_rows:
        assert r.explanation == f"exp-{r.dimension.value}"
        assert r.missing_for_excellence == f"miss-{r.dimension.value}"


def test_upsert_replaces_dims_on_reupsert(db_session: Session, user_factory) -> None:
    gen = _make_story(db_session, user_factory)
    repo = JudgeEvaluationsRepository()

    first = _make_payload(
        gen.run_id,
        {"novelty": 5, "sensicality": 5, "pragmaticality": 5, "cierre_resolucion": 5, "desarrollo_personajes": 5},
    )
    eval_row = repo.upsert(db_session, story_generation_id=gen.id, run_id=gen.run_id, payload=first)
    db_session.commit()

    second = _make_payload(
        gen.run_id,
        {"novelty": 9, "sensicality": 9, "pragmaticality": 9, "cierre_resolucion": 9, "desarrollo_personajes": 9},
    )
    repo.upsert(db_session, story_generation_id=gen.id, run_id=gen.run_id, payload=second)
    db_session.commit()

    # Hay un solo JudgeEvaluation (UNIQUE story_generation_id) + 5 scores con los valores nuevos.
    evals = db_session.scalars(select(JudgeEvaluation).where(JudgeEvaluation.story_generation_id == gen.id)).all()
    assert len(evals) == 1
    assert evals[0].id == eval_row.id

    scores = db_session.scalars(
        select(JudgeDimensionScore).where(JudgeDimensionScore.judge_evaluation_id == eval_row.id)
    ).all()
    assert len(scores) == 5
    assert {r.score for r in scores} == {9}


# ─── Validation rejection en el boundary HTTP ──────────────────────


def test_validation_rejects_missing_run_id() -> None:
    """JudgeEvaluationPayload sin run_id (required) levanta ValidationError
    en el caller. Defiende que el repo nunca recibe payloads invalidos
    despues de mover la validacion al boundary."""
    with pytest.raises(ValidationError):
        JudgeEvaluationPayload.model_validate({})


# ─── _build_dimension_scores: warning si quedan dims incompletas ────


def test_build_dimension_scores_logs_warning_on_incomplete(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Si el LLM devolvio una dim faltante o invalida, el helper persiste
    las que pudo parsear y loguea un warning con extra={judge_evaluation_id,
    skipped_dimensions}. Antes de PR-DB3 el skip era silencioso.

    NOTA: usamos monkeypatch sobre `logger.warning` en vez de `caplog`
    porque caplog tiene un bug intermitente en este suite (el handler no
    captura cuando otros tests del mismo file corrieron antes, aun con
    `set_level` o `addHandler` explicito sobre el logger del modulo).
    El patch directo evita el problema y testea exactamente lo mismo:
    que el warning se emite con el mensaje + extra correctos.
    """
    import src.domains.evaluation.repositories.judge_evaluations_repository as repo_module

    captured: list[tuple[tuple[object, ...], dict[str, object]]] = []

    def _capture(*args: object, **kwargs: object) -> None:
        captured.append((args, kwargs))

    monkeypatch.setattr(repo_module.logger, "warning", _capture)

    payload = {
        "evaluation": {
            "dimensions": {"novelty": 7, "sensicality": None, "pragmaticality": 99},
            "rationales": {},
        }
    }
    je_id = uuid.uuid4()
    rows = _build_dimension_scores(je_id, payload)

    # Persiste solo la dim valida (novelty=7).
    assert len(rows) == 1
    assert rows[0].score == 7
    # Warning emitido con extra estructurado.
    assert len(captured) == 1
    args, kwargs = captured[0]
    assert "incompletos" in args[0]  # type: ignore[operator]
    extra = kwargs["extra"]
    assert isinstance(extra, dict)
    assert extra["judge_evaluation_id"] == str(je_id)
    skipped = extra["skipped_dimensions"]
    # skipped_dimensions es dict {dim: motivo} (no list).
    assert isinstance(skipped, dict)
    assert "sensicality" in skipped
    assert "pragmaticality" in skipped

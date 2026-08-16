"""Persistencia de evaluaciones automáticas del juez LLM (runtime)."""

from __future__ import annotations

import logging
import uuid
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.core.db.enums import JudgeDimension, StorySource
from src.core.db.models import JudgeDimensionScore, JudgeEvaluation
from src.core.schemas.jsonb import JudgeEvaluationPayload
from src.domains.evaluation.judge_dimensions import DIMENSIONS, SCORE_MAX, SCORE_MIN

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · evaluaciones del juez LaaJ
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)


def _extract_dimension_block(payload: dict[str, Any]) -> dict[str, Any] | None:
    """Devuelve el sub-dict que contiene `dimensions` + `rationales`.

    Toleramos 3 shapes del payload del juez (mismos paths que el backfill
    de migration 0023):
    - single-candidate: `payload["evaluation"]`
    - multi-candidate: `payload["winner_evaluation"]`
    - flat (pair blob): `payload` mismo si tiene `dimensions` top-level
    """
    for candidate in (
        payload.get("evaluation"),
        payload.get("winner_evaluation"),
        payload,
    ):
        if isinstance(candidate, dict) and isinstance(candidate.get("dimensions"), dict):
            return candidate
    return None


def _build_dimension_scores(judge_evaluation_id: uuid.UUID, payload: dict[str, Any]) -> list[JudgeDimensionScore]:
    """Convierte el payload del juez en N filas tipadas. Devuelve solo las
    dimensiones presentes con score numérico en rango; el resto se omite
    (la tabla no las acepta como NULL: 5 filas o las que se hayan podido
    parsear, sin completar con basura)."""
    block = _extract_dimension_block(payload)
    if block is None:
        return []

    dims = block.get("dimensions", {})
    rationales = block.get("rationales", {}) if isinstance(block.get("rationales"), dict) else {}

    rows: list[JudgeDimensionScore] = []
    skipped: dict[str, str] = {}
    for dim_name in DIMENSIONS:
        raw_score = dims.get(dim_name)
        try:
            score = int(round(float(raw_score)))
        except (TypeError, ValueError):
            skipped[dim_name] = f"non-numeric: {raw_score!r}"
            continue
        if score < SCORE_MIN or score > SCORE_MAX:
            skipped[dim_name] = f"out-of-range: {score}"
            continue
        rationale = rationales.get(dim_name) if isinstance(rationales, dict) else None
        rationale_dict: dict[str, Any] = rationale if isinstance(rationale, dict) else {}
        rows.append(
            JudgeDimensionScore(
                judge_evaluation_id=judge_evaluation_id,
                dimension=JudgeDimension(dim_name),
                score=score,
                explanation=(str(rationale_dict.get("explanation") or "").strip() or None),
                missing_for_excellence=(str(rationale_dict.get("missing_for_excellence") or "").strip() or None),
            )
        )
    if skipped:
        # WHY: si el LLM devolvio una dim invalida (null / fuera de rango), la
        # `judge_evaluation` termina con <5 filas en `judge_dimension_scores`.
        # No hay CHECK que lo prevenga (la cardinalidad fija no es expresable
        # en SQL sin trigger); el front muestra las dims ausentes como None.
        # Si esto aparece seguido, hay que loguear al juez para ver que devolvio.
        logger.warning(
            "judge dimension scores incompletos: %d/%d dims persistidas",
            len(rows),
            len(DIMENSIONS),
            extra={
                "judge_evaluation_id": str(judge_evaluation_id),
                "skipped_dimensions": skipped,
            },
        )
    return rows


def _coerce_source(raw: str | None) -> StorySource:
    """Mapea valores legacy/string al StorySource correcto.

    'app' es el alias histórico de 'requerimiento' (flow autenticado);
    cualquier valor reconocido se respeta; None o desconocido cae al
    default seguro REQUERIMIENTO.
    """
    if raw is None or raw in ("", "app"):
        return StorySource.REQUERIMIENTO
    try:
        return StorySource(raw)
    except ValueError:
        return StorySource.REQUERIMIENTO


class JudgeEvaluationsRepository:
    def upsert(
        self,
        db: Session,
        *,
        story_generation_id: uuid.UUID,
        run_id: str,
        payload: JudgeEvaluationPayload,
    ) -> JudgeEvaluation:
        """Upsert por `story_generation_id` (UNIQUE) + escribe N filas en
        `judge_dimension_scores`. El caller (router / service) garantiza
        que `payload` ya esta validado vía Pydantic en el boundary."""
        # Dump del modelo a dict para (a) persistir como audit trail en
        # payload_json y (b) que _build_dimension_scores recorra los 3
        # paths posibles (evaluation / winner_evaluation / flat) sobre el
        # mismo shape original.
        payload_dict = payload.model_dump(mode="json")

        row = db.scalars(
            select(JudgeEvaluation).where(
                JudgeEvaluation.story_generation_id == story_generation_id,
                JudgeEvaluation.deleted_at.is_(None),
            )
        ).first()

        fields = {
            "run_id": run_id,
            # Acepta str (payload legacy puede traer 'app') o StorySource.
            # `_coerce_source` mapea cualquier valor reconocido al StorySource
            # apropiado; default a REQUERIMIENTO (flow autenticado).
            "source": _coerce_source(payload.source),
            "mode_id": payload.mode,
            "generation_model": payload.generation_model,
            "judge_model": payload.judge_model,
            "payload_json": payload_dict,
        }

        if row is None:
            row = JudgeEvaluation(story_generation_id=story_generation_id, **fields)
            db.add(row)
            db.flush()
        else:
            for key, value in fields.items():
                setattr(row, key, value)
            db.flush()
            # En upsert el set anterior se reemplaza atomicamente.
            db.execute(delete(JudgeDimensionScore).where(JudgeDimensionScore.judge_evaluation_id == row.id))

        for score_row in _build_dimension_scores(row.id, payload_dict):
            db.add(score_row)
        db.flush()
        return row

    def get_by_run_id(self, db: Session, run_id: str) -> JudgeEvaluation | None:
        return db.scalars(
            select(JudgeEvaluation).where(
                JudgeEvaluation.run_id == run_id,
                JudgeEvaluation.deleted_at.is_(None),
            )
        ).first()

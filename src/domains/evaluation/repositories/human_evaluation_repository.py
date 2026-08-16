from __future__ import annotations

import uuid
from collections.abc import Mapping
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.core.db.enums import JudgeDimension
from src.core.db.models import HumanEvaluationDimensionScore, HumanEvaluationRecord

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · rúbrica humana
# ──────────────────────────────────────────────────────────────────────────────


class HumanEvaluationRepository:
    def create(
        self,
        db: Session,
        *,
        user_id: uuid.UUID,
        run_id: str | None,
        payload_json: dict[str, Any],
        document_snapshot_json: dict[str, Any] | None = None,
    ) -> HumanEvaluationRecord:
        row = HumanEvaluationRecord(
            user_id=user_id,
            run_id=run_id,
            payload_json=payload_json,
            document_snapshot_json=document_snapshot_json,
        )
        db.add(row)
        db.flush()
        return row

    def get_latest_for_run(self, db: Session, user_id: uuid.UUID, run_id: str) -> HumanEvaluationRecord | None:
        """Última evaluación humana del usuario para una corrida dada (no borrada)."""
        stmt = (
            select(HumanEvaluationRecord)
            .where(
                HumanEvaluationRecord.user_id == user_id,
                HumanEvaluationRecord.run_id == run_id,
                HumanEvaluationRecord.deleted_at.is_(None),
            )
            .order_by(HumanEvaluationRecord.created_at.desc())
            .limit(1)
        )
        return db.scalars(stmt).first()

    def upsert_dimension_scores(
        self,
        db: Session,
        *,
        human_evaluation_id: uuid.UUID,
        scores: Mapping[JudgeDimension, int],
    ) -> None:
        """Reemplaza atomicamente las filas de la rubrica (5 dims) del eval.

        DELETE existing + INSERT N. El CHECK score 1..10 a nivel DB es la
        red de seguridad final; el boundary HTTP (Pydantic) valida primero.
        El `payload_json` del padre NO se toca (es audit trail intacto).
        """
        db.execute(
            delete(HumanEvaluationDimensionScore).where(
                HumanEvaluationDimensionScore.human_evaluation_id == human_evaluation_id
            )
        )
        rows = [
            HumanEvaluationDimensionScore(
                human_evaluation_id=human_evaluation_id,
                dimension=dim,
                score=score,
            )
            for dim, score in scores.items()
        ]
        db.add_all(rows)
        db.flush()

    def get_scores_dict(
        self,
        db: Session,
        *,
        human_evaluation_id: uuid.UUID,
    ) -> dict[str, int]:
        """Reconstruye el shape `{dim: score}` para el contrato HTTP."""
        rows = db.scalars(
            select(HumanEvaluationDimensionScore).where(
                HumanEvaluationDimensionScore.human_evaluation_id == human_evaluation_id
            )
        ).all()
        return {r.dimension.value: r.score for r in rows}

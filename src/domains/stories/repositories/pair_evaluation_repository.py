"""Repository de `pair_evaluations` + `pair_dimension_scores`.

Encapsula los writes/reads de la rubrica humana del evaluator-public.
Hasta PR-NORM1 la logica estaba inline en `services/story/pairs.py`;
con la normalizacion de scores a tabla relacional conviene aislarla
para que el seam de upsert sea testeable.
"""

from __future__ import annotations

import uuid
from collections.abc import Mapping

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.core.db.enums import JudgeDimension, PairSide
from src.core.db.models import PairDimensionScore

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · evaluaciones de pares (rúbrica humana evaluator-public)
# ──────────────────────────────────────────────────────────────────────────────


class PairEvaluationsRepository:
    def upsert_dimension_scores(
        self,
        db: Session,
        *,
        pair_evaluation_id: uuid.UUID,
        scores_a: Mapping[JudgeDimension, int],
        scores_b: Mapping[JudgeDimension, int],
    ) -> None:
        """Reemplaza atomicamente las 10 filas (5 dims x 2 sides) del pair eval.

        DELETE existing + INSERT N. El CHECK score 1..10 a nivel DB es la
        red de seguridad final; el boundary HTTP (Pydantic) valida primero.
        """
        db.execute(delete(PairDimensionScore).where(PairDimensionScore.pair_evaluation_id == pair_evaluation_id))
        rows: list[PairDimensionScore] = []
        for dim, score in scores_a.items():
            rows.append(
                PairDimensionScore(
                    pair_evaluation_id=pair_evaluation_id,
                    side=PairSide.A,
                    dimension=dim,
                    score=score,
                )
            )
        for dim, score in scores_b.items():
            rows.append(
                PairDimensionScore(
                    pair_evaluation_id=pair_evaluation_id,
                    side=PairSide.B,
                    dimension=dim,
                    score=score,
                )
            )
        db.add_all(rows)
        db.flush()

    def get_scores_dicts(
        self,
        db: Session,
        *,
        pair_evaluation_id: uuid.UUID,
    ) -> tuple[dict[str, int], dict[str, int]]:
        """Reconstruye los 2 dicts `{dim: score}` (A, B) del contrato HTTP."""
        rows = db.scalars(
            select(PairDimensionScore).where(PairDimensionScore.pair_evaluation_id == pair_evaluation_id)
        ).all()
        a = {r.dimension.value: r.score for r in rows if r.side == PairSide.A}
        b = {r.dimension.value: r.score for r in rows if r.side == PairSide.B}
        return a, b

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.api.dependencies import CurrentUser
from src.api.global_schemas import HumanEvaluationSaveResponse, HumanRubricEvaluationRequest
from src.core.db.session import get_db
from src.domains.evaluation.services.human_evaluation_service import HumanEvaluationService

# ──────────────────────────────────────────────────────────────────────────────
# ROUTER · /api/human-evaluation
# ──────────────────────────────────────────────────────────────────────────────

router = APIRouter(tags=["evaluation"])
_service = HumanEvaluationService()


@router.post("/api/human-evaluation")
def save_human_rubric_evaluation(
    body: HumanRubricEvaluationRequest,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> HumanEvaluationSaveResponse:
    return HumanEvaluationSaveResponse.model_validate(_service.save(db, uuid.UUID(str(user.id)), body))

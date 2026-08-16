"""Persistencia de rúbrica humana (PostgreSQL)."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from src.api.global_schemas import RUBRIC_CRITERIA_KEYS, HumanRubricEvaluationRequest
from src.core.db.enums import JudgeDimension
from src.domains.admin.audit_repository import AuditRepository
from src.domains.evaluation.repositories.human_evaluation_repository import HumanEvaluationRepository
from src.domains.stories.repositories.story_repository import StoryRepository

# ──────────────────────────────────────────────────────────────────────────────
# SERVICE · evaluación humana (persistencia de la rúbrica)
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)


class HumanEvaluationService:
    def __init__(self) -> None:
        self._repo = HumanEvaluationRepository()
        self._audit = AuditRepository()
        self._stories = StoryRepository()

    def _document_snapshot_for_run(self, db: Session, user_id: uuid.UUID, run_id: str | None) -> dict[str, Any] | None:
        if not run_id:
            return None
        doc = self._stories.get_document_by_run_id_for_user(db, user_id, run_id)
        if doc is None:
            return None
        latest = self._stories.get_latest_revision(db, story_document_id=doc.id)
        return {
            "document_id": str(doc.id),
            "run_id": doc.run_id,
            "title": doc.title,
            "body_plain": doc.body_plain,
            "body_editor_json": doc.body_editor_json,
            "body_aux_json": doc.body_aux_json if doc.body_aux_json is not None else {},
            "editor_schema_version": doc.editor_schema_version,
            "document_updated_at": doc.updated_at.isoformat() if doc.updated_at else None,
            "latest_revision": latest.revision if latest else None,
            "latest_revision_id": str(latest.id) if latest else None,
            "latest_revision_created_at": latest.created_at.isoformat() if latest and latest.created_at else None,
        }

    def save(
        self,
        db: Session,
        user_id: uuid.UUID,
        body: HumanRubricEvaluationRequest,
    ) -> dict[str, Any]:
        ordered_scores = {k: int(body.scores[k]) for k in sorted(RUBRIC_CRITERIA_KEYS)}
        avg = round(sum(ordered_scores.values()) / len(ordered_scores), 2)
        saved_at = datetime.now(UTC).isoformat()
        doc_snap = self._document_snapshot_for_run(db, user_id, body.run_id)
        record: dict[str, Any] = {
            "source": "human_rubric",
            "saved_at": saved_at,
            **body.model_dump(mode="json"),
            "scores": ordered_scores,
            "average": avg,
        }
        if doc_snap is not None:
            record["document_snapshot"] = doc_snap
        eval_row = self._repo.create(
            db,
            user_id=user_id,
            run_id=body.run_id,
            payload_json=record,
            document_snapshot_json=doc_snap,
        )
        # WHY: `payload_json.scores` es un SNAPSHOT INMUTABLE del shape recibido
        # del FE (audit trail). La fuente de verdad para queries y reportes es
        # `human_evaluation_dimension_scores`. NO actualizar `payload_json.scores`
        # a posteriori; si los scores cambian, escribir solo en dim_scores.
        self._repo.upsert_dimension_scores(
            db,
            human_evaluation_id=eval_row.id,
            scores={JudgeDimension(k): v for k, v in ordered_scores.items()},
        )
        self._audit.add_activity(
            db,
            user_id=user_id,
            event_type="HUMAN_EVALUATION_SAVED",
            metadata_json={"run_id": body.run_id},
        )
        db.commit()
        return {"saved": True}

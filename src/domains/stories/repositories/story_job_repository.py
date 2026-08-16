from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.db.models import StoryJob

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · story jobs (generación en background)
# ──────────────────────────────────────────────────────────────────────────────


class StoryJobRepository:
    def create(
        self,
        db: Session,
        *,
        user_id: uuid.UUID,
        request_json: dict[str, Any],
        source: str | None,
    ) -> StoryJob:
        job = StoryJob(
            user_id=user_id,
            status="queued",
            source=source,
            request_json=request_json,
        )
        db.add(job)
        db.flush()
        return job

    def get_for_user(self, db: Session, *, user_id: uuid.UUID, job_id: uuid.UUID) -> StoryJob | None:
        stmt = select(StoryJob).where(StoryJob.id == job_id, StoryJob.user_id == user_id)
        return db.scalars(stmt).first()

    def get(self, db: Session, job_id: uuid.UUID) -> StoryJob | None:
        return db.get(StoryJob, job_id)

    def mark_running(self, db: Session, *, job_id: uuid.UUID) -> None:
        job = db.get(StoryJob, job_id)
        if job is None:
            return
        job.status = "running"
        job.started_at = datetime.now(UTC)
        db.flush()

    def mark_completed(
        self,
        db: Session,
        *,
        job_id: uuid.UUID,
        result_json: dict[str, Any],
        generation_id: uuid.UUID | None,
    ) -> None:
        job = db.get(StoryJob, job_id)
        if job is None:
            return
        job.status = "completed"
        job.result_json = result_json
        job.generation_id = generation_id
        job.completed_at = datetime.now(UTC)
        db.flush()

    def mark_failed(
        self,
        db: Session,
        *,
        job_id: uuid.UUID,
        error_status: int,
        error_message: str,
    ) -> None:
        job = db.get(StoryJob, job_id)
        if job is None:
            return
        job.status = "failed"
        job.error_status = error_status
        job.error_message = error_message[:4000]
        job.completed_at = datetime.now(UTC)
        db.flush()

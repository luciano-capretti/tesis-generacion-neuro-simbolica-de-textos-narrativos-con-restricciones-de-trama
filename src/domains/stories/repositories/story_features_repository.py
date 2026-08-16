"""Persistencia de features de app (runtime, 1:1 con `story_generations`)."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.db.models import StoryFeatures
from src.core.schemas.jsonb import FeaturesPayload

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · features de app (runtime)
# ──────────────────────────────────────────────────────────────────────────────


class StoryFeaturesRepository:
    def upsert(
        self,
        db: Session,
        *,
        story_generation_id: uuid.UUID,
        run_id: str,
        payload: FeaturesPayload,
    ) -> StoryFeatures:
        """Upsert por `story_generation_id` (único). El caller (router /
        service) garantiza que `payload` ya esta validado vía Pydantic
        en el boundary HTTP."""
        row = db.scalars(
            select(StoryFeatures).where(
                StoryFeatures.story_generation_id == story_generation_id,
                StoryFeatures.deleted_at.is_(None),
            )
        ).first()

        fields = {
            "run_id": run_id,
            "title": payload.title,
            "author": payload.author,
            "genre": payload.genre,
            "tone": payload.tone,
            "narrative_style": payload.narrative_style,
            "setting": payload.setting,
            "plot_summary": payload.plot_summary,
            # PR-NORM3 (0039): cols renombradas + TEXT[] nativo.
            "characters": payload.characters,
            "themes": payload.themes,
            "aoi_names": payload.aoi_names,
            # payload_json mantiene el dict original como audit trail del
            # productor (incluye campos extras vía `extra="allow"`).
            "payload_json": payload.model_dump(mode="json"),
        }

        if row is None:
            row = StoryFeatures(story_generation_id=story_generation_id, **fields)
            db.add(row)
        else:
            for key, value in fields.items():
                setattr(row, key, value)
        db.flush()
        return row

    def get_by_run_id(self, db: Session, run_id: str) -> StoryFeatures | None:
        return db.scalars(
            select(StoryFeatures).where(
                StoryFeatures.run_id == run_id,
                StoryFeatures.deleted_at.is_(None),
            )
        ).first()

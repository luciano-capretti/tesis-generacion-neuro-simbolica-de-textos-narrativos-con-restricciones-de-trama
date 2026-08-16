"""Persistencia de features del corpus de investigación (idempotente por `story_id`)."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.db.models import CorpusFeatures
from src.core.schemas.jsonb import FeaturesPayload

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · features del corpus de investigación
# ──────────────────────────────────────────────────────────────────────────────


class CorpusFeaturesRepository:
    def upsert(
        self,
        db: Session,
        *,
        story_id: str,
        payload: FeaturesPayload,
        saved_path: str | None = None,
    ) -> CorpusFeatures:
        """Upsert idempotente por `story_id`. El caller (script de
        ingestion) garantiza que `payload` ya esta validado vía Pydantic
        en el boundary."""
        row = db.scalars(
            select(CorpusFeatures).where(
                CorpusFeatures.story_id == story_id,
                CorpusFeatures.deleted_at.is_(None),
            )
        ).first()

        fields = {
            "title": payload.title,
            "author": payload.author,
            "genre": payload.genre,
            "tone": payload.tone,
            "narrative_style": payload.narrative_style,
            "setting": payload.setting,
            "plot_summary": payload.plot_summary,
            # PR-NORM3 (0040): cols renombradas + TEXT[] nativo.
            "characters": payload.characters,
            "themes": payload.themes,
            "aoi_names": payload.aoi_names,
            "payload_json": payload.model_dump(mode="json"),
            "saved_path": saved_path,
        }

        if row is None:
            row = CorpusFeatures(story_id=story_id, **fields)
            db.add(row)
        else:
            for key, value in fields.items():
                setattr(row, key, value)
            row.updated_at = datetime.now(UTC)
        db.flush()
        return row

    def get_by_story_id(self, db: Session, story_id: str) -> CorpusFeatures | None:
        return db.scalars(
            select(CorpusFeatures).where(
                CorpusFeatures.story_id == story_id,
                CorpusFeatures.deleted_at.is_(None),
            )
        ).first()

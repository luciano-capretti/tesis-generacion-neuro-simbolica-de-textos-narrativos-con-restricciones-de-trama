"""Modelos ORM del dominio evaluation: evaluación humana + LaaJ.

`HumanEvaluationRecord`: payload de evaluación humana (rúbrica 5
dimensiones) asociado a un `run_id` de `story_generations`.
`JudgeEvaluation`: evaluación LaaJ (LLM-as-a-Judge) 1:1 con
`story_generations`. Doble escritura con
`data/evaluations/app/{run_id}.json`.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Integer, SmallInteger, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.db.base import Base
from src.core.db.enums import (
    JUDGE_SCORE_MAX,
    JUDGE_SCORE_MIN,
    JudgeDimension,
    StorySource,
    enum_values,
)

# ──────────────────────────────────────────────────────────────────────────────
# MODELOS ORM · evaluation (humana + LaaJ)
# ──────────────────────────────────────────────────────────────────────────────


class HumanEvaluationRecord(Base):
    __tablename__ = "human_evaluation_records"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    run_id: Mapped[str | None] = mapped_column(String(220), nullable=True, index=True)
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    document_snapshot_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    dimension_scores: Mapped[list[HumanEvaluationDimensionScore]] = relationship(
        "HumanEvaluationDimensionScore",
        back_populates="human_evaluation",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
    )


class HumanEvaluationDimensionScore(Base):
    """Score por dimension de una evaluacion humana (rubrica 5 dims, 1..10).

    Normaliza `human_evaluation_records.payload_json.scores` (JSONB anidado)
    en filas relacionales con PK compuesta + CHECK 1..10. Mismo patron que
    `judge_dimension_scores` (PR-DB3) y `pair_dimension_scores` (PR-NORM1).

    `payload_json` se MANTIENE intacto en el padre como audit trail
    (contiene `document_snapshot`, `saved_at`, `source` ademas de los scores).
    """

    __tablename__ = "human_evaluation_dimension_scores"

    human_evaluation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("human_evaluation_records.id", ondelete="CASCADE"),
        primary_key=True,
    )
    dimension: Mapped[JudgeDimension] = mapped_column(
        Enum(
            JudgeDimension,
            name="judge_dimension",
            create_type=False,
            native_enum=True,
            values_callable=enum_values,
        ),
        primary_key=True,
    )
    score: Mapped[int] = mapped_column(
        SmallInteger,
        CheckConstraint(
            f"score BETWEEN {JUDGE_SCORE_MIN} AND {JUDGE_SCORE_MAX}",
            name="ck_human_eval_dim_score_range",
        ),
        nullable=False,
    )

    human_evaluation: Mapped[HumanEvaluationRecord] = relationship(back_populates="dimension_scores")


class JudgeDimensionScore(Base):
    """Score por dimensión de una evaluación LaaJ. 5 filas por
    `judge_evaluations` (una por cada dimensión de la rúbrica). El blob
    original sigue viviendo en `judge_evaluations.payload_json` como audit
    trail del LLM; esta tabla es la fuente de verdad para queries y
    correlación humano↔LaaJ.
    """

    __tablename__ = "judge_dimension_scores"

    judge_evaluation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("judge_evaluations.id", ondelete="CASCADE"),
        primary_key=True,
    )
    dimension: Mapped[JudgeDimension] = mapped_column(
        Enum(
            JudgeDimension,
            name="judge_dimension",
            create_type=False,
            native_enum=True,
            values_callable=enum_values,
        ),
        primary_key=True,
    )
    score: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    missing_for_excellence: Mapped[str | None] = mapped_column(Text, nullable=True)

    __table_args__ = (
        CheckConstraint(
            f"score BETWEEN {JUDGE_SCORE_MIN} AND {JUDGE_SCORE_MAX}",
            name="ck_judge_dimension_score_range",
        ),
    )


class JudgeEvaluation(Base):
    """Evaluación automática del juez LLM (sólo cuando el flow la produce). 1:1 con
    `story_generations`. Doble escritura con `data/evaluations/app/{run_id}.json`."""

    __tablename__ = "judge_evaluations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    story_generation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_generations.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    run_id: Mapped[str] = mapped_column(String(220), nullable=False, index=True)
    source: Mapped[StorySource] = mapped_column(
        Enum(
            StorySource,
            name="story_source",
            create_type=False,
            native_enum=True,
            values_callable=enum_values,
        ),
        nullable=False,
        default=StorySource.REQUERIMIENTO,
        server_default=StorySource.REQUERIMIENTO.value,
    )
    mode_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    generation_model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    judge_model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    schema_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    dimension_scores: Mapped[list[JudgeDimensionScore]] = relationship(
        JudgeDimensionScore,
        backref="judge_evaluation",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
    )

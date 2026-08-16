"""Modelos ORM del dominio pairing (evaluator-public): pares cross-modo
y su evaluación humana asociada (rúbrica 5 dimensiones por cuento).
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, SmallInteger, String, Text, func
from sqlalchemy.dialects.postgresql import INET, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.db.base import Base
from src.core.db.enums import (
    JUDGE_SCORE_MAX,
    JUDGE_SCORE_MIN,
    JudgeDimension,
    PairSide,
    PairType,
    enum_values,
)

# ──────────────────────────────────────────────────────────────────────────────
# MODELOS ORM · pairing (evaluator-public)
# ──────────────────────────────────────────────────────────────────────────────


class StoryPair(Base):
    """Par de cuentos generados side-by-side para evaluacion humana publica.

    Junta dos `story_generations` (cada uno con su `mode_id` real) bajo un
    `pair_type` cross-modo (`0v3` | `0v4` | `3v4`). Los modos reales A/B se
    guardan aca pero NO se exponen al cliente publico (blindado).

    La evaluacion LaaJ por cuento vive en `judge_evaluations` (1:1 con
    `story_generations`) + `judge_dimension_scores` (5 filas por eval).
    Hasta migration 0025 se guardaba duplicada como blob JSONB en
    `judge_eval_a/b`; ahora se accede via JOIN `story_a_id/b_id`.

    `client_fingerprint` (opcional) guarda una huella enviada por el cliente HTTP
    al crear el par. `is_evaluated` marca si ya hubo submit de puntajes humanos
    (`pair_evaluations`), para filtrar abandonos sin depender sólo del JOIN.
    """

    __tablename__ = "story_pairs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    preset_id: Mapped[str] = mapped_column(String(64), nullable=False)
    pair_type: Mapped[PairType] = mapped_column(
        Enum(
            PairType,
            name="pair_type",
            create_type=False,
            native_enum=True,
            values_callable=enum_values,
        ),
        nullable=False,
        index=True,
    )
    story_a_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_generations.id", ondelete="SET NULL"),
        nullable=True,
    )
    story_b_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_generations.id", ondelete="SET NULL"),
        nullable=True,
    )
    a_mode: Mapped[str] = mapped_column(String(8), nullable=False)
    b_mode: Mapped[str] = mapped_column(String(8), nullable=False)
    # Modelo generador del par (uno solo para ambos cuentos, PR #96).
    # Denormalizado acá para que el balanceo consulte la dimensión modelo sin
    # JOIN a `story_generations`. Nullable: pares previos a esta columna.
    generation_model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # PR-NORM2 (migration 0036): `payload_overrides` split en escalar
    # `plot_override` + JSONB `characters_override_json`. El @property
    # reconstruye el shape legacy `{plot_override, characters_override}`.
    plot_override: Mapped[str | None] = mapped_column(Text, nullable=True)
    characters_override_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB, nullable=True)
    client_fingerprint: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_evaluated: Mapped[bool] = mapped_column(default=False, nullable=False, server_default="false", index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )

    @property
    def payload_overrides(self) -> dict[str, Any] | None:
        if self.plot_override is None and self.characters_override_json is None:
            return None
        out: dict[str, Any] = {}
        if self.plot_override is not None:
            out["plot_override"] = self.plot_override
        if self.characters_override_json is not None:
            out["characters_override"] = self.characters_override_json
        return out


class PairEvaluation(Base):
    """Evaluacion humana de un `StoryPair`. Un solo eval por par (UNIQUE).

    Scores son ints 0..10 por las 5 rubricas (sensicality, novelty,
    pragmaticality, desarrollo_personajes, cierre_resolucion) por cada
    cuento del par.
    """

    __tablename__ = "pair_evaluations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    pair_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_pairs.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    client_fingerprint: Mapped[str | None] = mapped_column(Text, nullable=True)
    # IP del evaluador (server-side). PII: nunca se expone en respuestas públicas.
    client_ip: Mapped[str | None] = mapped_column(INET, nullable=True)

    # Telemetría client-reported de las dos pantallas del flujo (best-effort: si el
    # FE no las manda, quedan NULL y el submit de scores igual se guarda).
    time_init_config: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    time_finish_config: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    time_init_readevaluate: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    time_finish_readevaluate: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    dimension_scores: Mapped[list[PairDimensionScore]] = relationship(
        back_populates="pair_evaluation",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
    )
    survey: Mapped[PairSurvey | None] = relationship(
        back_populates="pair_evaluation",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
        uselist=False,
    )


class PairDimensionScore(Base):
    """Filas tipadas de la rubrica humana por (par, side, dimension).

    Normaliza `pair_evaluations.scores_a` + `scores_b` (JSONB, 5 dims c/u)
    en filas relacionales. PK compuesta garantiza 1 score por
    (pair_eval, side, dimension); CHECK score 1..10 a nivel DB es la red
    de seguridad final. Mismo patron que `judge_dimension_scores` (PR-DB3).

    `scores_a`/`scores_b` se DROPean en migration 0028 una vez integrado
    el repositorio + boundary HTTP.
    """

    __tablename__ = "pair_dimension_scores"

    pair_evaluation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("pair_evaluations.id", ondelete="CASCADE"),
        primary_key=True,
    )
    side: Mapped[PairSide] = mapped_column(
        Enum(
            PairSide,
            name="pair_side",
            create_type=False,
            native_enum=True,
            values_callable=enum_values,
        ),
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
            name="ck_pair_dim_score_range",
        ),
        nullable=False,
    )

    pair_evaluation: Mapped[PairEvaluation] = relationship(back_populates="dimension_scores")


class PairSurvey(Base):
    """Encuesta post-evaluación del evaluador público — 1 fila por evaluación.

    Tres preguntas fijas con columnas dedicadas y nombradas (`liked` /
    `disliked` / `comments`) en lugar de filas EAV: la tabla se lee sola y el
    análisis no necesita pivotear. Relación 1:1 con `PairEvaluation`. El texto
    de cada pregunta vive en i18n del FE; acá solo el contenido. Las respuestas
    vacías quedan en NULL. `survey_version` permite cambiar el set de preguntas
    sin perder trazabilidad del análisis.
    """

    __tablename__ = "pair_surveys"

    pair_evaluation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("pair_evaluations.id", ondelete="CASCADE"),
        primary_key=True,
    )
    liked: Mapped[str | None] = mapped_column(
        Text,
        CheckConstraint("char_length(liked) <= 4000", name="ck_pair_survey_liked_len"),
        nullable=True,
    )
    disliked: Mapped[str | None] = mapped_column(
        Text,
        CheckConstraint("char_length(disliked) <= 4000", name="ck_pair_survey_disliked_len"),
        nullable=True,
    )
    comments: Mapped[str | None] = mapped_column(
        Text,
        CheckConstraint("char_length(comments) <= 4000", name="ck_pair_survey_comments_len"),
        nullable=True,
    )
    survey_version: Mapped[int] = mapped_column(SmallInteger, nullable=False, server_default="1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    pair_evaluation: Mapped[PairEvaluation] = relationship(back_populates="survey")

"""Modelos ORM del dominio stories: generaciones, documentos editables,
revisiones, anotaciones, sugerencias LLM, features extraídas y jobs.

`StoryGeneration` es la fila raíz por ejecución del generador (runtime).
`StoryDocument` la versión editable que persiste el usuario (con su
historial en `StoryRevision`).
`StoryFeatures` y `CorpusFeatures` son features extraídas (runtime y
corpus de investigación, respectivamente).
`StoryJob` representa una generación en background (poll-friendly).
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.db.base import Base
from src.core.db.enums import RevisionAuthorKind, StoryMode, StorySource, enum_values
from src.core.db.models.auth_models import User

# ──────────────────────────────────────────────────────────────────────────────
# MODELOS ORM · stories
# ──────────────────────────────────────────────────────────────────────────────


class StoryGeneration(Base):
    __tablename__ = "story_generations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    run_id: Mapped[str] = mapped_column(String(220), unique=True, nullable=False, index=True)
    request_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    llm_response_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    story_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    prompt_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    completion_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    finish_reason: Mapped[str | None] = mapped_column(String(32), nullable=True)
    plot_schema_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    mode_id: Mapped[StoryMode | None] = mapped_column(
        Enum(
            StoryMode,
            name="story_mode",
            create_type=False,
            native_enum=True,
            values_callable=enum_values,
        ),
        nullable=True,
    )
    generation_model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Temperatura efectiva pasada al LLM (escalar promovido desde request_json
    # en migration 0041 para poder agrupar/filtrar por temperatura sin parsear
    # el JSONB). CHECK 0..2 a nivel DB. NUMERIC(5,4) preserva los 4 decimales
    # del preset (0.6666 / 1.3333) tras el widen en migration 0043.
    temperature: Mapped[Decimal | None] = mapped_column(Numeric(5, 4), nullable=True)
    source: Mapped[StorySource | None] = mapped_column(
        Enum(
            StorySource,
            name="story_source",
            create_type=False,
            native_enum=True,
            values_callable=enum_values,
        ),
        nullable=True,
    )
    is_favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    comparison_payload: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship()


class StoryGenerationPrompt(Base):
    """Prompt ensamblado (system + user) y respuesta cruda del LLM de una
    generación. 1:1 con `story_generations` (satélite, mismo patrón que
    `StoryFeatures`).

    Vive fuera de la tabla raíz a propósito: son blobs pesados de
    auditoría/investigación que se consultan rara vez, así que no engordan
    `story_generations` ni su `llm_response_json` (que sigue liviano con solo
    finish_reason + usage). `llm_raw_response_json` es el `model_dump()` del
    objeto del SDK del proveedor (OpenAI/Gemini): usage detallado, ids,
    system_fingerprint, safety ratings, etc. — todo lo que el provider
    descartaba al normalizar a `LLMCompletion`.
    """

    __tablename__ = "story_generation_prompts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    story_generation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_generations.id", ondelete="CASCADE"),
        nullable=False,
        # `unique=True` ya crea el índice B-tree que cubre el lookup por FK; no
        # agregamos `index=True` para no duplicar índice sobre la misma columna.
        unique=True,
    )
    system_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    user_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Contexto del armado del prompt (también vive en `request_json`; se
    # denormaliza acá para poder filtrar sin parsear el request). NULL en
    # modos sin AOIs (0/1).
    generation_method: Mapped[str | None] = mapped_column(String(32), nullable=True)
    interleaving_strategy: Mapped[str | None] = mapped_column(String(32), nullable=True)
    llm_raw_response_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    # Modo 2 hace DOS llamadas al LLM: la realización va en system/user/raw de arriba,
    # y la planificación (1ª llamada que arma el PlotSchema) en estas columnas. NULL en
    # los demás modos (que hacen una sola llamada).
    planning_system_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    planning_user_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    planning_llm_raw_response_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class StoryDocument(Base):
    __tablename__ = "story_documents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_generation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_generations.id", ondelete="SET NULL"),
        nullable=True,
    )
    run_id: Mapped[str] = mapped_column(String(220), nullable=False, index=True)
    title: Mapped[str | None] = mapped_column(Text, nullable=True)
    body_plain: Mapped[str | None] = mapped_column(Text, nullable=True)
    body_editor_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    # PR-NORM2 (migration 0034): `body_aux_json` split en escalar `body_notes`
    # + JSONB `body_marks_json`. El @property reconstruye el shape legacy
    # `{marks, notes}` para readers.
    body_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    body_marks_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB, nullable=True)
    editor_schema_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship()

    @property
    def body_aux_json(self) -> dict[str, Any] | None:
        if self.body_notes is None and self.body_marks_json is None:
            return None
        return {"marks": self.body_marks_json or [], "notes": self.body_notes or ""}


class StoryRevision(Base):
    __tablename__ = "story_revisions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    story_document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    revision: Mapped[int] = mapped_column(Integer, nullable=False)
    parent_revision_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_revisions.id", ondelete="SET NULL"),
        nullable=True,
    )
    author_kind: Mapped[RevisionAuthorKind] = mapped_column(
        Enum(
            RevisionAuthorKind,
            name="revision_author_kind",
            create_type=False,
            native_enum=True,
            values_callable=enum_values,
        ),
        nullable=False,
    )
    snapshot_plain: Mapped[str | None] = mapped_column(Text, nullable=True)
    snapshot_editor_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    # PR-NORM2 (migration 0035 + 0037): `snapshot_aux_json` y
    # `change_summary_json` split en cols escalares. Properties debajo
    # reconstruyen los shapes legacy.
    snapshot_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    snapshot_marks_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB, nullable=True)
    snapshot_title: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_fields: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    @property
    def snapshot_aux_json(self) -> dict[str, Any] | None:
        if self.snapshot_notes is None and self.snapshot_marks_json is None:
            return None
        return {"marks": self.snapshot_marks_json or [], "notes": self.snapshot_notes or ""}

    @property
    def change_summary_json(self) -> dict[str, Any] | None:
        # El shape legacy era `{updated_fields: [...]}` con esa unica key real
        # (auditoria PR-NORM2). Solo se preserva `updated_fields`.
        # Si en el futuro hace falta otra key, NO usar este property setter:
        # agregar columna nueva o revertir a JSONB con migration explicita.
        if not self.updated_fields:
            return None
        return {"updated_fields": list(self.updated_fields)}


class StoryAnnotation(Base):
    __tablename__ = "story_annotations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    story_document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    revision_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_revisions.id", ondelete="SET NULL"),
        nullable=True,
    )
    kind: Mapped[str] = mapped_column(String(32), nullable=False)  # highlight | underline | comment
    # PR-NORM2 (migration 0030): `anchor_json {start,end}` -> 2 cols INT
    # NOT NULL. `style_json` eliminado en 0031 (columna reservada sin uso real).
    anchor_start: Mapped[int] = mapped_column(Integer, nullable=False)
    anchor_end: Mapped[int] = mapped_column(Integer, nullable=False)
    comment_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_resolved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class LlmTextSuggestion(Base):
    __tablename__ = "llm_text_suggestions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    story_document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # PR-NORM2 (migration 0032): `target_anchor_json {start,end}` -> 2 cols INT.
    anchor_start: Mapped[int] = mapped_column(Integer, nullable=False)
    anchor_end: Mapped[int] = mapped_column(Integer, nullable=False)
    original_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    proposed_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    rationale: Mapped[str | None] = mapped_column(Text, nullable=True)
    model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    request_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    response_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="pending"
    )  # pending | accepted | rejected | superseded
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolved_revision_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_revisions.id", ondelete="SET NULL"),
        nullable=True,
    )
    # Tombstone administrativo. Los repos no filtran por `deleted_at IS NULL`
    # todavia (no hay caso de uso); la columna esta para consistencia con el
    # resto de tablas que soportan soft-delete. Indice parcial en migration 0017.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class StoryFeatures(Base):
    """Features extraídas automáticamente para cada generación runtime (1:1 con
    `story_generations`). Doble escritura con `data/features/app/{run_id}.json`."""

    __tablename__ = "story_features"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    story_generation_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_generations.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    run_id: Mapped[str] = mapped_column(String(220), nullable=False, index=True)
    title: Mapped[str | None] = mapped_column(Text, nullable=True)
    author: Mapped[str | None] = mapped_column(Text, nullable=True)
    genre: Mapped[str | None] = mapped_column(Text, nullable=True)
    tone: Mapped[str | None] = mapped_column(Text, nullable=True)
    narrative_style: Mapped[str | None] = mapped_column(Text, nullable=True)
    setting: Mapped[str | None] = mapped_column(Text, nullable=True)
    plot_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    # PR-NORM3 (migration 0039): 3 arrays JSONB `list[str]` -> TEXT[] nativo
    # con GIN index. Audit trail completo en `payload_json` (incluye estos
    # mismos arrays + campos extras del LLM via Pydantic extra="allow").
    characters: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    themes: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    aoi_names: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    schema_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CorpusFeatures(Base):
    """Features del corpus de investigación (input para scripts). Idempotente por
    `story_id`. Doble escritura con `data/features/{story_id}.json`."""

    __tablename__ = "corpus_features"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    story_id: Mapped[str] = mapped_column(String(220), nullable=False, unique=True, index=True)
    title: Mapped[str | None] = mapped_column(Text, nullable=True)
    author: Mapped[str | None] = mapped_column(Text, nullable=True)
    genre: Mapped[str | None] = mapped_column(Text, nullable=True)
    tone: Mapped[str | None] = mapped_column(Text, nullable=True)
    narrative_style: Mapped[str | None] = mapped_column(Text, nullable=True)
    setting: Mapped[str | None] = mapped_column(Text, nullable=True)
    plot_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    # PR-NORM3 (migration 0040): mismo split que story_features.
    characters: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    themes: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    aoi_names: Mapped[list[str] | None] = mapped_column(ARRAY(Text), nullable=True)
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    schema_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    saved_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class StoryJob(Base):
    """Job de generacion de cuento en background. Se crea con `status='queued'`,
    pasa a `running` cuando arranca el worker, y termina en `completed`
    (con `result_json` + `generation_id`) o `failed` (con `error_message`).

    El front hace POST -> recibe `id` -> polea GET hasta completed/failed.
    El endpoint sincrono legacy `POST /api/story` no crea filas aca."""

    __tablename__ = "story_jobs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="queued"
    )  # queued | running | completed | failed
    source: Mapped[str | None] = mapped_column(String(16), nullable=True)
    request_json: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    result_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    generation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_generations.id", ondelete="SET NULL"),
        nullable=True,
    )
    error_status: Mapped[int | None] = mapped_column(Integer, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Tombstone administrativo. Los repos no filtran por `deleted_at IS NULL`
    # todavia (jobs persisten para audit); columna lista para purga futura.
    # Indice parcial en migration 0017.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

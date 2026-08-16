from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

# Nota: `func` se importa arriba a nivel de módulo (lo usan los métodos
# `_apply_generation_filters`, `count_generations_for_user`, etc.).
from src.core.db.enums import StorySource
from src.core.db.models import (
    HumanEvaluationRecord,
    LlmTextSuggestion,
    StoryDocument,
    StoryGeneration,
    StoryGenerationPrompt,
    StoryRevision,
)

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · stories (generaciones, documentos, revisiones, sugerencias)
# ──────────────────────────────────────────────────────────────────────────────


def _decompose_aux(aux: dict[str, Any] | None) -> tuple[str | None, list[dict[str, Any]] | None]:
    """Aplana el shape legacy `{marks, notes}` a las 2 cols escalares.

    Devuelve `(body_notes, body_marks_json)` o `(snapshot_notes,
    snapshot_marks_json)` segun corresponda. NULL en ambos si el dict
    esta vacio o ambos campos faltan.
    """
    if not aux:
        return None, None
    raw_notes = aux.get("notes")
    notes = raw_notes if isinstance(raw_notes, str) and raw_notes else None
    raw_marks = aux.get("marks")
    marks: list[dict[str, Any]] | None = (
        [m for m in raw_marks if isinstance(m, dict)] or None if isinstance(raw_marks, list) and raw_marks else None
    )
    return notes, marks


def _extract_updated_fields(summary: dict[str, Any] | None) -> list[str] | None:
    """Extrae `updated_fields` del shape legacy `{updated_fields: [...]}`."""
    if not summary:
        return None
    raw = summary.get("updated_fields")
    if not isinstance(raw, list):
        return None
    # Solo strings: `updated_fields` son nombres de columnas. Aceptar ints
    # (y stringificar) enmascararia bugs upstream (code review PR-NORM2).
    fields = [f for f in raw if isinstance(f, str)]
    return fields or None


class StoryRepository:
    def add_generation(
        self,
        db: Session,
        *,
        user_id: uuid.UUID | None,
        run_id: str,
        request_json: dict[str, Any],
        llm_response_json: dict[str, Any],
        story_text: str | None,
        plot_schema_json: dict[str, Any] | None,
        mode_id: str | None,
        generation_model: str | None,
        source: str | None = None,
        comparison_payload: dict[str, Any] | None = None,
        prompt_tokens: int | None = None,
        completion_tokens: int | None = None,
        total_tokens: int | None = None,
        finish_reason: str | None = None,
        temperature: float | Decimal | None = None,
    ) -> StoryGeneration:
        row = StoryGeneration(
            user_id=user_id,
            run_id=run_id,
            request_json=request_json,
            llm_response_json=llm_response_json,
            story_text=story_text,
            plot_schema_json=plot_schema_json,
            mode_id=mode_id,
            generation_model=generation_model,
            source=source,
            comparison_payload=comparison_payload,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=total_tokens,
            finish_reason=finish_reason,
            temperature=temperature,
        )
        db.add(row)
        db.flush()
        return row

    def add_generation_prompt(
        self,
        db: Session,
        *,
        story_generation_id: uuid.UUID,
        system_prompt: str | None,
        user_prompt: str | None,
        generation_method: str | None = None,
        interleaving_strategy: str | None = None,
        llm_raw_response_json: dict[str, Any] | None = None,
        planning_system_prompt: str | None = None,
        planning_user_prompt: str | None = None,
        planning_llm_raw_response_json: dict[str, Any] | None = None,
    ) -> StoryGenerationPrompt:
        """Persiste el satélite 1:1 con el prompt ensamblado + respuesta cruda
        del LLM. FK única: una fila por generación (no upsert; cada generación
        se inserta una sola vez). Las columnas `planning_*` guardan la 1ª llamada
        del Modo 2 (planificación); NULL en los modos de una sola llamada."""
        row = StoryGenerationPrompt(
            story_generation_id=story_generation_id,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            generation_method=generation_method,
            interleaving_strategy=interleaving_strategy,
            llm_raw_response_json=llm_raw_response_json,
            planning_system_prompt=planning_system_prompt,
            planning_user_prompt=planning_user_prompt,
            planning_llm_raw_response_json=planning_llm_raw_response_json,
        )
        db.add(row)
        db.flush()
        return row

    def count_generations_by_source(
        self,
        db: Session,
        *,
        user_id: uuid.UUID | None,
        source: StorySource,
    ) -> int:
        """Cuenta generaciones vivas filtrando por `source`. Si `user_id` es
        None, devuelve el total global (útil para REQTOT / EVTOT).

        `source` es el ENUM PG `story_source` (no string raw): pasar una variante
        inválida como "evaluadores" generaba InvalidTextRepresentation en runtime.
        """
        stmt = select(func.count(StoryGeneration.id)).where(
            StoryGeneration.source == source,
            StoryGeneration.deleted_at.is_(None),
        )
        if user_id is not None:
            stmt = stmt.where(StoryGeneration.user_id == user_id)
        return int(db.execute(stmt).scalar_one() or 0)

    def add_document(
        self,
        db: Session,
        *,
        user_id: uuid.UUID,
        source_generation_id: uuid.UUID,
        run_id: str,
        title: str | None,
        body_plain: str,
        body_editor_json: dict[str, Any],
    ) -> StoryDocument:
        row = StoryDocument(
            user_id=user_id,
            source_generation_id=source_generation_id,
            run_id=run_id,
            title=title,
            body_plain=body_plain,
            body_editor_json=body_editor_json,
        )
        db.add(row)
        db.flush()
        return row

    def add_initial_revision(
        self,
        db: Session,
        *,
        story_document_id: uuid.UUID,
        snapshot_plain: str,
        snapshot_editor_json: dict[str, Any],
        snapshot_aux_json: dict[str, Any] | None = None,
        snapshot_title: str | None = None,
    ) -> StoryRevision:
        # PR-NORM2 (migration 0035): snapshot_aux_json se split en
        # snapshot_notes (TEXT) + snapshot_marks_json (JSONB). Signature
        # legacy preservada; descomposicion aca.
        notes, marks = _decompose_aux(snapshot_aux_json)
        row = StoryRevision(
            story_document_id=story_document_id,
            revision=0,
            parent_revision_id=None,
            author_kind="system",
            snapshot_plain=snapshot_plain,
            snapshot_editor_json=snapshot_editor_json,
            snapshot_notes=notes,
            snapshot_marks_json=marks,
            snapshot_title=snapshot_title,
        )
        db.add(row)
        db.flush()
        return row

    def get_latest_revision(self, db: Session, *, story_document_id: uuid.UUID) -> StoryRevision | None:
        stmt = (
            select(StoryRevision)
            .where(StoryRevision.story_document_id == story_document_id)
            .order_by(StoryRevision.revision.desc())
            .limit(1)
        )
        return db.scalars(stmt).first()

    def list_revisions_for_document(
        self, db: Session, *, story_document_id: uuid.UUID
    ) -> list[tuple[StoryRevision, LlmTextSuggestion | None]]:
        """Lista todas las revisiones de un documento ordenadas asc por
        número, con join opcional contra la sugerencia LLM cuyo
        `resolved_revision_id` apunta a esta revisión (cuando aplica)."""
        stmt = (
            select(StoryRevision, LlmTextSuggestion)
            .outerjoin(
                LlmTextSuggestion,
                LlmTextSuggestion.resolved_revision_id == StoryRevision.id,
            )
            .where(StoryRevision.story_document_id == story_document_id)
            .order_by(StoryRevision.revision.asc())
        )
        return [(row[0], row[1]) for row in db.execute(stmt).all()]

    def get_revision_with_neighbor(
        self,
        db: Session,
        *,
        story_document_id: uuid.UUID,
        revision_id: uuid.UUID,
    ) -> tuple[StoryRevision, StoryRevision | None] | None:
        """Devuelve la revisión solicitada + la inmediatamente anterior
        del mismo documento (o None si es la primera). Sirve para que el
        cliente arme un diff con una sola request."""
        current = db.scalar(
            select(StoryRevision).where(
                and_(
                    StoryRevision.id == revision_id,
                    StoryRevision.story_document_id == story_document_id,
                )
            )
        )
        if current is None:
            return None
        previous: StoryRevision | None = None
        if current.revision > 0:
            previous = db.scalar(
                select(StoryRevision)
                .where(
                    and_(
                        StoryRevision.story_document_id == story_document_id,
                        StoryRevision.revision < current.revision,
                    )
                )
                .order_by(StoryRevision.revision.desc())
                .limit(1)
            )
        return (current, previous)

    def append_save_revision(
        self,
        db: Session,
        *,
        document_id: uuid.UUID,
        user_id: uuid.UUID,
        change_summary_json: dict[str, Any] | None = None,
    ) -> StoryRevision | None:
        """Tras mutar story_documents, registra un snapshot completo como la revisión siguiente."""
        doc = self.get_document_for_user(db, user_id, document_id)
        if doc is None:
            return None
        latest = self.get_latest_revision(db, story_document_id=doc.id)
        if latest is None:
            next_rev = 0
            parent_id: uuid.UUID | None = None
        else:
            next_rev = latest.revision + 1
            parent_id = latest.id
        # PR-NORM2: el snapshot copia el aux del documento (ya split en cols
        # escalares); change_summary_json legacy `{updated_fields: [...]}`
        # se aplana a la columna TEXT[] `updated_fields` (0037).
        updated_fields = _extract_updated_fields(change_summary_json)
        row = StoryRevision(
            story_document_id=doc.id,
            revision=next_rev,
            parent_revision_id=parent_id,
            author_kind="user",
            snapshot_plain=doc.body_plain,
            snapshot_editor_json=doc.body_editor_json if doc.body_editor_json is not None else {},
            snapshot_notes=doc.body_notes,
            snapshot_marks_json=doc.body_marks_json,
            snapshot_title=doc.title,
            updated_fields=updated_fields,
        )
        db.add(row)
        db.flush()
        return row

    def get_document_by_run_id_for_user(self, db: Session, user_id: uuid.UUID, run_id: str) -> StoryDocument | None:
        return db.scalar(
            select(StoryDocument).where(
                StoryDocument.user_id == user_id,
                StoryDocument.run_id == run_id,
                StoryDocument.deleted_at.is_(None),
            )
        )

    def create_llm_text_suggestion(
        self,
        db: Session,
        *,
        story_document_id: uuid.UUID,
        target_anchor_json: dict[str, Any],
        original_text: str,
        proposed_text: str,
        model: str,
        rationale: str,
        request_json: dict[str, Any],
        response_json: dict[str, Any],
    ) -> LlmTextSuggestion:
        # PR-NORM2 (migration 0032): target_anchor_json {start,end} -> 2 cols
        # INT. Signature legacy preservada; descomposicion aca.
        row = LlmTextSuggestion(
            story_document_id=story_document_id,
            anchor_start=int(target_anchor_json.get("start", 0)),
            anchor_end=int(target_anchor_json.get("end", 0)),
            original_text=original_text,
            proposed_text=proposed_text,
            rationale=rationale,
            model=model,
            request_json=request_json,
            response_json=response_json,
            status="pending",
        )
        db.add(row)
        db.flush()
        return row

    def get_llm_suggestion_for_user(
        self, db: Session, user_id: uuid.UUID, suggestion_id: uuid.UUID
    ) -> LlmTextSuggestion | None:
        stmt = (
            select(LlmTextSuggestion)
            .join(StoryDocument, StoryDocument.id == LlmTextSuggestion.story_document_id)
            .where(
                LlmTextSuggestion.id == suggestion_id,
                StoryDocument.user_id == user_id,
            )
        )
        return db.scalars(stmt).first()

    def resolve_llm_text_suggestion(
        self,
        db: Session,
        *,
        suggestion_id: uuid.UUID,
        user_id: uuid.UUID,
        status: str,
        resolved_revision_id: uuid.UUID | None = None,
    ) -> LlmTextSuggestion | None:
        row = self.get_llm_suggestion_for_user(db, user_id, suggestion_id)
        if row is None:
            return None
        now = datetime.now(UTC)
        if row.status == "pending":
            row.status = status
            row.resolved_at = now
            if resolved_revision_id is not None:
                row.resolved_revision_id = resolved_revision_id
            db.flush()
            return row
        if (
            row.status == "accepted"
            and status == "accepted"
            and resolved_revision_id is not None
            and row.resolved_revision_id is None
        ):
            row.resolved_revision_id = resolved_revision_id
            db.flush()
            return row
        return row

    def list_generations_for_user(self, db: Session, user_id: uuid.UUID, limit: int = 50) -> list[StoryGeneration]:
        stmt = (
            select(StoryGeneration)
            .where(
                StoryGeneration.user_id == user_id,
                StoryGeneration.deleted_at.is_(None),
            )
            .order_by(StoryGeneration.created_at.desc())
            .limit(limit)
        )
        return list(db.scalars(stmt).all())

    def _apply_generation_filters(
        self,
        stmt: Any,
        user_id: uuid.UUID,
        q: str | None,
        mode_id: str | None,
        created_after: datetime | None,
        favorites_only: bool = False,
    ) -> Any:
        """Aplica filtros comunes (ownership + búsqueda + modo + fecha + soft-delete + favoritos)."""
        stmt = stmt.where(
            StoryGeneration.user_id == user_id,
            StoryGeneration.deleted_at.is_(None),
        )
        if q:
            pattern = f"%{q.lower()}%"
            stmt = stmt.where(
                or_(
                    func.lower(StoryGeneration.story_text).like(pattern),
                    func.lower(StoryDocument.body_plain).like(pattern),
                )
            )
        if mode_id:
            stmt = stmt.where(StoryGeneration.mode_id == mode_id)
        if created_after is not None:
            stmt = stmt.where(StoryGeneration.created_at >= created_after)
        if favorites_only:
            stmt = stmt.where(StoryGeneration.is_favorite.is_(True))
        return stmt

    def set_generation_favorite(
        self,
        db: Session,
        generation_id: uuid.UUID,
        user_id: uuid.UUID,
        is_favorite: bool,
    ) -> StoryGeneration | None:
        """Marca/desmarca un cuento como favorito. Devuelve la fila actualizada
        o None si no existe / no pertenece al usuario / esta soft-deleted."""
        row = db.scalar(
            select(StoryGeneration).where(
                StoryGeneration.id == generation_id,
                StoryGeneration.user_id == user_id,
                StoryGeneration.deleted_at.is_(None),
            )
        )
        if row is None:
            return None
        row.is_favorite = bool(is_favorite)
        db.flush()
        return row

    def list_generations_for_user_with_document_plain(
        self,
        db: Session,
        user_id: uuid.UUID,
        limit: int = 50,
        offset: int = 0,
        q: str | None = None,
        mode_id: str | None = None,
        created_after: datetime | None = None,
        order: str = "desc",
        favorites_only: bool = False,
    ) -> list[tuple[StoryGeneration, str | None]]:
        """Generaciones con body_plain del documento asociado (si existe), para preview del listado."""
        stmt = select(StoryGeneration, StoryDocument.body_plain).outerjoin(
            StoryDocument,
            and_(
                StoryDocument.source_generation_id == StoryGeneration.id,
                StoryDocument.user_id == user_id,
            ),
        )
        stmt = self._apply_generation_filters(stmt, user_id, q, mode_id, created_after, favorites_only=favorites_only)
        order_col = StoryGeneration.created_at.asc() if order == "asc" else StoryGeneration.created_at.desc()
        stmt = stmt.order_by(order_col).limit(limit).offset(offset)
        return [(row[0], row[1]) for row in db.execute(stmt).all()]

    def count_generations_for_user(
        self,
        db: Session,
        user_id: uuid.UUID,
        q: str | None = None,
        mode_id: str | None = None,
        created_after: datetime | None = None,
        favorites_only: bool = False,
    ) -> int:
        """Total de generaciones filtrado para paginar."""
        stmt = (
            select(func.count())
            .select_from(StoryGeneration)
            .outerjoin(
                StoryDocument,
                and_(
                    StoryDocument.source_generation_id == StoryGeneration.id,
                    StoryDocument.user_id == user_id,
                ),
            )
        )
        stmt = self._apply_generation_filters(stmt, user_id, q, mode_id, created_after, favorites_only=favorites_only)
        return int(db.scalar(stmt) or 0)

    def list_evaluated_generations_for_user(
        self,
        db: Session,
        user_id: uuid.UUID,
        limit: int = 100,
        offset: int = 0,
    ) -> list[tuple[StoryGeneration, str | None, dict[str, Any] | None, dict[str, Any], datetime]]:
        """Generaciones del usuario que tienen al menos una evaluación
        humana guardada, enriquecidas con la última eval por run_id.

        Vuelve tuplas ``(gen, body_plain, body_aux, payload_json, evaluated_at)``
        ordenadas por fecha de evaluación descendente. Uso típico: grilla
        de portadas evaluadas en `/evaluacion` (el aux tiene marks+notes).
        """
        # Subquery: última eval por run_id (DISTINCT ON de Postgres).
        latest_eval = (
            select(
                HumanEvaluationRecord.run_id.label("run_id"),
                HumanEvaluationRecord.payload_json.label("payload_json"),
                HumanEvaluationRecord.created_at.label("evaluated_at"),
            )
            .where(
                HumanEvaluationRecord.user_id == user_id,
                HumanEvaluationRecord.deleted_at.is_(None),
                HumanEvaluationRecord.run_id.is_not(None),
            )
            .distinct(HumanEvaluationRecord.run_id)
            .order_by(
                HumanEvaluationRecord.run_id,
                HumanEvaluationRecord.created_at.desc(),
            )
            .subquery()
        )

        stmt = (
            select(
                StoryGeneration,
                StoryDocument.body_plain,
                StoryDocument.body_notes,
                StoryDocument.body_marks_json,
                latest_eval.c.payload_json,
                latest_eval.c.evaluated_at,
            )
            .join(latest_eval, latest_eval.c.run_id == StoryGeneration.run_id)
            .outerjoin(
                StoryDocument,
                and_(
                    StoryDocument.source_generation_id == StoryGeneration.id,
                    StoryDocument.user_id == user_id,
                ),
            )
            .where(
                StoryGeneration.user_id == user_id,
                StoryGeneration.deleted_at.is_(None),
            )
            .order_by(latest_eval.c.evaluated_at.desc())
            .limit(max(1, min(limit, 200)))
            .offset(max(0, offset))
        )
        # Reconstruccion del shape legacy `body_aux_json = {marks, notes}`
        # para preservar el contrato del caller (router my_evaluations).
        out: list[tuple[StoryGeneration, str | None, dict[str, Any] | None, dict[str, Any], datetime]] = []
        for gen, body_plain, notes, marks, payload_json, evaluated_at in db.execute(stmt).all():
            aux: dict[str, Any] | None = (
                None if notes is None and marks is None else {"marks": marks or [], "notes": notes or ""}
            )
            out.append((gen, body_plain, aux, payload_json, evaluated_at))
        return out

    def count_evaluated_generations_for_user(self, db: Session, user_id: uuid.UUID) -> int:
        # Distinct run_ids con eval activa para este user, que además
        # correspondan a una generación no borrada del usuario.
        stmt = (
            select(func.count(func.distinct(HumanEvaluationRecord.run_id)))
            .select_from(HumanEvaluationRecord)
            .join(
                StoryGeneration,
                and_(
                    StoryGeneration.run_id == HumanEvaluationRecord.run_id,
                    StoryGeneration.user_id == HumanEvaluationRecord.user_id,
                    StoryGeneration.deleted_at.is_(None),
                ),
            )
            .where(
                HumanEvaluationRecord.user_id == user_id,
                HumanEvaluationRecord.deleted_at.is_(None),
                HumanEvaluationRecord.run_id.is_not(None),
            )
        )
        return int(db.scalar(stmt) or 0)

    def list_distinct_modes_for_user(self, db: Session, user_id: uuid.UUID) -> list[str]:
        """Modos distintos que el usuario ha usado — para poblar el filtro del listado."""
        stmt = (
            select(StoryGeneration.mode_id)
            .where(
                StoryGeneration.user_id == user_id,
                StoryGeneration.mode_id.is_not(None),
                StoryGeneration.deleted_at.is_(None),
            )
            .distinct()
            .order_by(StoryGeneration.mode_id.asc())
        )
        return [row for row in db.scalars(stmt).all() if row]

    def get_generation_for_user(
        self, db: Session, user_id: uuid.UUID, generation_id: uuid.UUID
    ) -> StoryGeneration | None:
        return db.scalar(
            select(StoryGeneration).where(
                StoryGeneration.id == generation_id,
                StoryGeneration.user_id == user_id,
                StoryGeneration.deleted_at.is_(None),
            )
        )

    def get_document_by_source_generation(
        self, db: Session, user_id: uuid.UUID, source_generation_id: uuid.UUID
    ) -> StoryDocument | None:
        return db.scalar(
            select(StoryDocument).where(
                StoryDocument.source_generation_id == source_generation_id,
                StoryDocument.user_id == user_id,
                StoryDocument.deleted_at.is_(None),
            )
        )

    def get_document_for_user(self, db: Session, user_id: uuid.UUID, document_id: uuid.UUID) -> StoryDocument | None:
        return db.scalar(
            select(StoryDocument).where(
                StoryDocument.id == document_id,
                StoryDocument.user_id == user_id,
                StoryDocument.deleted_at.is_(None),
            )
        )

    def update_story_document(
        self,
        db: Session,
        *,
        document_id: uuid.UUID,
        user_id: uuid.UUID,
        body_plain: str | None = None,
        body_editor_json: dict[str, Any] | None = None,
        body_aux_json: dict[str, Any] | None = None,
        title: str | None = None,
    ) -> StoryDocument | None:
        doc = self.get_document_for_user(db, user_id, document_id)
        if doc is None:
            return None
        if body_plain is not None:
            doc.body_plain = body_plain
        if body_editor_json is not None:
            doc.body_editor_json = body_editor_json
        if body_aux_json is not None:
            # PR-NORM2 (migration 0034): aplanar `{marks, notes}` legacy a las
            # cols escalares body_notes + body_marks_json.
            notes, marks = _decompose_aux(body_aux_json)
            doc.body_notes = notes
            doc.body_marks_json = marks
        if title is not None:
            stripped = title.strip()
            doc.title = stripped if stripped else None
        doc.updated_at = datetime.now(UTC)
        db.flush()
        return doc

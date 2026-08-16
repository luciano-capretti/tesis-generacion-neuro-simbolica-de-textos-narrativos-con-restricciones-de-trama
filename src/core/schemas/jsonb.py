"""Validación de payloads JSONB antes de persistir.

Matchea exactamente el shape que producen los generadores hoy (ver
`src.story_engine.analysis.feature_extraction.extract_features_for_story` y
`story_generation_service`). Mantienen `extra="allow"` para no explotar si el
productor agrega campos nuevos; sí tipan los que son estables.

Los repositorios llaman a `.model_validate()` antes de hacer INSERT/UPDATE.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict

# ──────────────────────────────────────────────────────────────────────────────
# SCHEMAS JSONB · validación pre-persistencia
# ──────────────────────────────────────────────────────────────────────────────


class _Base(BaseModel):
    model_config = ConfigDict(extra="allow")


class FeaturesPayload(_Base):
    """Shape común de `data/features/{app/{run_id}|{story_id}}.json`."""

    story_id: str
    title: str | None = None
    author: str | None = None
    genre: str | None = None
    tone: str | None = None
    narrative_style: str | None = None
    setting: str | None = None
    plot_summary: str | None = None
    characters: list[Any] | None = None
    themes: list[Any] | None = None
    aoi_names: list[str] | None = None


class JudgeEvaluationPayload(_Base):
    """Shape de `data/evaluations/app/{run_id}.json`.

    Hay dos variantes:
      * single-candidate: incluye clave `evaluation: {scores, justifications, ...}`.
      * multi-candidate: incluye `evaluation_type="multi_candidate"` + rankings/
        winner_* (no hay `evaluation`).

    Ambos casos caen acá porque tenemos `extra="allow"`.
    """

    run_id: str
    # Acepta str para retro-compat con payloads legacy ("app"). El repositorio
    # mapea al StorySource concreto antes de escribir a DB.
    source: str | None = "requerimiento"
    mode: str | None = None
    generation_model: str | None = None
    judge_model: str | None = None
    # Single-candidate:
    evaluation: dict[str, Any] | None = None
    # Multi-candidate:
    evaluation_type: str | None = None
    primary_policy: str | None = None
    winner_evaluation: dict[str, Any] | None = None
    rankings: Any | None = None
    winner_metadata_by_policy: dict[str, Any] | None = None


class DocumentSnapshot(_Base):
    """Snapshot del editor al momento de guardar una evaluación humana."""

    document_id: str | None = None
    run_id: str | None = None
    title: str | None = None
    body_plain: str | None = None
    body_editor_json: dict[str, Any] | None = None
    body_aux_json: dict[str, Any] | None = None
    editor_schema_version: int | None = None
    document_updated_at: str | None = None
    latest_revision: int | None = None
    latest_revision_id: str | None = None
    latest_revision_created_at: str | None = None

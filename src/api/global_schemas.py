from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from src.domains.evaluation.judge_dimensions import SCORE_MAX, SCORE_MIN

# Los schemas de personajes (CharacterXxxSchema) viven en
# `src.story_engine.aois/schemas.py` (capa de dominio sin dependencias HTTP).
# Acá se re-exportan para preservar el path histórico
# `from src.api.global_schemas import CharacterXxxSchema`.
# R3.4: cortamos el acoplamiento inverso src.story_engine.aois -> infrastructure.
from src.story_engine.aois.schemas import (
    CharacterAttributesSchema,
    CharacterDescriptionSchema,
    CharacterWithAttributesSchema,
)
from src.story_engine.schemas import StoryRequest

__all__ = [
    "CharacterAttributesSchema",
    "CharacterDescriptionSchema",
    "CharacterWithAttributesSchema",
    "GenerationFavoriteBody",
    "HumanEvaluationSaveResponse",
    "HumanRubricEvaluationRequest",
    "LlmSuggestionResolveRequest",
    "OkResponse",
    "RUBRIC_CRITERIA_KEYS",
    "RefineSpanRequest",
    "StoryDocumentPatch",
    "StoryRequest",
    "UiConfigResponse",
]

# ──────────────────────────────────────────────────────────────────────────────
# SCHEMAS GLOBALES · cross-cutting (auth + evaluator + editor)
# ──────────────────────────────────────────────────────────────────────────────


class OkResponse(BaseModel):
    """Respuesta estándar de endpoints que solo confirman éxito (`{"ok": true}`).

    Cross-cutting: la usan auth (login/register/logout/change-password) y el
    flujo del evaluador público, por eso vive acá y no en un dominio."""

    ok: bool


class UiConfigResponse(BaseModel):
    """Flags de UI que el SPA consulta al arrancar (GET /api/config)."""

    dark_mode_enabled: bool


RUBRIC_CRITERIA_KEYS = frozenset(
    {
        "sensicality",
        "novelty",
        "pragmaticality",
        "desarrollo_personajes",
        "cierre_resolucion",
    }
)


class HumanRubricEvaluationRequest(BaseModel):
    """Rúbrica humana (5 criterios) guardada desde la pantalla /evaluacion."""

    run_id: str | None = Field(default=None, max_length=220)
    mode: str | None = None
    model: str | None = None
    evaluator_flow: bool = False
    story_source: str | None = Field(
        default=None,
        description="requerimiento | evaluadores",
    )
    scores: dict[str, int]

    @field_validator("scores", mode="before")
    @classmethod
    def scores_complete_and_range(cls, v: object) -> dict[str, int]:
        if not isinstance(v, dict):
            raise ValueError("scores debe ser un objeto")
        out: dict[str, int] = {}
        for key in RUBRIC_CRITERIA_KEYS:
            if key not in v:
                raise ValueError(f"Falta la puntuación para: {key}")
            try:
                iv = int(round(float(v[key])))  # type: ignore[arg-type] — v[key] es object; el except atrapa el no-numérico
            except (TypeError, ValueError) as e:
                raise ValueError(f"{key} debe ser un número") from e
            if not (SCORE_MIN <= iv <= SCORE_MAX):
                raise ValueError(f"{key} debe estar entre {SCORE_MIN} y {SCORE_MAX}")
            out[key] = iv
        return out

    @field_validator("story_source")
    @classmethod
    def story_source_ok(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return v
        if v not in ("requerimiento", "evaluadores"):
            raise ValueError("story_source debe ser requerimiento o evaluadores")
        return v

    @field_validator("run_id")
    @classmethod
    def run_id_safe(cls, v: str | None) -> str | None:
        if v is None:
            return v
        s = v.strip()
        if not s:
            return None
        if len(s) > 220 or any(c in s for c in ("/", "\\", "\0")) or ".." in s:
            raise ValueError("run_id inválido para usar como nombre de archivo")
        return s


class HumanEvaluationSaveResponse(BaseModel):
    """Respuesta de POST /api/human-evaluation."""

    saved: bool


class RefineSpanRequest(BaseModel):
    """Pedido de reescritura de un fragmento del cuento con contexto completo."""

    full_text: str = Field(..., min_length=1, max_length=500_000)
    start: int = Field(ge=0)
    end: int = Field(ge=0)
    instructions: str = Field(..., min_length=1, max_length=4000)


class StoryDocumentPatch(BaseModel):
    """Actualización parcial del documento editable ligado a una generación."""

    body_plain: str | None = None
    body_editor_json: dict[str, Any] | None = None
    body_aux_json: dict[str, Any] | None = None
    title: str | None = None

    @model_validator(mode="after")
    def at_least_one_field(self) -> "StoryDocumentPatch":
        if (
            self.body_plain is None
            and self.body_editor_json is None
            and self.body_aux_json is None
            and self.title is None
        ):
            raise ValueError("Enviá al menos un campo para actualizar")
        return self


class LlmSuggestionResolveRequest(BaseModel):
    """Resolución de una sugerencia de refinamiento (vista previa aplicada o descartada)."""

    status: Literal["accepted", "rejected"]
    resolved_revision_id: str | None = Field(
        default=None,
        description="UUID de story_revisions tras guardar el borrador, si status=accepted",
        max_length=64,
    )


class GenerationFavoriteBody(BaseModel):
    """Toggle de favorito para una generación del usuario."""

    is_favorite: bool

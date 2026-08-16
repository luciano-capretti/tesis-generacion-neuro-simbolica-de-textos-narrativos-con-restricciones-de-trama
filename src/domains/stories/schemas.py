"""Schemas del dominio stories.

- `StoryGenerationResponse` es el response de `POST /api/story` (y del `result`
  de un job). Se usa como `response_model` con `extra="allow"`: las keys
  condicionales del service (plot_schema, llm_completion, comparison_payload)
  se preservan (verificado en pydantic v2 + FastAPI); los campos modelados son
  los que el FE consume tipados.

- `StoryGenerationParams` es una representacion congelada del request
  post-validacion para usar en pruebas del service sin tener que armar
  un `StoryRequest` Pydantic completo. Es opcional: el service principal
  sigue aceptando `StoryRequest`.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from src.story_engine.aois.schemas import (
    CharacterDescriptionSchema,
    CharacterWithAttributesSchema,
)
from src.story_engine.schemas import (
    GenerationMethod,
    InterleavingStrategy,
    ModeId,
    SelectionPolicy,
    SourceFlow,
    StoryRequest,
)

# ──────────────────────────────────────────────────────────────────────────────
# SCHEMAS · stories
# ──────────────────────────────────────────────────────────────────────────────


class JudgeRationaleOut(BaseModel):
    explanation: str
    missing_for_excellence: str


class JudgeDimensionsOut(BaseModel):
    # Las 5 dimensiones de la rúbrica. Generaciones previas a 2026-05-15 sólo
    # traen las 3 primeras; por eso todas son opcionales.
    novelty: float | None = None
    sensicality: float | None = None
    pragmaticality: float | None = None
    desarrollo_personajes: float | None = None
    cierre_resolucion: float | None = None


class JudgeRationalesOut(BaseModel):
    novelty: JudgeRationaleOut | None = None
    sensicality: JudgeRationaleOut | None = None
    pragmaticality: JudgeRationaleOut | None = None
    desarrollo_personajes: JudgeRationaleOut | None = None
    cierre_resolucion: JudgeRationaleOut | None = None


class JudgeEvaluationOut(BaseModel):
    dimensions: JudgeDimensionsOut | None = None
    rationales: JudgeRationalesOut | None = None
    average_score: float | None = None
    justification: str | None = None


class StoryCandidateSummary(BaseModel):
    model_config = ConfigDict(extra="allow")

    # El service emite el índice (int) en el flujo multi-candidate; algunos
    # caminos podrían mandar un str, así que se aceptan ambos.
    candidate_id: int | str
    story: str
    plot_schema: Any | None = None
    dimensions: Any | None = None
    average_score: float | None = None
    justification: str | None = None


class StoryGenerationResponse(BaseModel):
    """Response de `POST /api/story` y del `result` de un job completado.

    `extra="allow"` se mantiene a propósito: el service agrega keys condicionales
    por mode/num_candidates (plot_schema, llm_completion, comparison_payload…).
    Verificado que FastAPI con response_model + extra="allow" (pydantic v2)
    **preserva** esas keys, así que se usa como response_model sin perder data;
    los campos modelados acá son los que el FE consume tipados.

    `story` es el único campo obligatorio: run_id/mode/model y el resto son
    opcionales para matchear el wire real (no siempre presentes en data vieja)
    y evitar 500s del response_model al serializar generaciones persistidas.
    """

    model_config = ConfigDict(extra="allow")

    story: str = Field(..., description="Texto del cuento generado (ganador si multi-candidate)")
    run_id: str | None = Field(default=None, description="Identificador único de la corrida")
    mode: str | None = Field(default=None, description="Mode usado (0..4)")
    model: str | None = Field(default=None, description="Modelo LLM usado para generar")
    judge_model: str | None = Field(default=None, description="Modelo del juez LaaJ")
    num_candidates: int | None = Field(default=None, ge=1)
    plot_schema: Any | None = None
    selection_policies: list[str] | None = None
    candidates: list[StoryCandidateSummary] | None = None
    rankings: Any | None = None
    selected_stories_by_policy: dict[str, str] | None = None
    winner_metadata_by_policy: Any | None = None
    judge_evaluation: JudgeEvaluationOut | None = None


class StoryJobCreated(BaseModel):
    job_id: str
    status: str


class StoryJobStatus(BaseModel):
    job_id: str
    status: Literal["queued", "running", "completed", "failed"]
    created_at: str | None = None
    started_at: str | None = None
    completed_at: str | None = None
    result: StoryGenerationResponse | None = None
    generation_id: str | None = None
    error_status: int | None = None
    error_message: str | None = None


@dataclass(frozen=True)
class StoryGenerationParams:
    """Snapshot inmutable del request post-validacion.

    Opcional: el service principal sigue aceptando `StoryRequest`. Esta
    clase es util en:
    - Tests del service que no quieren armar un Pydantic completo.
    - Logica interna que necesita pasar un subset garantizado sin Optional.
    """

    plot: str
    mode: ModeId
    model: str
    judge_model: str
    characters: list[str]
    num_candidates: int
    source: SourceFlow | None = None
    # Modes 1/2
    plot_schema_aois: list[str] | None = None
    plot_schema_strategy: InterleavingStrategy | None = None
    generation_method: GenerationMethod | None = None
    # Modes 3/4
    interleaving_aois: list[str] | None = None
    interleaving_strategy: InterleavingStrategy | None = None
    character_descriptions: list[CharacterDescriptionSchema] | None = None
    character_attributes: list[CharacterWithAttributesSchema] | None = None
    # Comunes opcionales
    story_title: str | None = None
    genre: str | None = None
    arc: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None
    experiment_id: str | None = None
    selection_policies: list[SelectionPolicy] | None = None
    weighted_policy_weights: dict[str, float] | None = None

    @classmethod
    def from_request(
        cls,
        request: StoryRequest,
        *,
        resolved_mode: ModeId,
        resolved_model: str,
        resolved_judge_model: str,
    ) -> StoryGenerationParams:
        """Construye un Params a partir de un StoryRequest + valores resueltos.

        `resolved_*` se inyectan porque dependen de la registry de modos y
        del catalogo de modelos, no del request crudo. `resolved_mode` es
        `ModeId` (Literal '0'..'4') ya validado por el caller.
        """
        return cls(
            plot=request.plot,
            mode=resolved_mode,
            model=resolved_model,
            judge_model=resolved_judge_model,
            characters=list(request.characters),
            num_candidates=request.num_candidates,
            source=request.source,
            plot_schema_aois=list(request.plot_schema_aois) if request.plot_schema_aois is not None else None,
            plot_schema_strategy=request.plot_schema_strategy,
            generation_method=request.generation_method,
            interleaving_aois=list(request.interleaving_aois) if request.interleaving_aois is not None else None,
            interleaving_strategy=request.interleaving_strategy,
            character_descriptions=list(request.character_descriptions)
            if request.character_descriptions is not None
            else None,
            character_attributes=list(request.character_attributes)
            if request.character_attributes is not None
            else None,
            story_title=request.story_title,
            genre=request.genre,
            arc=request.arc,
            temperature=request.temperature,
            max_tokens=request.max_tokens,
            experiment_id=request.experiment_id,
            selection_policies=list(request.selection_policies) if request.selection_policies is not None else None,
            weighted_policy_weights=dict(request.weighted_policy_weights)
            if request.weighted_policy_weights is not None
            else None,
        )

    def to_request_dict(self) -> dict[str, Any]:
        """Vuelve a un dict compatible con StoryRequest (para round-trip tests)."""
        from dataclasses import asdict

        return {k: v for k, v in asdict(self).items() if v is not None}


# ── Config / opciones públicas (GET /api/options, /api/aois, /api/experiments) ───


class LabeledOption(BaseModel):
    """Item `{id, name, description}` de modes / strategies / generationMethods."""

    id: str
    name: str
    description: str | None = None


class AoiInfo(BaseModel):
    id: str
    name: str
    description: str | None = None
    roles: list[str]


class OptionsResponse(BaseModel):
    models: list[str]
    default_model: str
    default_judge_model: str
    default_mode: str
    modes: list[LabeledOption]
    aoi_names: list[str]
    strategies: list[LabeledOption]
    generation_methods: list[LabeledOption]


class AoisResponse(BaseModel):
    aois: list[AoiInfo]
    strategies: list[LabeledOption]


class ExperimentItem(BaseModel):
    id: str
    title: str | None = None
    plot: str
    genre: str | None = None
    arc: str | None = None
    characters: list[str] | None = None
    plot_schema_aois: list[str] | None = None
    plot_schema_strategy: str | None = None
    generation_method: str | None = None


class ExperimentsResponse(BaseModel):
    experiments: list[ExperimentItem]


# ── Evaluator presets (GET /api/evaluator-presets) ────────────────────────────
# Seed del form de /requerimiento y /evaluadores (3 plots del JSON de
# interleaving). Detrás de auth: expone los `interleaving_aois` del setup.


class EvaluatorPresetCharAttrs(BaseModel):
    valentia: int
    bondad: int
    astucia: int
    maldad: int
    carisma: int


class EvaluatorPresetCharacter(BaseModel):
    name: str
    description: str | None = None
    attrs: EvaluatorPresetCharAttrs


class EvaluatorPreset(BaseModel):
    id: str
    label: str
    plot: str
    genre: str | None = None
    arc: str | None = None
    interleaving_aois: list[str]
    characters: list[EvaluatorPresetCharacter]


class EvaluatorPresetsResponse(BaseModel):
    presets: list[EvaluatorPreset]


# ── Mis generaciones (GET /api/my/stats, /api/my/counters, .../modes) ─────────


class CountsBySource(BaseModel):
    requerimiento: int
    evaluadores: int


class MyCountersResponse(BaseModel):
    user: CountsBySource
    total: CountsBySource


class StatsTotals(BaseModel):
    generations: int
    words: int


class StatsSparkPoint(BaseModel):
    """Un día de la serie del sparkline de la bitácora del Home."""

    day: date
    count: int


class StatsModeCount(BaseModel):
    """Generaciones por modo (para las mini-barras de la bitácora)."""

    mode_id: str
    count: int


class MyStatsResponse(BaseModel):
    # top_mode / human_eval_avg son nullable pero SIEMPRE presentes en el
    # response (null o valor), por eso sin default → required en OpenAPI.
    totals: StatsTotals
    top_mode: str | None
    top_mode_count: int
    mode_breakdown: list[StatsModeCount]
    current_streak: int
    weekly_count: int
    # Serie densa de los últimos N días (rellena ceros) para el sparkline;
    # el cliente decide si dibuja el trazo cuando toda la señal es 0.
    sparkline: list[StatsSparkPoint]
    human_eval_avg: float | None
    human_eval_count: int


class MyGenerationsModesResponse(BaseModel):
    items: list[str]


# ── Listado / detalle de generaciones (GET /api/my/generations[/{id}]) ────────
# Los campos nullable van SIN default → required + nullable en OpenAPI
# (`T | null`, no `T | null | undefined`), que es como el FE los consume.


class MyGenerationItem(BaseModel):
    id: str
    run_id: str
    created_at: str | None
    mode_id: str | None
    model: str | None
    preview: str
    is_favorite: bool


class MyGenerationsPage(BaseModel):
    items: list[MyGenerationItem]
    total: int
    limit: int
    offset: int


class GenerationFavoriteResponse(BaseModel):
    ok: bool
    is_favorite: bool


class LastHumanEvaluation(BaseModel):
    scores: dict[str, int]
    saved_at: str | None


class MyGenerationDetail(BaseModel):
    id: str
    run_id: str
    created_at: str | None
    mode_id: str | None
    model: str | None
    story_text: str
    # JSON crudos persistidos: se exponen sin modelar (el FE narrowea lo que
    # consume). `body_aux_json` lleva el modelo de marcas del editor, que vive
    # como tipo de dominio del FE (no se modela acá para no romper en data vieja).
    plot_schema: Any | None
    request_json: dict[str, Any] | None
    # Blob crudo persistido del LLM: no se garantiza que valide como
    # StoryGenerationResponse (data vieja / parcial), así que va como dict.
    response_json: dict[str, Any] | None
    document_id: str | None
    document_title: str | None
    body_plain: str | None
    body_editor_json: Any | None
    body_aux_json: dict[str, Any] | None
    last_human_evaluation: LastHumanEvaluation | None
    is_favorite: bool


# ── Cuentos evaluados (GET /api/my/evaluations) ───────────────────────────────


class MyEvaluationItem(BaseModel):
    id: str
    run_id: str
    created_at: str | None
    mode_id: str | None
    model: str | None
    preview: str
    scores: dict[str, int]
    avg: float | None
    max: int
    evaluated_at: str | None
    notes: str
    mark_notes: list[str]


class MyEvaluationsPage(BaseModel):
    items: list[MyEvaluationItem]
    total: int
    limit: int
    offset: int


# ── Documentos: edición, revisiones y refinamiento LLM ────────────────────────
# (PATCH /api/my/documents/{id}, .../revisions[/{rev}], refine, suggestions)


class DocumentPatchResponse(BaseModel):
    ok: bool
    revision: int | None
    revision_id: str | None


class SuggestionAnchor(BaseModel):
    start: int | None
    end: int | None


class RevisionLinkedSuggestion(BaseModel):
    id: str
    original_text: str | None
    proposed_text: str | None
    rationale: str | None
    model: str | None
    status: Literal["pending", "accepted", "rejected", "superseded"]
    anchor: SuggestionAnchor


class ChangeSummary(BaseModel):
    # extra="allow": el JSON persistido podría tener otras keys; preservarlas.
    model_config = ConfigDict(extra="allow")

    updated_fields: list[str] | None = None


class DocumentRevisionItem(BaseModel):
    id: str
    revision: int
    author_kind: Literal["user", "llm", "system"]
    title: str | None
    created_at: str | None
    change_summary: ChangeSummary | None
    linked_suggestion: RevisionLinkedSuggestion | None
    words_added: int
    words_removed: int


class DocumentRevisionsResponse(BaseModel):
    items: list[DocumentRevisionItem]


class DocumentRevisionDetail(BaseModel):
    id: str
    revision: int
    author_kind: Literal["user", "llm", "system"]
    title: str | None
    body_plain: str
    # snapshot crudo de las marcas del editor; el FE lo narrowea.
    aux_json: dict[str, Any] | None
    change_summary: ChangeSummary | None
    created_at: str | None


class DocumentRevisionPair(BaseModel):
    current: DocumentRevisionDetail
    previous: DocumentRevisionDetail | None


class RefineSpanResponse(BaseModel):
    replacement: str
    suggestion_id: str


class SuggestionResolveResponse(BaseModel):
    ok: bool
    status: str


__all__ = [
    "AoiInfo",
    "AoisResponse",
    "ChangeSummary",
    "CountsBySource",
    "DocumentPatchResponse",
    "DocumentRevisionDetail",
    "DocumentRevisionItem",
    "DocumentRevisionPair",
    "DocumentRevisionsResponse",
    "EvaluatorPreset",
    "EvaluatorPresetsResponse",
    "ExperimentItem",
    "ExperimentsResponse",
    "GenerationFavoriteResponse",
    "JudgeEvaluationOut",
    "LabeledOption",
    "LastHumanEvaluation",
    "MyCountersResponse",
    "MyEvaluationItem",
    "MyEvaluationsPage",
    "MyGenerationDetail",
    "MyGenerationItem",
    "MyGenerationsModesResponse",
    "MyGenerationsPage",
    "MyStatsResponse",
    "RefineSpanResponse",
    "RevisionLinkedSuggestion",
    "SuggestionAnchor",
    "SuggestionResolveResponse",
    "OptionsResponse",
    "StatsTotals",
    "StoryCandidateSummary",
    "StoryGenerationParams",
    "StoryGenerationResponse",
    "StoryJobCreated",
    "StoryJobStatus",
]

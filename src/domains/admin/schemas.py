"""Schemas de respuesta del panel admin (`/api/admin/*`).

Modelan en snake_case el shape que arman los repos de `src.domains.admin`
(metrics/users/audit/experiment/collection/system/balance). Se usan como
`response_model` (via anotación de retorno) en `src/api/routers/admin.py` para
que el contrato HTTP quede tipado y el FE consuma tipos generados.

Convención (idéntica a `stories/schemas.py`): los campos nullable van SIN
default → required + nullable en OpenAPI (`T | null`, no `T | null | undefined`).
Los JSON crudos persistidos (`request_json`, `response_json`,
`comparison_payload`, `payload`, `payload_overrides`) van como `dict[str, Any]`:
data vieja/parcial no garantiza validar contra un schema estricto.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel

# ──────────────────────────────────────────────────────────────────────────────
# SCHEMAS · admin (respuestas del panel)
# ──────────────────────────────────────────────────────────────────────────────

# ── overview ──────────────────────────────────────────────────────────────────


class OverviewUsers(BaseModel):
    total: int
    new_7d: int
    active_30d: int


class OverviewGenerations(BaseModel):
    total: int
    last_30d: int
    last_7d: int


class OverviewJobs(BaseModel):
    queued: int
    running: int
    completed_24h: int
    failed_24h: int


class OverviewEvaluations(BaseModel):
    human_total: int
    human_7d: int
    judge_total: int
    judge_7d: int


class AdminOverview(BaseModel):
    users: OverviewUsers
    generations: OverviewGenerations
    jobs: OverviewJobs
    evaluations: OverviewEvaluations


# ── timeseries ────────────────────────────────────────────────────────────────


class TimeseriesPoint(BaseModel):
    date: str
    count: int


class AdminTimeseries(BaseModel):
    generations: list[TimeseriesPoint]
    human_evaluations: list[TimeseriesPoint]
    judge_evaluations: list[TimeseriesPoint]
    new_users: list[TimeseriesPoint]


# ── breakdown ─────────────────────────────────────────────────────────────────


class BreakdownBySource(BaseModel):
    source: str
    count: int


class BreakdownByModel(BaseModel):
    model: str
    count: int


class BreakdownByMode(BaseModel):
    mode_id: str
    count: int


class BreakdownJobStatus(BaseModel):
    status: str
    count: int


class AdminBreakdown(BaseModel):
    by_source: list[BreakdownBySource]
    by_model: list[BreakdownByModel]
    by_mode: list[BreakdownByMode]
    job_status: list[BreakdownJobStatus]


# ── experiment ────────────────────────────────────────────────────────────────


class ExperimentWinRateRow(BaseModel):
    pair_type: str
    modes: list[str]
    wins: dict[str, int]
    ties: int
    total: int


class ExperimentWinRate(BaseModel):
    by_pair_type: list[ExperimentWinRateRow]
    win_margin: float


class DimensionAverageRow(BaseModel):
    key: str
    dimensions: dict[str, float | None]
    n: int


class ExperimentDimensions(BaseModel):
    by: str
    dimensions: list[str]
    rows: list[DimensionAverageRow]


# ── collection ────────────────────────────────────────────────────────────────


class FunnelByPairType(BaseModel):
    pair_type: str
    created: int
    evaluated: int


class CollectionFunnel(BaseModel):
    created: int
    evaluated: int
    pending: int
    conversion: float
    by_pair_type: list[FunnelByPairType]


class EvalsPerEvaluator(BaseModel):
    evaluations: int
    evaluators: int


class EvaluatorTiming(BaseModel):
    config_seconds: list[float]
    readeval_seconds: list[float]
    timed_evaluations: int
    suspicious_count: int
    threshold_seconds: int


class CollectionEvaluators(BaseModel):
    total_evaluations: int
    unique_evaluators: int
    repeat_evaluators: int
    anonymous_evaluations: int
    evals_per_evaluator: list[EvalsPerEvaluator]
    timing: EvaluatorTiming


class SurveyItem(BaseModel):
    pair_id: str
    pair_type: str
    liked: str | None
    disliked: str | None
    comments: str | None
    created_at: str | None
    submitted_at: str | None


class CollectionSurveys(BaseModel):
    items: list[SurveyItem]
    total: int
    limit: int
    offset: int


# ── system ────────────────────────────────────────────────────────────────────


class TokensDaily(BaseModel):
    date: str
    prompt: int
    completion: int
    total: int


class TokensByModel(BaseModel):
    model: str
    prompt: int
    completion: int
    total: int
    generations: int


class TokensTotals(BaseModel):
    prompt: int
    completion: int
    total: int


class SystemTokens(BaseModel):
    days: int
    daily: list[TokensDaily]
    by_model: list[TokensByModel]
    totals: TokensTotals


class SystemFailuresRow(BaseModel):
    model: str
    total: int
    stop: int
    failed: int
    unknown: int
    rate: float


class SystemFailures(BaseModel):
    total: int
    stop: int
    failed: int
    unknown: int
    rate: float
    by_model: list[SystemFailuresRow]


class SystemLatencyRow(BaseModel):
    model: str
    p50_ms: float | None
    p95_ms: float | None
    n: int


class SystemLatencyOverall(BaseModel):
    p50_ms: float | None
    p95_ms: float | None
    n: int


class SystemLatency(BaseModel):
    by_model: list[SystemLatencyRow]
    overall: SystemLatencyOverall | None


# ── recent-activity ───────────────────────────────────────────────────────────


class ActivityItem(BaseModel):
    id: str
    ts: str | None
    method: str
    path: str
    status: int
    duration_ms: int | None
    email: str


class AdminRecentActivity(BaseModel):
    items: list[ActivityItem]
    total: int


# ── users ─────────────────────────────────────────────────────────────────────


class AdminUserRow(BaseModel):
    id: str
    email: str
    display_name: str | None
    is_admin: bool
    joined_at: str | None
    gens: int
    evals: int


class AdminUsersPage(BaseModel):
    items: list[AdminUserRow]
    total: int


class UserSummaryUser(BaseModel):
    id: str
    email: str
    display_name: str | None
    is_admin: bool
    joined_at: str | None


class UserSummaryCounts(BaseModel):
    generations: int
    human_evaluations: int
    judge_evaluations: int


class UserSummaryGeneration(BaseModel):
    id: str
    run_id: str
    mode_id: str | None
    model: str | None
    source: str | None
    created_at: str | None


class UserSummaryEvaluation(BaseModel):
    id: str
    run_id: str | None
    created_at: str | None


class UserSummaryActivity(BaseModel):
    id: str
    ts: str | None
    method: str
    path: str
    status: int
    duration_ms: int | None


class ActivityHeatmapPoint(BaseModel):
    date: str
    count: int


class AdminUserSummary(BaseModel):
    user: UserSummaryUser
    counts: UserSummaryCounts
    generations: list[UserSummaryGeneration]
    evaluations: list[UserSummaryEvaluation]
    recent_activity: list[UserSummaryActivity]
    activity_heatmap: list[ActivityHeatmapPoint]


# ── generations (listado + detalle) ───────────────────────────────────────────


class GenerationJudgeMetrics(BaseModel):
    novelty: int | None
    sensicality: int | None
    pragmaticality: int | None
    desarrollo_personajes: int | None
    cierre_resolucion: int | None
    average: float | None


class GenerationHumanMetrics(BaseModel):
    scores: dict[str, int]
    average: float | None


class AdminGenerationItem(BaseModel):
    id: str
    run_id: str
    created_at: str | None
    mode_id: str | None
    generation_model: str | None
    judge_model: str | None
    judge: GenerationJudgeMetrics | None
    human: GenerationHumanMetrics | None
    human_evaluated_at: str | None
    human_eval_count: int
    user_email: str | None
    preview: str


class AdminGenerationsPage(BaseModel):
    items: list[AdminGenerationItem]
    total: int
    limit: int
    offset: int


class JudgeRationalePair(BaseModel):
    explanation: str | None
    missing_for_excellence: str | None


class AdminJudgeEvaluation(BaseModel):
    dimensions: dict[str, int]
    rationales: dict[str, JudgeRationalePair]
    average_score: float | None


class AdminGenerationJudge(BaseModel):
    judge_model: str | None
    evaluation: AdminJudgeEvaluation
    created_at: str | None


class AdminGenerationHumanEval(BaseModel):
    id: str
    # NOT nullable: las evals humanas salen de un inner join con `users` y
    # `human_evaluation_records.user_id` es NOT NULL (flujo autenticado). A
    # diferencia de las generaciones (que pueden ser públicas sin usuario), acá
    # el email siempre está. Espeja el criterio no-nullable de PR-3.
    user_email: str
    created_at: str | None
    # Blob crudo del registro de evaluación humana (snapshot del payload).
    payload: dict[str, Any] | None


# Definido acá (no junto a los schemas de pairs) porque lo referencian tanto
# AdminGenerationPairEval como AdminPairHumanEval, y pydantic necesita el
# nombre resuelto al construir las clases que siguen.
class AdminPairSurvey(BaseModel):
    liked: str | None
    disliked: str | None
    comments: str | None


class AdminGenerationPairEval(BaseModel):
    """Evaluación humana del evaluador público para este cuento (su lado del
    par) + encuesta post-evaluación. Distinta de `human_evaluations`, que es
    el flujo autenticado legacy keyed por run_id."""

    pair_id: str
    pair_type: str
    side: str
    submitted_at: str | None
    scores: dict[str, int]
    average: float | None
    survey: AdminPairSurvey | None


class AdminGenerationDetail(BaseModel):
    id: str
    run_id: str
    created_at: str | None
    mode_id: str | None
    generation_model: str | None
    user_email: str | None
    story_text: str
    # JSON crudos persistidos: se exponen sin modelar (data vieja/parcial).
    request_json: dict[str, Any] | None
    response_json: dict[str, Any] | None
    comparison_payload: dict[str, Any] | None
    judge: AdminGenerationJudge | None
    human_evaluations: list[AdminGenerationHumanEval]
    pair_evaluation: AdminGenerationPairEval | None


# ── top-endpoints ─────────────────────────────────────────────────────────────


class TopEndpoint(BaseModel):
    path: str
    count: int
    avg_duration_ms: float
    errors: int


class AdminTopEndpoints(BaseModel):
    items: list[TopEndpoint]


# ── pairs (listado + detalle) ─────────────────────────────────────────────────


class AdminPairItem(BaseModel):
    id: str
    pair_type: str
    preset_id: str
    a_mode: str
    b_mode: str
    avg_judge_a: float | None
    avg_judge_b: float | None
    avg_human_a: float | None
    avg_human_b: float | None
    # Dos señales DISTINTAS (hoy coinciden): `evaluated` = existe row de
    # `PairEvaluation` (derivado del outer join); `is_evaluated` = flag de
    # columna de `story_pairs`. Si divergen (flag desactualizado, eval borrada)
    # son contradictorias. Convergencia a una sola queda como trabajo pendiente.
    evaluated: bool
    is_evaluated: bool
    client_fingerprint: str | None
    created_at: str | None
    submitted_at: str | None


class AdminPairsPage(BaseModel):
    items: list[AdminPairItem]
    total: int


class AdminPairJudgeEval(BaseModel):
    judge_model: str | None
    dimensions: dict[str, int]
    rationales: dict[str, JudgeRationalePair]
    average_score: float | None


class AdminPairStory(BaseModel):
    id: str | None
    text: str | None
    mode_id: str | None
    generation_model: str | None
    # Temperatura efectiva pasada al LLM y estrategia de interleaving (esta
    # última vive en la satélite `story_generation_prompts`). Opcionales: pares
    # previos a estas columnas las dejan en NULL.
    temperature: float | None = None
    interleaving_strategy: str | None = None


class AdminPairHumanEval(BaseModel):
    scores_a: dict[str, int]
    scores_b: dict[str, int]
    submitted_at: str | None
    survey: AdminPairSurvey | None


class AdminPairCharacter(BaseModel):
    name: str
    description: str | None = None


class AdminPairUserInput(BaseModel):
    """Input del par tal como se mandó a generar: trama + personajes.

    Es el input compartido por ambos cuentos (mismo preset). Se resuelve desde
    los overrides del par si existen, si no del preset base. No afirmamos si el
    evaluador lo editó: hoy no es distinguible de forma confiable (los personajes
    se persisten siempre, edite o no), así que solo exponemos el contenido.
    """

    plot: str | None
    characters: list[AdminPairCharacter]


class AdminPairDetail(BaseModel):
    id: str
    pair_type: str
    preset_id: str
    a_mode: str
    b_mode: str
    # Overrides crudos del request del par (blob persistido).
    payload_overrides: dict[str, Any] | None
    # Input legible (trama + personajes) resuelto desde overrides o el preset.
    user_input: AdminPairUserInput | None
    judge_eval_a: AdminPairJudgeEval | None
    judge_eval_b: AdminPairJudgeEval | None
    client_fingerprint: str | None
    is_evaluated: bool
    story_a: AdminPairStory
    story_b: AdminPairStory
    human_eval: AdminPairHumanEval | None
    created_at: str | None


# ── set role ──────────────────────────────────────────────────────────────────


class AdminSetRoleResponse(BaseModel):
    id: str
    email: str
    is_admin: bool


# ── evaluator balance ─────────────────────────────────────────────────────────


class BalanceTargets(BaseModel):
    presets: dict[str, float] | None
    pair_types: dict[str, float] | None
    models: dict[str, float] | None


class BalanceCurrent(BaseModel):
    preset: dict[str, int]
    pair_type: dict[str, int]
    model: dict[str, int]


class BalanceOptions(BaseModel):
    presets: list[str]
    pair_types: list[str]
    models: list[str]


class EvaluatorBalanceState(BaseModel):
    targets: BalanceTargets
    current: BalanceCurrent
    options: BalanceOptions


__all__ = [
    "ActivityHeatmapPoint",
    "ActivityItem",
    "AdminBreakdown",
    "AdminGenerationDetail",
    "AdminGenerationHumanEval",
    "AdminGenerationItem",
    "AdminGenerationJudge",
    "AdminGenerationPairEval",
    "AdminGenerationsPage",
    "AdminJudgeEvaluation",
    "AdminOverview",
    "AdminPairCharacter",
    "AdminPairDetail",
    "AdminPairHumanEval",
    "AdminPairItem",
    "AdminPairJudgeEval",
    "AdminPairStory",
    "AdminPairSurvey",
    "AdminPairUserInput",
    "AdminPairsPage",
    "AdminRecentActivity",
    "AdminSetRoleResponse",
    "AdminTimeseries",
    "AdminTopEndpoints",
    "AdminUserRow",
    "AdminUserSummary",
    "AdminUsersPage",
    "BalanceCurrent",
    "BalanceOptions",
    "BalanceTargets",
    "CollectionEvaluators",
    "CollectionFunnel",
    "CollectionSurveys",
    "DimensionAverageRow",
    "EvaluatorBalanceState",
    "EvaluatorTiming",
    "ExperimentDimensions",
    "ExperimentWinRate",
    "GenerationHumanMetrics",
    "GenerationJudgeMetrics",
    "SurveyItem",
    "SystemFailures",
    "SystemLatency",
    "SystemTokens",
    "TopEndpoint",
]

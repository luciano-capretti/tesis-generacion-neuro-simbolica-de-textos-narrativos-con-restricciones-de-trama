"""Endpoints del panel `/admin` — sólo accesibles para `users.is_admin=true`.

Expone contadores globales, series temporales, breakdowns, actividad reciente
y la lista de usuarios (con toggle de admin). Todas las rutas pasan por
`AdminUser` que devuelve 403 si el usuario autenticado no es admin.
"""

from __future__ import annotations

import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from src.api.dependencies import AdminUser
from src.core.audit_events import (
    ADMIN_ROLE_GRANTED,
    ADMIN_ROLE_REVOKED,
    EVALUATOR_BALANCE_UPDATED,
)
from src.core.db.enums import PairSide
from src.core.db.models import (
    JudgeDimensionScore,
    JudgeEvaluation,
    PairDimensionScore,
    PairEvaluation,
    StoryGeneration,
    StoryGenerationPrompt,
    StoryPair,
)
from src.core.db.session import get_db
from src.domains.admin.admin_repository import AdminRepository
from src.domains.admin.audit_repository import AuditRepository
from src.domains.admin.repositories.balance_repository import BalanceConfigRepository
from src.domains.admin.repositories.collection_repository import AdminCollectionRepository
from src.domains.admin.repositories.experiment_repository import AdminExperimentRepository, DimensionBy
from src.domains.admin.repositories.system_repository import AdminSystemRepository
from src.domains.admin.schemas import (
    AdminBreakdown,
    AdminGenerationDetail,
    AdminGenerationsPage,
    AdminOverview,
    AdminPairCharacter,
    AdminPairDetail,
    AdminPairsPage,
    AdminPairUserInput,
    AdminRecentActivity,
    AdminSetRoleResponse,
    AdminTimeseries,
    AdminTopEndpoints,
    AdminUsersPage,
    AdminUserSummary,
    CollectionEvaluators,
    CollectionFunnel,
    CollectionSurveys,
    EvaluatorBalanceState,
    ExperimentDimensions,
    ExperimentWinRate,
    SystemFailures,
    SystemLatency,
    SystemTokens,
)
from src.domains.stories.schemas import MyGenerationItem, MyGenerationsPage
from src.domains.stories.services.story import balancing
from src.domains.stories.services.story.presets import get_preset_by_id

# ──────────────────────────────────────────────────────────────────────────────
# ROUTER · /api/admin (métricas, experimento, recolección, sistema, balanceo)
# ──────────────────────────────────────────────────────────────────────────────

SortDir = Literal["asc", "desc"]

router = APIRouter(prefix="/api/admin", tags=["admin"])

_repo = AdminRepository()
_experiment_repo = AdminExperimentRepository()
_collection_repo = AdminCollectionRepository()
_system_repo = AdminSystemRepository()


class SetAdminRequest(BaseModel):
    is_admin: bool = Field(..., description="Nuevo valor del flag")


@router.get("/overview")
def admin_overview(_: AdminUser, db: Session = Depends(get_db)) -> AdminOverview:
    return AdminOverview.model_validate(_repo.overview(db))


@router.get("/timeseries")
def admin_timeseries(
    _: AdminUser,
    days: int = Query(30, ge=1, le=180),
    db: Session = Depends(get_db),
) -> AdminTimeseries:
    return AdminTimeseries.model_validate(_repo.timeseries(db, days=days))


@router.get("/breakdown")
def admin_breakdown(_: AdminUser, db: Session = Depends(get_db)) -> AdminBreakdown:
    return AdminBreakdown.model_validate(_repo.breakdown(db))


# ── Experimento (resultados de la tesis) ──────────────────────────────────────


@router.get("/experiment/win-rate")
def admin_experiment_win_rate(_: AdminUser, db: Session = Depends(get_db)) -> ExperimentWinRate:
    """Win-rate head-to-head por `pair_type`: wins por modo + empates + total
    (ganador por promedio humano, empate con margen `WIN_MARGIN`)."""
    return ExperimentWinRate.model_validate(_experiment_repo.win_rate(db))


@router.get("/experiment/dimensions")
def admin_experiment_dimensions(
    _: AdminUser,
    by: DimensionBy = Query("mode", description="mode|method|strategy|model"),
    db: Session = Depends(get_db),
) -> ExperimentDimensions:
    """Promedio de las 5 dimensiones agrupado por modo / método de generación /
    estrategia de interleaving / modelo generador, con `n` (muestra) por grupo."""
    return ExperimentDimensions.model_validate(_experiment_repo.dimension_averages(db, by=by))


# ── Recolección (salud de la captura de datos) ────────────────────────────────


@router.get("/collection/funnel")
def admin_collection_funnel(_: AdminUser, db: Session = Depends(get_db)) -> CollectionFunnel:
    """Embudo: pares creados vs evaluados (conversión) + desglose por pair_type."""
    return CollectionFunnel.model_validate(_collection_repo.funnel(db))


@router.get("/collection/evaluators")
def admin_collection_evaluators(_: AdminUser, db: Session = Depends(get_db)) -> CollectionEvaluators:
    """Evaluadores únicos (por fingerprint), evals por evaluador y tiempo
    dedicado por segmento (config / read+evaluate) + flag de evals < 60s."""
    return CollectionEvaluators.model_validate(_collection_repo.evaluators(db))


@router.get("/collection/surveys")
def admin_collection_surveys(
    _: AdminUser,
    limit: int = Query(25, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
) -> CollectionSurveys:
    """Pares puntuados (con o sin comentarios de encuesta), paginados. Los que no
    dejaron comentarios vienen con liked/disliked/comments en NULL."""
    return CollectionSurveys.model_validate(_collection_repo.surveys(db, limit=limit, offset=offset))


# ── Sistema (salud técnica del pipeline) ──────────────────────────────────────


@router.get("/system/tokens")
def admin_system_tokens(
    _: AdminUser,
    days: int = Query(30, ge=1, le=180),
    db: Session = Depends(get_db),
) -> SystemTokens:
    """Uso de tokens (prompt/completion/total) por día y por modelo. Sin costo."""
    return SystemTokens.model_validate(_system_repo.tokens(db, days=days))


@router.get("/system/failures")
def admin_system_failures(_: AdminUser, db: Session = Depends(get_db)) -> SystemFailures:
    """Tasa de generaciones con `finish_reason != stop` (global + por modelo)."""
    return SystemFailures.model_validate(_system_repo.failures(db))


@router.get("/system/latency")
def admin_system_latency(_: AdminUser, db: Session = Depends(get_db)) -> SystemLatency:
    """Latencia de generación p50/p95 por modelo (leída del JSONB), con `n`."""
    return SystemLatency.model_validate(_system_repo.latency(db))


ActivitySort = Literal["ts", "method", "path", "status", "duration", "email"]
UsersSort = Literal["email", "display_name", "joined_at", "gens", "evals", "is_admin"]


@router.get("/recent-activity")
def admin_recent_activity(
    _: AdminUser,
    limit: int = Query(25, ge=1, le=200),
    offset: int = Query(0, ge=0),
    method: str | None = Query(None, description="HTTP method filter (GET/POST/PATCH/…)"),
    status_class: str | None = Query(None, description="'2xx'|'3xx'|'4xx'|'5xx'|'error'"),
    q: str | None = Query(None, description="Substring sobre path o email"),
    sort_by: ActivitySort = Query("ts", description="ts|method|path|status|duration|email"),
    sort_dir: SortDir = Query("desc", description="asc|desc"),
    db: Session = Depends(get_db),
) -> AdminRecentActivity:
    return AdminRecentActivity.model_validate(
        _repo.recent_activity(
            db,
            limit=limit,
            offset=offset,
            method=method,
            status_class=status_class,
            q=q,
            sort_by=sort_by,
            sort_dir=sort_dir,
        )
    )


@router.get("/users")
def admin_list_users(
    _: AdminUser,
    limit: int = Query(25, ge=1, le=200),
    offset: int = Query(0, ge=0),
    q: str | None = Query(None, description="Substring sobre email o display_name"),
    role: str | None = Query(None, description="'admin' | 'user'"),
    sort_by: UsersSort = Query("joined_at", description="email|display_name|joined_at|gens|evals|is_admin"),
    sort_dir: SortDir = Query("desc", description="asc|desc"),
    db: Session = Depends(get_db),
) -> AdminUsersPage:
    return AdminUsersPage.model_validate(
        _repo.list_users(
            db,
            limit=limit,
            offset=offset,
            q=q,
            role=role,
            sort_by=sort_by,
            sort_dir=sort_dir,
        )
    )


@router.get("/users/{user_id}/summary")
def admin_user_summary(
    user_id: uuid.UUID,
    _: AdminUser,
    db: Session = Depends(get_db),
) -> AdminUserSummary:
    summary = _repo.user_summary(db, user_id=user_id)
    if summary is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    return AdminUserSummary.model_validate(summary)


@router.get("/users/{user_id}/generations")
def admin_user_generations(
    user_id: uuid.UUID,
    _: AdminUser,
    db: Session = Depends(get_db),
    limit: int = Query(500, ge=1, le=500),
    offset: int = Query(0, ge=0),
) -> MyGenerationsPage:
    """Listado completo de generaciones de un usuario (para la pagina
    /admin/users/:userId — la estanteria muestra todos sus cuentos).

    Comparte el contrato `MyGenerationsPage` con `GET /api/my/generations`:
    misma estanteria (`Shelf`/`BookSpine`) en el front."""
    from src.core.db.models import User as UserModel
    from src.domains.stories.repositories.story_repository import StoryRepository

    user = db.get(UserModel, user_id)
    if user is None or user.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")

    story_repo = StoryRepository()
    rows = story_repo.list_generations_for_user_with_document_plain(db, user_id, limit=limit, offset=offset)
    total = story_repo.count_generations_for_user(db, user_id)
    return MyGenerationsPage(
        items=[
            MyGenerationItem(
                id=str(gen.id),
                run_id=gen.run_id,
                created_at=gen.created_at.isoformat() if gen.created_at else None,
                mode_id=gen.mode_id,
                model=gen.generation_model,
                preview=(doc_plain or gen.story_text or "")[:400],
                is_favorite=bool(gen.is_favorite),
            )
            for gen, doc_plain in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


GenerationsSort = Literal["created_at", "judge_avg", "generation_model"]


@router.get("/generations")
def admin_list_generations(
    _: AdminUser,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    generation_model: str | None = Query(None, description="Filtrar por modelo creador"),
    judge_model: str | None = Query(None, description="Filtrar por modelo juez"),
    mode_id: str | None = Query(None, description="Filtrar por modo (0..4)"),
    q: str | None = Query(None, description="Búsqueda por run_id o texto del cuento"),
    sort_by: GenerationsSort = Query("created_at"),
    sort_dir: SortDir = Query("desc"),
    db: Session = Depends(get_db),
) -> AdminGenerationsPage:
    """Listado global de cuentos con métricas: modelo generador, modelo
    juez, scores del juez (3 dimensiones + promedio) y scores humanos
    (rúbrica + promedio + cantidad de evaluaciones).

    Soporta filtros por modelo, por modo y búsqueda de texto (`q` sobre
    run_id / cuerpo del cuento), y sort por fecha o por promedio del juez
    (útil para comparar modelos)."""
    return AdminGenerationsPage.model_validate(
        _repo.list_generations_with_metrics(
            db,
            limit=limit,
            offset=offset,
            generation_model=generation_model,
            judge_model=judge_model,
            mode_id=mode_id,
            q=q,
            sort_by=sort_by,
            sort_dir=sort_dir,
        )
    )


@router.get("/generations/{generation_id}")
def admin_generation_detail(
    generation_id: uuid.UUID,
    _: AdminUser,
    db: Session = Depends(get_db),
) -> AdminGenerationDetail:
    """Detalle completo: texto del cuento, request original, evaluación full
    del juez (con rationales por dimensión), y todas las evaluaciones
    humanas asociadas al run_id."""
    detail = _repo.get_generation_detail(db, generation_id=generation_id)
    if detail is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Generación no encontrada")
    return AdminGenerationDetail.model_validate(detail)


@router.get("/top-endpoints")
def admin_top_endpoints(
    _: AdminUser,
    hours: int = Query(24, ge=1, le=168),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> AdminTopEndpoints:
    return AdminTopEndpoints.model_validate({"items": _repo.top_endpoints(db, hours=hours, limit=limit)})


def _judge_avgs_by_story(db: Session, story_ids: list[uuid.UUID]) -> dict[uuid.UUID, float]:
    """Promedio de score LaaJ por story_generation. Una sola query con JOIN +
    GROUP BY judge_dimension_scores → judge_evaluations.story_generation_id."""
    if not story_ids:
        return {}
    rows = db.execute(
        select(
            JudgeEvaluation.story_generation_id,
            func.avg(JudgeDimensionScore.score).label("avg"),
        )
        .join(
            JudgeDimensionScore,
            JudgeDimensionScore.judge_evaluation_id == JudgeEvaluation.id,
        )
        .where(JudgeEvaluation.story_generation_id.in_(story_ids))
        .group_by(JudgeEvaluation.story_generation_id)
    ).all()
    return {row.story_generation_id: float(row.avg) for row in rows if row.avg is not None}


def _judge_detail_for_story(db: Session, story_id: uuid.UUID) -> dict[str, Any] | None:
    """Detalle completo de la evaluación LaaJ de un cuento (5 dimensiones +
    rationales + average + judge_model). Reemplaza el viejo blob
    `judge_eval_a/b` con datos derivados de `judge_dimension_scores`."""
    eval_row = db.scalar(
        select(JudgeEvaluation).where(
            JudgeEvaluation.story_generation_id == story_id,
            JudgeEvaluation.deleted_at.is_(None),
        )
    )
    if eval_row is None:
        return None
    scores: dict[str, int] = {}
    rationales: dict[str, dict[str, str | None]] = {}
    for score in eval_row.dimension_scores:
        scores[score.dimension.value] = score.score
        rationales[score.dimension.value] = {
            "explanation": score.explanation,
            "missing_for_excellence": score.missing_for_excellence,
        }
    avg = sum(scores.values()) / len(scores) if scores else None
    return {
        "judge_model": eval_row.judge_model,
        "dimensions": scores,
        "rationales": rationales,
        "average_score": avg,
    }


def _avg_scores(scores: Any) -> float | None:
    if not isinstance(scores, dict):
        return None
    vals = [float(v) for v in scores.values() if isinstance(v, (int, float))]
    return sum(vals) / len(vals) if vals else None


@router.get("/pairs")
def admin_list_pairs(
    _: AdminUser,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
) -> AdminPairsPage:
    stmt = (
        select(StoryPair, PairEvaluation)
        .outerjoin(PairEvaluation, PairEvaluation.pair_id == StoryPair.id)
        .order_by(StoryPair.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    rows = list(db.execute(stmt).all())
    total = int(db.scalar(select(func.count(StoryPair.id))) or 0)
    story_ids = [s for pair, _ in rows for s in (pair.story_a_id, pair.story_b_id) if s is not None]
    avgs = _judge_avgs_by_story(db, story_ids)
    eval_ids = [e.id for _, e in rows if e is not None]
    human_avgs_by_eval = _human_avgs_by_pair_eval(db, eval_ids)
    items = [
        {
            "id": str(pair.id),
            "pair_type": pair.pair_type,
            "preset_id": pair.preset_id,
            "a_mode": pair.a_mode,
            "b_mode": pair.b_mode,
            "avg_judge_a": avgs.get(pair.story_a_id) if pair.story_a_id else None,
            "avg_judge_b": avgs.get(pair.story_b_id) if pair.story_b_id else None,
            "avg_human_a": (human_avgs_by_eval.get(eval_row.id, (None, None))[0] if eval_row else None),
            "avg_human_b": (human_avgs_by_eval.get(eval_row.id, (None, None))[1] if eval_row else None),
            "evaluated": eval_row is not None,
            "is_evaluated": pair.is_evaluated,
            "client_fingerprint": pair.client_fingerprint,
            "created_at": pair.created_at.isoformat() if pair.created_at else None,
            "submitted_at": eval_row.submitted_at.isoformat() if eval_row and eval_row.submitted_at else None,
        }
        for pair, eval_row in rows
    ]
    return AdminPairsPage.model_validate({"items": items, "total": total})


def _human_avgs_by_pair_eval(
    db: Session, pair_eval_ids: list[uuid.UUID]
) -> dict[uuid.UUID, tuple[float | None, float | None]]:
    """Promedio humano (A, B) por pair_evaluation_id. 1 query batch."""
    if not pair_eval_ids:
        return {}
    rows = db.scalars(select(PairDimensionScore).where(PairDimensionScore.pair_evaluation_id.in_(pair_eval_ids))).all()
    buckets: dict[uuid.UUID, dict[str, list[int]]] = {}
    for r in rows:
        bucket = buckets.setdefault(r.pair_evaluation_id, {"A": [], "B": []})
        bucket[r.side.value].append(r.score)
    return {
        pid: (
            sum(b["A"]) / len(b["A"]) if b["A"] else None,
            sum(b["B"]) / len(b["B"]) if b["B"] else None,
        )
        for pid, b in buckets.items()
    }


def _human_scores_dicts_for_pair_eval(
    db: Session, pair_evaluation_id: uuid.UUID
) -> tuple[dict[str, int], dict[str, int]]:
    """Reconstruye los 2 dicts {dim: score} (A, B) para el endpoint detail."""
    rows = db.scalars(
        select(PairDimensionScore).where(PairDimensionScore.pair_evaluation_id == pair_evaluation_id)
    ).all()
    a = {r.dimension.value: r.score for r in rows if r.side == PairSide.A}
    b = {r.dimension.value: r.score for r in rows if r.side == PairSide.B}
    return a, b


def _normalize_input_characters(raw: Any) -> list[AdminPairCharacter]:
    """Normaliza una lista de personajes (de overrides o del preset) a name +
    description. Tolera entradas malformadas (descarta las que no tienen name)."""
    out: list[AdminPairCharacter] = []
    if not isinstance(raw, list):
        return out
    for c in raw:
        if not isinstance(c, dict):
            continue
        name = c.get("name")
        if not name:
            continue
        out.append(AdminPairCharacter(name=str(name), description=c.get("description")))
    return out


def _pair_user_input(pair: StoryPair) -> AdminPairUserInput | None:
    """Trama + personajes con que se generó el par. Toma los overrides del par
    si existen; si no, cae al preset base. El preset puede haber
    cambiado/desaparecido (el JSON es editable), así que la falta de preset no
    rompe el detalle: se devuelve lo que haya."""
    overrides = pair.payload_overrides or {}
    plot = overrides.get("plot_override")
    chars_raw = overrides.get("characters_override")

    if plot is None or chars_raw is None:
        try:
            preset = get_preset_by_id(pair.preset_id)
        except HTTPException:
            preset = {}
        if plot is None:
            plot = preset.get("plot")
        if chars_raw is None:
            chars_raw = preset.get("characters")

    characters = _normalize_input_characters(chars_raw)
    if plot is None and not characters:
        return None
    return AdminPairUserInput(plot=plot, characters=characters)


def _story_extra(db: Session, gen: StoryGeneration | None) -> tuple[float | None, str | None]:
    """Temperatura (del propio gen) + estrategia de interleaving (de la satélite
    `story_generation_prompts`). Ambas opcionales: NULL en pares previos."""
    if gen is None:
        return None, None
    temperature = float(gen.temperature) if gen.temperature is not None else None
    strategy = db.scalar(
        select(StoryGenerationPrompt.interleaving_strategy).where(StoryGenerationPrompt.story_generation_id == gen.id)
    )
    return temperature, strategy


@router.get("/pairs/{pair_id}")
def admin_get_pair(
    pair_id: uuid.UUID,
    _: AdminUser,
    db: Session = Depends(get_db),
) -> AdminPairDetail:
    pair = db.scalar(select(StoryPair).where(StoryPair.id == pair_id))
    if pair is None:
        raise HTTPException(status_code=404, detail="Par no encontrado")
    gen_a = db.scalar(select(StoryGeneration).where(StoryGeneration.id == pair.story_a_id))
    gen_b = db.scalar(select(StoryGeneration).where(StoryGeneration.id == pair.story_b_id))
    temp_a, strategy_a = _story_extra(db, gen_a)
    temp_b, strategy_b = _story_extra(db, gen_b)
    eval_row = db.scalar(select(PairEvaluation).where(PairEvaluation.pair_id == pair_id))
    if eval_row is not None:
        human_scores_a, human_scores_b = _human_scores_dicts_for_pair_eval(db, eval_row.id)
    else:
        human_scores_a, human_scores_b = {}, {}
    return AdminPairDetail.model_validate(
        {
            "id": str(pair.id),
            "pair_type": pair.pair_type,
            "preset_id": pair.preset_id,
            "a_mode": pair.a_mode,
            "b_mode": pair.b_mode,
            "payload_overrides": pair.payload_overrides,
            "user_input": _pair_user_input(pair),
            "judge_eval_a": _judge_detail_for_story(db, pair.story_a_id) if pair.story_a_id else None,
            "judge_eval_b": _judge_detail_for_story(db, pair.story_b_id) if pair.story_b_id else None,
            "client_fingerprint": pair.client_fingerprint,
            "is_evaluated": pair.is_evaluated,
            "story_a": {
                "id": str(gen_a.id) if gen_a else None,
                "text": gen_a.story_text if gen_a else None,
                "mode_id": gen_a.mode_id if gen_a else None,
                "generation_model": gen_a.generation_model if gen_a else None,
                "temperature": temp_a,
                "interleaving_strategy": strategy_a,
            },
            "story_b": {
                "id": str(gen_b.id) if gen_b else None,
                "text": gen_b.story_text if gen_b else None,
                "mode_id": gen_b.mode_id if gen_b else None,
                "generation_model": gen_b.generation_model if gen_b else None,
                "temperature": temp_b,
                "interleaving_strategy": strategy_b,
            },
            "human_eval": {
                "scores_a": human_scores_a,
                "scores_b": human_scores_b,
                "submitted_at": eval_row.submitted_at.isoformat() if eval_row.submitted_at else None,
                "survey": {
                    "liked": eval_row.survey.liked,
                    "disliked": eval_row.survey.disliked,
                    "comments": eval_row.survey.comments,
                }
                if eval_row.survey
                else None,
            }
            if eval_row
            else None,
            "created_at": pair.created_at.isoformat() if pair.created_at else None,
        }
    )


_audit = AuditRepository()


@router.patch("/users/{user_id}")
def admin_set_user_role(
    user_id: uuid.UUID,
    body: SetAdminRequest,
    admin: AdminUser,
    db: Session = Depends(get_db),
) -> AdminSetRoleResponse:
    result = _repo.set_admin(db, user_id=user_id, value=body.is_admin)
    if result.kind == "not_found":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado")
    if result.kind == "last_admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=("No podés revocar al último administrador; promové a otro usuario antes."),
        )
    if result.kind == "super_admin_protected":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Este usuario es super-administrador y su rol no puede revocarse.",
        )

    user = result.user
    if user is None:
        # No debería pasar: los kinds que llegan acá son {noop, changed}
        # y ambos llevan user no-nulo. Si pasa, es un bug del repo.
        raise RuntimeError("set_admin devolvió kind exitoso con user=None")

    if result.kind == "changed":
        _audit.add_activity(
            db,
            user_id=admin.id,
            event_type=ADMIN_ROLE_GRANTED if body.is_admin else ADMIN_ROLE_REVOKED,
            metadata_json={
                "target_user_id": str(user.id),
                "target_email": user.email,
            },
        )
        db.commit()

    return AdminSetRoleResponse.model_validate(
        {
            "id": str(user.id),
            "email": user.email,
            "is_admin": user.is_admin,
        }
    )


# ── Balanceo del evaluador público ────────────────────────────────────────────

_balance_repo = BalanceConfigRepository()

# Tolerancia de la suma de porcentajes por dimensión (admite redondeo del FE).
_BALANCE_SUM_TOLERANCE = 1.0


class EvaluatorBalanceUpdate(BaseModel):
    """Distribución objetivo (%) por dimensión. `null` = uniforme.

    Cada dimensión, si viene, debe sumar ~100 (±tolerancia) y no tener pesos
    negativos. La normalización fina la hace el balanceador al leer.
    """

    presets: dict[str, float] | None = None
    pair_types: dict[str, float] | None = None
    models: dict[str, float] | None = None

    @field_validator("presets", "pair_types", "models")
    @classmethod
    def _validate_distribution(cls, v: dict[str, float] | None) -> dict[str, float] | None:
        if v is None:
            return v
        if not v:
            raise ValueError("usá null para uniforme, no un objeto vacío")
        if any(weight < 0 for weight in v.values()):
            raise ValueError("los porcentajes no pueden ser negativos")
        total = sum(v.values())
        if abs(total - 100.0) > _BALANCE_SUM_TOLERANCE:
            raise ValueError(f"los porcentajes deben sumar 100 (suma actual: {total:g})")
        return v


def _balance_state(db: Session) -> dict[str, Any]:
    """Targets + distribución real + opciones por dimensión."""
    return {
        "targets": _balance_repo.get_targets(db),
        "current": balancing.current_counts(db),
        "options": {
            "presets": balancing.preset_options(),
            "pair_types": balancing.pair_type_options(),
            "models": balancing.model_options(),
        },
    }


@router.get("/evaluator/balance")
def admin_get_evaluator_balance(_: AdminUser, db: Session = Depends(get_db)) -> EvaluatorBalanceState:
    """Distribución objetivo configurada + distribución real (objetivo vs actual)."""
    return EvaluatorBalanceState.model_validate(_balance_state(db))


def _reject_unknown_keys(targets: dict[str, float] | None, options: list[str], dim_name: str) -> None:
    """422 si el target trae opciones que no existen en el catálogo de la dimensión.

    Evita que un dict con keys inválidas se persista y luego `_normalize_targets`
    lo descarte en silencio (cae a uniforme sin avisar al admin).
    """
    if not targets:
        return
    unknown = sorted(set(targets) - set(options))
    if unknown:
        raise HTTPException(
            status_code=422,
            detail=f"Opciones desconocidas en '{dim_name}': {', '.join(unknown)}",
        )


@router.put("/evaluator/balance")
def admin_update_evaluator_balance(
    body: EvaluatorBalanceUpdate,
    admin: AdminUser,
    db: Session = Depends(get_db),
) -> EvaluatorBalanceState:
    """Actualiza los targets del balanceador (upsert singleton) + audita."""
    _reject_unknown_keys(body.presets, balancing.preset_options(), "presets")
    _reject_unknown_keys(body.pair_types, balancing.pair_type_options(), "pair_types")
    _reject_unknown_keys(body.models, balancing.model_options(), "models")
    _balance_repo.update(
        db,
        presets=body.presets,
        pair_types=body.pair_types,
        models=body.models,
        updated_by=admin.id,
    )
    _audit.add_activity(
        db,
        user_id=admin.id,
        event_type=EVALUATOR_BALANCE_UPDATED,
        metadata_json={
            "presets": body.presets,
            "pair_types": body.pair_types,
            "models": body.models,
        },
    )
    db.commit()
    return EvaluatorBalanceState.model_validate(_balance_state(db))

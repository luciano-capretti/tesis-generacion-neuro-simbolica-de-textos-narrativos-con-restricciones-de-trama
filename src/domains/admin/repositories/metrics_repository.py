"""Métricas agregadas + drilldown de generaciones para el panel admin.

- `overview()`: cards de KPI (users, gens, jobs, evaluations).
- `timeseries()`: series diarias contiguas de 4 métricas.
- `breakdown()`: distribución por source/model/mode_id/job_status.
- `list_generations_with_metrics()`: listado global con juez + última eval humana.
- `get_generation_detail()`: detalle full de una generación (cuento, juez, evals).

Todas las queries respetan soft-delete (`deleted_at IS NULL`) donde corresponde.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Float, String, and_, asc, cast, desc, func, or_, select
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from src.core.db.enums import PairSide
from src.core.db.models import (
    ApiRequestAudit,
    HumanEvaluationRecord,
    JudgeDimensionScore,
    JudgeEvaluation,
    PairDimensionScore,
    PairEvaluation,
    PairSurvey,
    StoryGeneration,
    StoryJob,
    StoryPair,
    User,
)

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · métricas + drilldown de generaciones
# ──────────────────────────────────────────────────────────────────────────────


def _judge_evaluation_payload(judge: JudgeEvaluation) -> dict[str, Any]:
    """Construye el payload 'evaluation' del juez desde la tabla normalizada
    `judge_dimension_scores`. Reemplaza el viejo blob `evaluation_json` que
    vivia inline en `judge_evaluations`."""
    scores: dict[str, int] = {}
    rationales: dict[str, dict[str, str | None]] = {}
    for score in judge.dimension_scores:
        scores[score.dimension.value] = score.score
        rationales[score.dimension.value] = {
            "explanation": score.explanation,
            "missing_for_excellence": score.missing_for_excellence,
        }
    avg = round(sum(scores.values()) / len(scores), 2) if scores else None
    return {
        "dimensions": scores,
        "rationales": rationales,
        "average_score": avg,
    }


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _days_ago(n: int) -> datetime:
    return _utc_now() - timedelta(days=n)


class AdminMetricsRepository:
    def overview(self, db: Session) -> dict[str, Any]:
        now = _utc_now()
        d7 = now - timedelta(days=7)
        d30 = now - timedelta(days=30)
        d1 = now - timedelta(days=1)

        # Users: total vivos, nuevos 7d, activos 30d (api_request_audit.user_id)
        total_users = db.scalar(select(func.count(User.id)).where(User.deleted_at.is_(None))) or 0
        new_users_7d = (
            db.scalar(select(func.count(User.id)).where(and_(User.deleted_at.is_(None), User.created_at >= d7))) or 0
        )
        active_users_30d = (
            db.scalar(
                select(func.count(func.distinct(ApiRequestAudit.user_id))).where(
                    and_(
                        ApiRequestAudit.user_id.isnot(None),
                        ApiRequestAudit.created_at >= d30,
                    )
                )
            )
            or 0
        )

        # Generations: total, 30d, 7d (soft-delete)
        gen_total = db.scalar(select(func.count(StoryGeneration.id)).where(StoryGeneration.deleted_at.is_(None))) or 0
        gen_30d = (
            db.scalar(
                select(func.count(StoryGeneration.id)).where(
                    and_(
                        StoryGeneration.deleted_at.is_(None),
                        StoryGeneration.created_at >= d30,
                    )
                )
            )
            or 0
        )
        gen_7d = (
            db.scalar(
                select(func.count(StoryGeneration.id)).where(
                    and_(
                        StoryGeneration.deleted_at.is_(None),
                        StoryGeneration.created_at >= d7,
                    )
                )
            )
            or 0
        )

        # Jobs: por estado + últimas 24h. Acceso por label (no posicional)
        # para sobrevivir refactors del SELECT (code review PR-NORM4).
        job_counts: dict[str, int] = {
            row.status: int(row.n)
            for row in db.execute(
                select(StoryJob.status.label("status"), func.count(StoryJob.id).label("n")).group_by(StoryJob.status)
            ).all()
        }
        completed_24h = (
            db.scalar(
                select(func.count(StoryJob.id)).where(
                    and_(
                        StoryJob.status == "completed",
                        StoryJob.completed_at >= d1,
                    )
                )
            )
            or 0
        )
        failed_24h = (
            db.scalar(
                select(func.count(StoryJob.id)).where(
                    and_(
                        StoryJob.status == "failed",
                        StoryJob.completed_at >= d1,
                    )
                )
            )
            or 0
        )

        # Evaluations
        human_total = (
            db.scalar(select(func.count(HumanEvaluationRecord.id)).where(HumanEvaluationRecord.deleted_at.is_(None)))
            or 0
        )
        human_7d = (
            db.scalar(
                select(func.count(HumanEvaluationRecord.id)).where(
                    and_(
                        HumanEvaluationRecord.deleted_at.is_(None),
                        HumanEvaluationRecord.created_at >= d7,
                    )
                )
            )
            or 0
        )
        judge_total = db.scalar(select(func.count(JudgeEvaluation.id)).where(JudgeEvaluation.deleted_at.is_(None))) or 0
        judge_7d = (
            db.scalar(
                select(func.count(JudgeEvaluation.id)).where(
                    and_(
                        JudgeEvaluation.deleted_at.is_(None),
                        JudgeEvaluation.created_at >= d7,
                    )
                )
            )
            or 0
        )

        return {
            "users": {
                "total": int(total_users),
                "new_7d": int(new_users_7d),
                "active_30d": int(active_users_30d),
            },
            "generations": {
                "total": int(gen_total),
                "last_30d": int(gen_30d),
                "last_7d": int(gen_7d),
            },
            "jobs": {
                "queued": int(job_counts.get("queued", 0)),
                "running": int(job_counts.get("running", 0)),
                "completed_24h": int(completed_24h),
                "failed_24h": int(failed_24h),
            },
            "evaluations": {
                "human_total": int(human_total),
                "human_7d": int(human_7d),
                "judge_total": int(judge_total),
                "judge_7d": int(judge_7d),
            },
        }

    def timeseries(self, db: Session, *, days: int) -> dict[str, list[dict[str, Any]]]:
        since = _days_ago(days)
        day_trunc = func.date_trunc("day", StoryGeneration.created_at)

        gens = db.execute(
            select(
                day_trunc.label("day"),
                func.count(StoryGeneration.id).label("c"),
            )
            .where(
                and_(
                    StoryGeneration.deleted_at.is_(None),
                    StoryGeneration.created_at >= since,
                )
            )
            .group_by("day")
            .order_by("day")
        ).all()

        he = db.execute(
            select(
                func.date_trunc("day", HumanEvaluationRecord.created_at).label("day"),
                func.count(HumanEvaluationRecord.id).label("c"),
            )
            .where(
                and_(
                    HumanEvaluationRecord.deleted_at.is_(None),
                    HumanEvaluationRecord.created_at >= since,
                )
            )
            .group_by("day")
            .order_by("day")
        ).all()

        je = db.execute(
            select(
                func.date_trunc("day", JudgeEvaluation.created_at).label("day"),
                func.count(JudgeEvaluation.id).label("c"),
            )
            .where(
                and_(
                    JudgeEvaluation.deleted_at.is_(None),
                    JudgeEvaluation.created_at >= since,
                )
            )
            .group_by("day")
            .order_by("day")
        ).all()

        nu = db.execute(
            select(
                func.date_trunc("day", User.created_at).label("day"),
                func.count(User.id).label("c"),
            )
            .where(and_(User.deleted_at.is_(None), User.created_at >= since))
            .group_by("day")
            .order_by("day")
        ).all()

        def _fill(rows: Sequence[Any]) -> list[dict[str, Any]]:
            """Rellena con ceros los días faltantes (rango contiguo de `days` días)."""
            by_day: dict[str, int] = {}
            for row in rows:
                day: datetime = row.day
                by_day[day.date().isoformat()] = int(row.c)
            out: list[dict[str, Any]] = []
            today = _utc_now().date()
            for i in range(days - 1, -1, -1):
                d = (today - timedelta(days=i)).isoformat()
                out.append({"date": d, "count": by_day.get(d, 0)})
            return out

        return {
            "generations": _fill(gens),
            "human_evaluations": _fill(he),
            "judge_evaluations": _fill(je),
            "new_users": _fill(nu),
        }

    def breakdown(self, db: Session) -> dict[str, list[dict[str, Any]]]:
        # source es PG ENUM (story_source) desde PR-DB2 / migration 0020; el
        # COALESCE con un literal text falla salvo que casteemos el ENUM a text.
        by_source = db.execute(
            select(
                func.coalesce(cast(StoryGeneration.source, String), "(sin origen)").label("source"),
                func.count(StoryGeneration.id).label("n"),
            )
            .where(StoryGeneration.deleted_at.is_(None))
            .group_by("source")
            .order_by(func.count(StoryGeneration.id).desc())
        ).all()

        by_model = db.execute(
            select(
                func.coalesce(StoryGeneration.generation_model, "(sin modelo)").label("model"),
                func.count(StoryGeneration.id).label("n"),
            )
            .where(StoryGeneration.deleted_at.is_(None))
            .group_by("model")
            .order_by(func.count(StoryGeneration.id).desc())
            .limit(10)
        ).all()

        by_mode = db.execute(
            select(
                # mode_id es PG ENUM (story_mode) desde PR-DB2; idem cast.
                func.coalesce(cast(StoryGeneration.mode_id, String), "(sin modo)").label("mode_id"),
                func.count(StoryGeneration.id).label("n"),
            )
            .where(StoryGeneration.deleted_at.is_(None))
            .group_by("mode_id")
            .order_by(func.count(StoryGeneration.id).desc())
        ).all()

        by_status = db.execute(
            select(StoryJob.status, func.count(StoryJob.id).label("n"))
            .group_by(StoryJob.status)
            .order_by(func.count(StoryJob.id).desc())
        ).all()

        # WHY: `.label("n")` en vez de `"count"` para evitar shadowing con
        # `tuple.count(value)` del Row (mypy strict no distingue). El contrato
        # HTTP sigue exponiendo `count` reconstruido en el dict.
        return {
            "by_source": [{"source": r.source, "count": int(r.n)} for r in by_source],
            "by_model": [{"model": r.model, "count": int(r.n)} for r in by_model],
            "by_mode": [{"mode_id": r.mode_id, "count": int(r.n)} for r in by_mode],
            "job_status": [{"status": r.status, "count": int(r.n)} for r in by_status],
        }

    def list_generations_with_metrics(
        self,
        db: Session,
        *,
        limit: int = 50,
        offset: int = 0,
        generation_model: str | None = None,
        judge_model: str | None = None,
        mode_id: str | None = None,
        q: str | None = None,
        sort_by: str = "created_at",
        sort_dir: str = "desc",
    ) -> dict[str, Any]:
        """Listado global de cuentos con modelo generador, modelo juez,
        métricas del juez (novelty/sensicality/pragmaticality + average) y
        la última evaluación humana del run_id (promedio + cantidad).

        Filtros opcionales por modelo generador / modelo juez / modo.
        Sort soportado: `created_at`, `judge_avg`, `generation_model`.

        Pensado para una vista de admin que permita comparar resultados
        entre distintos modelos.
        """
        latest_human_subq = (
            select(
                HumanEvaluationRecord.run_id.label("run_id"),
                func.max(HumanEvaluationRecord.created_at).label("last_at"),
                func.count(HumanEvaluationRecord.id).label("eval_count"),
            )
            .where(
                and_(
                    HumanEvaluationRecord.deleted_at.is_(None),
                    HumanEvaluationRecord.run_id.isnot(None),
                )
            )
            .group_by(HumanEvaluationRecord.run_id)
            .subquery()
        )

        # Última evaluación humana por run_id, sin riesgo de duplicar la fila
        # de generación cuando dos evaluaciones comparten el mismo
        # `created_at` (raro pero posible en seeds o tests). Postgres
        # `DISTINCT ON` ordenado por created_at desc + id desc garantiza
        # exactamente una fila por run_id.
        last_human_row = (
            select(HumanEvaluationRecord)
            .where(HumanEvaluationRecord.deleted_at.is_(None))
            .order_by(
                HumanEvaluationRecord.run_id,
                HumanEvaluationRecord.created_at.desc(),
                HumanEvaluationRecord.id.desc(),
            )
            .distinct(HumanEvaluationRecord.run_id)
            .subquery()
        )

        # Subquery: promedio de scores LaaJ por judge_evaluation, calculado
        # desde la tabla normalizada `judge_dimension_scores` (5 filas/eval).
        # Reemplaza el viejo blob `evaluation_json->>'average_score'`.
        judge_avg_subq = (
            select(
                JudgeDimensionScore.judge_evaluation_id.label("je_id"),
                func.avg(cast(JudgeDimensionScore.score, Float)).label("avg"),
            )
            .group_by(JudgeDimensionScore.judge_evaluation_id)
            .subquery()
        )
        judge_avg_expr = judge_avg_subq.c.avg

        # WHY: `list[ColumnElement[bool]]` (no BinaryExpression) — widening
        # al supertype para aceptar tanto `==` (BinaryExpression) como
        # `or_/and_` (BooleanClauseList).
        filters: list[ColumnElement[bool]] = [StoryGeneration.deleted_at.is_(None)]
        if generation_model:
            filters.append(StoryGeneration.generation_model == generation_model)
        if mode_id:
            filters.append(StoryGeneration.mode_id == mode_id)
        if q and q.strip():
            like = f"%{q.strip()}%"
            filters.append(
                or_(
                    StoryGeneration.run_id.ilike(like),
                    StoryGeneration.story_text.ilike(like),
                )
            )

        # judge_model vive en JudgeEvaluation; al filtrar pasamos el outerjoin
        # a inner-equivalente porque sólo nos interesan filas con juez de ese
        # modelo. Lo logramos sumando el filtro al WHERE.
        if judge_model:
            filters.append(JudgeEvaluation.judge_model == judge_model)

        base_query = (
            select(
                StoryGeneration,
                User.email,
                JudgeEvaluation.id.label("judge_evaluation_id"),
                JudgeEvaluation.judge_model,
                judge_avg_subq.c.avg.label("judge_avg"),
                last_human_row.c.payload_json,
                latest_human_subq.c.last_at,
                latest_human_subq.c.eval_count,
            )
            .outerjoin(User, User.id == StoryGeneration.user_id)
            .outerjoin(
                JudgeEvaluation,
                and_(
                    JudgeEvaluation.story_generation_id == StoryGeneration.id,
                    JudgeEvaluation.deleted_at.is_(None),
                ),
            )
            .outerjoin(judge_avg_subq, judge_avg_subq.c.je_id == JudgeEvaluation.id)
            .outerjoin(
                latest_human_subq,
                latest_human_subq.c.run_id == StoryGeneration.run_id,
            )
            .outerjoin(
                last_human_row,
                last_human_row.c.run_id == StoryGeneration.run_id,
            )
            .where(*filters)
        )

        total = (
            db.scalar(
                select(func.count())
                .select_from(StoryGeneration)
                .outerjoin(
                    JudgeEvaluation,
                    and_(
                        JudgeEvaluation.story_generation_id == StoryGeneration.id,
                        JudgeEvaluation.deleted_at.is_(None),
                    ),
                )
                .where(*filters)
            )
            or 0
        )

        sort_col = {
            "created_at": StoryGeneration.created_at,
            "judge_avg": judge_avg_expr,
            "generation_model": StoryGeneration.generation_model,
        }.get(sort_by, StoryGeneration.created_at)
        direction = desc if sort_dir == "desc" else asc
        # NULLS LAST en ambos sentidos para que filas sin métrica no copen el
        # tope cuando ordenás por judge_avg ascendente (Postgres default
        # interpreta NULL como mayor → con asc quedan al final igual; con
        # desc también, gracias a `nulls_last()`).
        order_clause = direction(sort_col).nulls_last()

        rows = db.execute(
            base_query.order_by(order_clause, desc(StoryGeneration.created_at)).limit(limit).offset(offset)
        ).all()

        # Pre-fetch en una sola query de los scores para todas las judge_evaluations
        # del listado paginado (evita N+1 en _judge_metrics). Cargamos en un dict
        # {judge_evaluation_id: {dim: score}} indexado para lookup O(1) por row.
        judge_eval_ids = [r[2] for r in rows if r[2] is not None]
        scores_by_eval: dict[uuid.UUID, dict[str, int]] = {}
        if judge_eval_ids:
            score_rows = (
                db.execute(
                    select(JudgeDimensionScore).where(JudgeDimensionScore.judge_evaluation_id.in_(judge_eval_ids))
                )
                .scalars()
                .all()
            )
            for score in score_rows:
                scores_by_eval.setdefault(score.judge_evaluation_id, {})[score.dimension.value] = score.score

        # Scores humanos del evaluador público: viven en `pair_dimension_scores`
        # (keyed por par+side), NO en `human_evaluation_records` (flujo
        # autenticado, keyed por run_id). Sin este lookup los cuentos públicos
        # evaluados mostraban "sin rúbrica" aunque la evaluación existiera.
        page_story_ids = [r[0].id for r in rows]
        pair_human_by_story: dict[uuid.UUID, dict[str, Any]] = {}
        if page_story_ids:
            pair_score_rows = db.execute(
                select(
                    StoryPair.story_a_id,
                    StoryPair.story_b_id,
                    PairDimensionScore.side,
                    PairDimensionScore.dimension,
                    PairDimensionScore.score,
                    PairEvaluation.submitted_at,
                )
                .join(PairEvaluation, PairEvaluation.pair_id == StoryPair.id)
                .join(PairDimensionScore, PairDimensionScore.pair_evaluation_id == PairEvaluation.id)
                .where(
                    or_(
                        StoryPair.story_a_id.in_(page_story_ids),
                        StoryPair.story_b_id.in_(page_story_ids),
                    )
                )
            ).all()
            for a_id, b_id, side, dimension, score, submitted_at in pair_score_rows:
                sid = a_id if side == PairSide.A else b_id
                if sid is None:
                    continue
                entry = pair_human_by_story.setdefault(sid, {"scores": {}, "submitted_at": submitted_at})
                entry["scores"][dimension.value] = int(score)

        def _pair_human_metrics(story_id: uuid.UUID) -> dict[str, Any] | None:
            entry = pair_human_by_story.get(story_id)
            if entry is None:
                return None
            scores: dict[str, int] = entry["scores"]
            avg = round(sum(scores.values()) / len(scores), 2) if scores else None
            return {"scores": scores, "average": avg}

        def _judge_metrics(judge_evaluation_id: uuid.UUID | None, avg: float | None) -> dict[str, Any] | None:
            if judge_evaluation_id is None:
                return None
            present = scores_by_eval.get(judge_evaluation_id, {})
            scores: dict[str, int | None] = dict.fromkeys(
                (
                    "novelty",
                    "sensicality",
                    "pragmaticality",
                    "desarrollo_personajes",
                    "cierre_resolucion",
                ),
                None,
            )
            for dim, value in present.items():
                scores[dim] = value
            return {**scores, "average": float(avg) if avg is not None else None}

        def _human_metrics(payload: Any) -> dict[str, Any] | None:
            if not isinstance(payload, dict):
                return None
            raw = payload.get("scores")
            scores: dict[str, int] = {}
            if isinstance(raw, dict):
                src = raw
            elif isinstance(raw, str):
                try:
                    import json as _json

                    parsed = _json.loads(raw)
                    src = parsed if isinstance(parsed, dict) else {}
                except ValueError:
                    src = {}
            else:
                src = {}
            for k, v in src.items():
                try:
                    scores[str(k)] = int(v)
                except (TypeError, ValueError):
                    continue
            avg = round(sum(scores.values()) / len(scores), 2) if scores else None
            return {"scores": scores, "average": avg}

        items = []
        for (
            gen,
            email,
            judge_evaluation_id,
            judge_model,
            judge_avg,
            last_payload,
            last_at,
            eval_count,
        ) in rows:
            human = _human_metrics(last_payload)
            human_evaluated_at = last_at
            human_eval_count = int(eval_count or 0)
            if human is None:
                pair_human = _pair_human_metrics(gen.id)
                if pair_human is not None:
                    human = pair_human
                    human_evaluated_at = pair_human_by_story[gen.id]["submitted_at"]
                    # 1 sola eval por par (UNIQUE en pair_evaluations.pair_id).
                    human_eval_count = 1
            items.append(
                {
                    "id": str(gen.id),
                    "run_id": gen.run_id,
                    "created_at": gen.created_at.isoformat() if gen.created_at else None,
                    "mode_id": gen.mode_id,
                    "generation_model": gen.generation_model,
                    "judge_model": judge_model,
                    "judge": _judge_metrics(judge_evaluation_id, judge_avg),
                    "human": human,
                    "human_evaluated_at": human_evaluated_at.isoformat() if human_evaluated_at else None,
                    "human_eval_count": human_eval_count,
                    "user_email": email,
                    "preview": (gen.story_text or "")[:240],
                }
            )

        return {"items": items, "total": int(total), "limit": limit, "offset": offset}

    def get_generation_detail(self, db: Session, *, generation_id: uuid.UUID) -> dict[str, Any] | None:
        """Detalle completo de una generación para la vista admin: cuento,
        request original, evaluación full del juez (con rationales), todas
        las evaluaciones humanas asociadas al run_id, y la evaluación del
        evaluador público (`pair_evaluation`: scores del lado + encuesta)
        si el cuento integra un par evaluado."""
        row = db.execute(
            select(StoryGeneration, User.email)
            .outerjoin(User, User.id == StoryGeneration.user_id)
            .where(
                and_(
                    StoryGeneration.id == generation_id,
                    StoryGeneration.deleted_at.is_(None),
                )
            )
        ).first()
        if row is None:
            return None
        gen, email = row

        judge = db.execute(
            select(JudgeEvaluation).where(
                and_(
                    JudgeEvaluation.story_generation_id == gen.id,
                    JudgeEvaluation.deleted_at.is_(None),
                )
            )
        ).scalar_one_or_none()

        humans = db.execute(
            select(HumanEvaluationRecord, User.email)
            .join(User, User.id == HumanEvaluationRecord.user_id)
            .where(
                and_(
                    HumanEvaluationRecord.run_id == gen.run_id,
                    HumanEvaluationRecord.deleted_at.is_(None),
                )
            )
            .order_by(desc(HumanEvaluationRecord.created_at))
        ).all()

        # Evaluación humana del evaluador público (si el cuento es lado A o B
        # de un par evaluado): scores del lado correspondiente + encuesta.
        # Va aparte de `human_evaluations` (legacy por run_id) porque trae
        # contexto propio del par (side, pair_type, survey).
        pair_row = db.execute(
            select(StoryPair, PairEvaluation, PairSurvey)
            .join(PairEvaluation, PairEvaluation.pair_id == StoryPair.id)
            .outerjoin(PairSurvey, PairSurvey.pair_evaluation_id == PairEvaluation.id)
            .where(or_(StoryPair.story_a_id == gen.id, StoryPair.story_b_id == gen.id))
        ).first()
        pair_evaluation: dict[str, Any] | None = None
        if pair_row is not None:
            pair, pair_eval, pair_survey = pair_row
            side = PairSide.A if pair.story_a_id == gen.id else PairSide.B
            pair_scores = {s.dimension.value: int(s.score) for s in pair_eval.dimension_scores if s.side == side}
            pair_evaluation = {
                "pair_id": str(pair.id),
                "pair_type": pair.pair_type.value,
                "side": side.value,
                "submitted_at": pair_eval.submitted_at.isoformat() if pair_eval.submitted_at else None,
                "scores": pair_scores,
                "average": (round(sum(pair_scores.values()) / len(pair_scores), 2) if pair_scores else None),
                "survey": (
                    {
                        "liked": pair_survey.liked,
                        "disliked": pair_survey.disliked,
                        "comments": pair_survey.comments,
                    }
                    if pair_survey is not None
                    else None
                ),
            }

        return {
            "id": str(gen.id),
            "run_id": gen.run_id,
            "created_at": gen.created_at.isoformat() if gen.created_at else None,
            "mode_id": gen.mode_id,
            "generation_model": gen.generation_model,
            "user_email": email,
            "story_text": gen.story_text or "",
            "request_json": gen.request_json,
            "response_json": gen.llm_response_json,
            "comparison_payload": gen.comparison_payload,
            "judge": (
                {
                    "judge_model": judge.judge_model,
                    "evaluation": _judge_evaluation_payload(judge),
                    "created_at": judge.created_at.isoformat() if judge.created_at else None,
                }
                if judge is not None
                else None
            ),
            "human_evaluations": [
                {
                    "id": str(rec.id),
                    "user_email": evaluator_email,
                    "created_at": rec.created_at.isoformat() if rec.created_at else None,
                    "payload": rec.payload_json,
                }
                for rec, evaluator_email in humans
            ],
            "pair_evaluation": pair_evaluation,
        }

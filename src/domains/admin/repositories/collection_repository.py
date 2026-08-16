"""Métricas de salud de la recolección de datos (evaluator-public) para admin.

- `funnel()`: pares creados vs evaluados (conversión) + desglose por `pair_type`.
- `evaluators()`: evaluadores únicos (por `client_fingerprint`), distribución de
  evals por evaluador, y tiempo dedicado partido en los dos segmentos del flujo
  (config = leer trama+personajes; read+evaluate = leer y puntuar los cuentos),
  con flag de evaluaciones sospechosamente rápidas (total < `SUSPICIOUS_SECONDS`).
- `surveys()`: pares puntuados (con o sin comentarios de encuesta), paginados.

Las tablas de pairing no tienen soft-delete, así que no se filtra `deleted_at`.
El balance real-vs-target NO se recalcula acá: el front reusa el endpoint
`/api/admin/evaluator/balance` que ya existe.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import func, nullslast, select
from sqlalchemy.orm import Session

from src.core.db.models import PairEvaluation, PairSurvey, StoryPair

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · métricas de recolección (funnel, evaluadores, encuestas)
# ──────────────────────────────────────────────────────────────────────────────

# Umbral (segundos) bajo el cual una evaluación se marca como sospechosa de
# basura (decisión del spec). Solo es un flag visual; no borra nada.
SUSPICIOUS_SECONDS = 60


def _duration_s(start: Any, finish: Any) -> float | None:
    """Segundos entre dos timestamps; None si falta alguno o el delta es negativo
    (clock skew del cliente)."""
    if start is None or finish is None:
        return None
    secs = (finish - start).total_seconds()
    return secs if secs >= 0 else None


class AdminCollectionRepository:
    def funnel(self, db: Session) -> dict[str, Any]:
        rows = db.execute(
            select(
                StoryPair.pair_type,
                func.count(StoryPair.id).label("created"),
                func.count(StoryPair.id).filter(StoryPair.is_evaluated.is_(True)).label("evaluated"),
            ).group_by(StoryPair.pair_type)
        ).all()
        by_pair_type = sorted(
            ({"pair_type": str(r.pair_type), "created": int(r.created), "evaluated": int(r.evaluated)} for r in rows),
            key=lambda x: str(x["pair_type"]),
        )
        # Totales globales derivados del group-by (sin queries de conteo extra).
        created = sum(int(r.created) for r in rows)
        evaluated = sum(int(r.evaluated) for r in rows)
        return {
            "created": created,
            "evaluated": evaluated,
            "pending": created - evaluated,
            "conversion": (evaluated / created) if created else 0.0,
            "by_pair_type": by_pair_type,
        }

    def evaluators(self, db: Session) -> dict[str, Any]:
        # Conteo de evals por fingerprint (NULL = anónimo sin huella).
        fp_rows = db.execute(
            select(PairEvaluation.client_fingerprint, func.count(PairEvaluation.id)).group_by(
                PairEvaluation.client_fingerprint
            )
        ).all()
        unique = 0
        repeat = 0
        anonymous = 0
        total = 0
        hist: dict[int, int] = {}
        for fp, n in fp_rows:
            n = int(n)
            total += n
            if fp is None:
                anonymous += n
                continue
            unique += 1
            if n > 1:
                repeat += 1
            hist[n] = hist.get(n, 0) + 1
        evals_per_evaluator = [{"evaluations": k, "evaluators": v} for k, v in sorted(hist.items())]

        # Tiempos por segmento (best-effort: filas sin ambos timestamps se omiten).
        time_rows = db.execute(
            select(
                PairEvaluation.time_init_config,
                PairEvaluation.time_finish_config,
                PairEvaluation.time_init_readevaluate,
                PairEvaluation.time_finish_readevaluate,
            )
        ).all()
        config_seconds: list[float] = []
        readeval_seconds: list[float] = []
        suspicious = 0
        timed = 0
        for r in time_rows:
            cs = _duration_s(r.time_init_config, r.time_finish_config)
            rs = _duration_s(r.time_init_readevaluate, r.time_finish_readevaluate)
            if cs is not None:
                config_seconds.append(round(cs, 1))
            if rs is not None:
                readeval_seconds.append(round(rs, 1))
            if cs is not None or rs is not None:
                timed += 1
                if (cs or 0.0) + (rs or 0.0) < SUSPICIOUS_SECONDS:
                    suspicious += 1

        return {
            "total_evaluations": total,
            "unique_evaluators": unique,
            "repeat_evaluators": repeat,
            "anonymous_evaluations": anonymous,
            "evals_per_evaluator": evals_per_evaluator,
            "timing": {
                "config_seconds": config_seconds,
                "readeval_seconds": readeval_seconds,
                "timed_evaluations": timed,
                "suspicious_count": suspicious,
                "threshold_seconds": SUSPICIOUS_SECONDS,
            },
        }

    def surveys(self, db: Session, *, limit: int = 25, offset: int = 0) -> dict[str, Any]:
        # Todos los pares puntuados (una fila por `PairEvaluation`), con o sin
        # encuesta: LEFT JOIN a `PairSurvey` para que los puntuados que NO dejaron
        # comentarios también aparezcan (liked/disliked/comments en NULL). El
        # front los marca como "sin comentarios".
        total = db.scalar(select(func.count(PairEvaluation.id))) or 0
        rows = db.execute(
            select(
                StoryPair.id.label("pair_id"),
                StoryPair.pair_type,
                PairEvaluation.submitted_at,
                PairSurvey.liked,
                PairSurvey.disliked,
                PairSurvey.comments,
                PairSurvey.created_at,
            )
            .join(StoryPair, StoryPair.id == PairEvaluation.pair_id)
            .outerjoin(PairSurvey, PairSurvey.pair_evaluation_id == PairEvaluation.id)
            .order_by(nullslast(PairEvaluation.submitted_at.desc()), PairEvaluation.id)
            .limit(limit)
            .offset(offset)
        ).all()
        items = [
            {
                "pair_id": str(r.pair_id),
                "pair_type": str(r.pair_type),
                "liked": r.liked,
                "disliked": r.disliked,
                "comments": r.comments,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "submitted_at": r.submitted_at.isoformat() if r.submitted_at else None,
            }
            for r in rows
        ]
        return {"items": items, "total": int(total), "limit": limit, "offset": offset}

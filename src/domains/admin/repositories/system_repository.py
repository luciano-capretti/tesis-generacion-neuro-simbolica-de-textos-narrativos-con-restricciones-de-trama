"""Métricas de salud técnica del pipeline de generación para el panel admin.

- `tokens(days=...)`: uso de tokens (prompt/completion/total) en los últimos `days`
  días — la serie diaria, el desglose por modelo y los totales comparten esa misma
  ventana (el "Total" cuadra con el gráfico). Sin costo: no hay tabla de precios.
- `failures()`: tasa de `finish_reason != 'stop'` (cortes por longitud, refusals)
  global y por modelo.
- `latency()`: p50/p95 de la latencia de generación por modelo. La latencia no es
  una columna: vive en el JSONB `llm_response_json->>'latency_generation_ms'`; se
  castea con un guard de regex para no romper si algún blob viejo guardó un valor
  no numérico.

Todas respetan soft-delete (`deleted_at IS NULL`).
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Float, and_, cast, func, select
from sqlalchemy.orm import Session

from src.core.db.models import StoryGeneration

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · métricas de sistema (tokens, fallos, latencia)
# ──────────────────────────────────────────────────────────────────────────────

# Regex para validar que el texto del JSONB sea numérico antes del cast a float.
_NUMERIC_RE = r"^[0-9]+(\.[0-9]+)?$"


def _utc_now() -> datetime:
    return datetime.now(UTC)


class AdminSystemRepository:
    def tokens(self, db: Session, *, days: int) -> dict[str, Any]:
        since = _utc_now() - timedelta(days=days)
        alive = StoryGeneration.deleted_at.is_(None)

        daily_rows = db.execute(
            select(
                func.date_trunc("day", StoryGeneration.created_at).label("day"),
                func.coalesce(func.sum(StoryGeneration.prompt_tokens), 0).label("prompt"),
                func.coalesce(func.sum(StoryGeneration.completion_tokens), 0).label("completion"),
                func.coalesce(func.sum(StoryGeneration.total_tokens), 0).label("total"),
            )
            .where(and_(alive, StoryGeneration.created_at >= since))
            .group_by("day")
            .order_by("day")
        ).all()

        def _fill(rows: Sequence[Any]) -> list[dict[str, Any]]:
            by_day = {r.day.date().isoformat(): r for r in rows}
            out: list[dict[str, Any]] = []
            today = _utc_now().date()
            for i in range(days - 1, -1, -1):
                d = (today - timedelta(days=i)).isoformat()
                r = by_day.get(d)
                out.append(
                    {
                        "date": d,
                        "prompt": int(r.prompt) if r else 0,
                        "completion": int(r.completion) if r else 0,
                        "total": int(r.total) if r else 0,
                    }
                )
            return out

        # by_model + totals comparten la misma ventana que la serie diaria, para
        # que el "Total" del header cuadre con el gráfico de los últimos `days`.
        model_rows = db.execute(
            select(
                func.coalesce(StoryGeneration.generation_model, "(sin modelo)").label("model"),
                func.coalesce(func.sum(StoryGeneration.prompt_tokens), 0).label("prompt"),
                func.coalesce(func.sum(StoryGeneration.completion_tokens), 0).label("completion"),
                func.coalesce(func.sum(StoryGeneration.total_tokens), 0).label("total"),
                func.count(StoryGeneration.id).label("generations"),
            )
            .where(and_(alive, StoryGeneration.created_at >= since))
            .group_by("model")
            .order_by(func.sum(StoryGeneration.total_tokens).desc().nullslast())
        ).all()

        by_model = [
            {
                "model": r.model,
                "prompt": int(r.prompt),
                "completion": int(r.completion),
                "total": int(r.total),
                "generations": int(r.generations),
            }
            for r in model_rows
        ]
        # Totales globales = suma de los por-modelo (sin query extra).
        return {
            "days": days,
            "daily": _fill(daily_rows),
            "by_model": by_model,
            "totals": {
                "prompt": sum(m["prompt"] for m in by_model),
                "completion": sum(m["completion"] for m in by_model),
                "total": sum(m["total"] for m in by_model),
            },
        }

    def failures(self, db: Session) -> dict[str, Any]:
        alive = StoryGeneration.deleted_at.is_(None)
        fr = StoryGeneration.finish_reason
        # `stop` = éxito; conocido-distinto-de-stop = fallo; NULL = desconocido
        # (p.ej. streaming, donde no se reporta finish_reason).
        # Comparación case-insensitive: OpenAI reporta "stop", Gemini "STOP"
        # (`_gemini_finish_reason_name` devuelve el `.name` del enum del SDK).
        # Sin normalizar, las generaciones OK de Gemini caían como fallos (100%).
        fr_lower = func.lower(fr)
        stop_f = fr_lower == "stop"
        failed_f = and_(fr.isnot(None), fr_lower != "stop")
        unknown_f = fr.is_(None)

        def _summary(total: int, stop: int, failed: int, unknown: int) -> dict[str, Any]:
            return {
                "total": total,
                "stop": stop,
                "failed": failed,
                "unknown": unknown,
                "rate": (failed / total) if total else 0.0,
            }

        by_model_rows = db.execute(
            select(
                func.coalesce(StoryGeneration.generation_model, "(sin modelo)").label("model"),
                func.count(StoryGeneration.id).label("total"),
                func.count(StoryGeneration.id).filter(stop_f).label("stop"),
                func.count(StoryGeneration.id).filter(failed_f).label("failed"),
                func.count(StoryGeneration.id).filter(unknown_f).label("unknown"),
            )
            .where(alive)
            .group_by("model")
            .order_by(func.count(StoryGeneration.id).desc())
        ).all()

        by_model = [
            {"model": r.model, **_summary(int(r.total), int(r.stop), int(r.failed), int(r.unknown))}
            for r in by_model_rows
        ]
        # Global = suma de los por-modelo (sin query extra de conteo global).
        return {
            **_summary(
                sum(m["total"] for m in by_model),
                sum(m["stop"] for m in by_model),
                sum(m["failed"] for m in by_model),
                sum(m["unknown"] for m in by_model),
            ),
            "by_model": by_model,
        }

    def latency(self, db: Session) -> dict[str, Any]:
        lat_text = StoryGeneration.llm_response_json["latency_generation_ms"].astext
        lat_num = cast(lat_text, Float)
        present = and_(
            StoryGeneration.deleted_at.is_(None),
            StoryGeneration.llm_response_json.has_key("latency_generation_ms"),
            lat_text.op("~")(_NUMERIC_RE),
        )

        by_model_rows = db.execute(
            select(
                func.coalesce(StoryGeneration.generation_model, "(sin modelo)").label("model"),
                func.percentile_cont(0.5).within_group(lat_num.asc()).label("p50"),
                func.percentile_cont(0.95).within_group(lat_num.asc()).label("p95"),
                func.count().label("n"),
            )
            .where(present)
            .group_by("model")
            .order_by(func.count().desc())
        ).all()

        overall_row = db.execute(
            select(
                func.percentile_cont(0.5).within_group(lat_num.asc()).label("p50"),
                func.percentile_cont(0.95).within_group(lat_num.asc()).label("p95"),
                func.count().label("n"),
            ).where(present)
        ).one()

        def _ms(v: Any) -> float | None:
            return round(float(v), 1) if v is not None else None

        return {
            "by_model": [
                {"model": r.model, "p50_ms": _ms(r.p50), "p95_ms": _ms(r.p95), "n": int(r.n)} for r in by_model_rows
            ],
            "overall": (
                {"p50_ms": _ms(overall_row.p50), "p95_ms": _ms(overall_row.p95), "n": int(overall_row.n)}
                if overall_row.n
                else None
            ),
        }

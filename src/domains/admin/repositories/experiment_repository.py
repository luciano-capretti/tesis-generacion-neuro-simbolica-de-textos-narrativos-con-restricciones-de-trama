"""Métricas del experimento (núcleo de la tesis) para el panel admin.

- `win_rate()`: con qué frecuencia gana cada modo el par head-to-head, por
  `pair_type`. Ganador = lado con mayor promedio humano de las 5 dimensiones;
  empate si la diferencia es menor a `WIN_MARGIN`.
- `dimension_averages(by=...)`: promedio de cada dimensión por modo, por método
  de generación (`generation_method`) o por estrategia de interleaving
  (`interleaving_strategy`).

Sólo consideran pares **evaluados** (los joins a `pair_dimension_scores`
restringen naturalmente a pares con evaluación humana). Las tablas de pairing
no tienen soft-delete, así que no se filtra `deleted_at` ahí.
"""

from __future__ import annotations

import uuid
from typing import Any, Literal

from sqlalchemy import Float, cast, func, select
from sqlalchemy.orm import Session

from src.core.db.enums import PairSide
from src.core.db.models import (
    PairDimensionScore,
    PairEvaluation,
    StoryGeneration,
    StoryGenerationPrompt,
    StoryPair,
)
from src.domains.evaluation.judge_dimensions import DIMENSIONS

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · métricas del experimento (win-rate, dimensiones)
# ──────────────────────────────────────────────────────────────────────────────

# Margen mínimo de diferencia de promedio para declarar ganador (decisión del
# spec). Diferencias menores cuentan como empate.
WIN_MARGIN = 0.5

# Mantener en sync con el type `DimensionBy` del front (frontend/src/api/queries/admin.ts).
DimensionBy = Literal["mode", "method", "strategy", "model"]


def _avg(scores: list[int]) -> float | None:
    return sum(scores) / len(scores) if scores else None


class AdminExperimentRepository:
    def win_rate(self, db: Session) -> dict[str, Any]:
        """Win-rate head-to-head por `pair_type`.

        Devuelve, por cada `pair_type`, cuántas veces ganó cada modo + empates +
        total. El ganador se resuelve en Python (el mapeo lado→modo depende de
        la aleatorización A/B de cada par, más claro fuera del SQL)."""
        rows = db.execute(
            select(
                StoryPair.id.label("pair_id"),
                StoryPair.pair_type,
                StoryPair.a_mode,
                StoryPair.b_mode,
                PairDimensionScore.side,
                func.avg(cast(PairDimensionScore.score, Float)).label("avg"),
            )
            .join(PairEvaluation, PairEvaluation.id == PairDimensionScore.pair_evaluation_id)
            .join(StoryPair, StoryPair.id == PairEvaluation.pair_id)
            .group_by(
                StoryPair.id,
                StoryPair.pair_type,
                StoryPair.a_mode,
                StoryPair.b_mode,
                PairDimensionScore.side,
            )
        ).all()

        # Reagrupar por par: {pair_id: {"pair_type", "a_mode", "b_mode", "A": avg, "B": avg}}
        pairs: dict[uuid.UUID, dict[str, Any]] = {}
        for r in rows:
            entry = pairs.setdefault(
                r.pair_id,
                {"pair_type": r.pair_type, "a_mode": r.a_mode, "b_mode": r.b_mode},
            )
            entry[r.side.value] = float(r.avg) if r.avg is not None else None

        # Acumular wins/ties por pair_type. `wins` arranca con ambos modos del
        # pair_type en 0 (derivados del literal "0v3" → ["0","3"]) para que un
        # modo que nunca ganó aparezca igual con 0.
        acc: dict[str, dict[str, Any]] = {}
        for entry in pairs.values():
            pt = str(entry["pair_type"])
            modes = pt.split("v")
            bucket = acc.setdefault(pt, {"wins": dict.fromkeys(modes, 0), "ties": 0, "total": 0})
            avg_a = entry.get("A")
            avg_b = entry.get("B")
            if avg_a is None or avg_b is None:
                continue  # par incompleto (falta un lado) — no cuenta
            bucket["total"] += 1
            if abs(avg_a - avg_b) < WIN_MARGIN:
                bucket["ties"] += 1
            elif avg_a > avg_b:
                bucket["wins"][entry["a_mode"]] = bucket["wins"].get(entry["a_mode"], 0) + 1
            else:
                bucket["wins"][entry["b_mode"]] = bucket["wins"].get(entry["b_mode"], 0) + 1

        by_pair_type = [
            {
                "pair_type": pt,
                "modes": pt.split("v"),
                "wins": bucket["wins"],
                "ties": bucket["ties"],
                "total": bucket["total"],
            }
            for pt, bucket in sorted(acc.items())
        ]
        return {"by_pair_type": by_pair_type, "win_margin": WIN_MARGIN}

    def dimension_averages(self, db: Session, *, by: DimensionBy) -> dict[str, Any]:
        """Promedio de cada dimensión agrupado por modo / método / estrategia / modelo.

        `by="mode"` usa el modo real del lado (`a_mode`/`b_mode`). `by="method"`
        y `by="strategy"` leen `generation_method` / `interleaving_strategy` de
        la satélite `story_generation_prompts` (sólo cubren generaciones con esa
        fila — las previas a esa feature no entran; se reporta el `n`). `by="model"`
        agrupa por `generation_model` del cuento (GPT vs Gemini); los NULL caen en
        "(sin modelo)"."""
        rows = db.execute(
            select(
                PairDimensionScore.side,
                PairDimensionScore.dimension,
                PairDimensionScore.score,
                StoryPair.a_mode,
                StoryPair.b_mode,
                StoryPair.story_a_id,
                StoryPair.story_b_id,
            )
            .join(PairEvaluation, PairEvaluation.id == PairDimensionScore.pair_evaluation_id)
            .join(StoryPair, StoryPair.id == PairEvaluation.pair_id)
        ).all()

        # Prefetch del método/estrategia por story_generation_id (solo si hace falta).
        method_by_story: dict[uuid.UUID, dict[str, str | None]] = {}
        if by in ("method", "strategy"):
            story_ids = {sid for r in rows for sid in (r.story_a_id, r.story_b_id) if sid is not None}
            if story_ids:
                prompt_rows = db.execute(
                    select(
                        StoryGenerationPrompt.story_generation_id,
                        StoryGenerationPrompt.generation_method,
                        StoryGenerationPrompt.interleaving_strategy,
                    ).where(StoryGenerationPrompt.story_generation_id.in_(story_ids))
                ).all()
                for pr in prompt_rows:
                    method_by_story[pr.story_generation_id] = {
                        "method": pr.generation_method,
                        "strategy": pr.interleaving_strategy,
                    }

        # Prefetch del modelo generador por story_generation_id (solo si by="model").
        model_by_story: dict[uuid.UUID, str | None] = {}
        if by == "model":
            story_ids = {sid for r in rows for sid in (r.story_a_id, r.story_b_id) if sid is not None}
            if story_ids:
                model_rows = db.execute(
                    select(StoryGeneration.id, StoryGeneration.generation_model).where(
                        StoryGeneration.id.in_(story_ids)
                    )
                ).all()
                for mr in model_rows:
                    model_by_story[mr.id] = mr.generation_model

        def _key_for(row: Any) -> str | None:
            is_a = row.side == PairSide.A
            if by == "mode":
                mode_val: str | None = row.a_mode if is_a else row.b_mode
                return mode_val
            story_id = row.story_a_id if is_a else row.story_b_id
            if story_id is None:
                return None
            if by == "model":
                # NULL → "(sin modelo)" para no perder esos cuentos del agrupado.
                return model_by_story.get(story_id) or "(sin modelo)"
            info = method_by_story.get(story_id)
            return info.get(by) if info else None

        # buckets[key][dimension] = list[score]; stories[key] = set(story_id)
        buckets: dict[str, dict[str, list[int]]] = {}
        stories: dict[str, set[uuid.UUID | None]] = {}
        for r in rows:
            key = _key_for(r)
            if key is None:
                continue  # sin método/estrategia (fila pre-satélite) → fuera
            buckets.setdefault(key, {}).setdefault(r.dimension.value, []).append(r.score)
            story_id = r.story_a_id if r.side == PairSide.A else r.story_b_id
            stories.setdefault(key, set()).add(story_id)

        result_rows = [
            {
                "key": key,
                "dimensions": {dim: _avg(by_dim.get(dim, [])) for dim in DIMENSIONS},
                "n": len(stories.get(key, set())),
            }
            for key, by_dim in sorted(buckets.items())
        ]
        return {"by": by, "dimensions": list(DIMENSIONS), "rows": result_rows}

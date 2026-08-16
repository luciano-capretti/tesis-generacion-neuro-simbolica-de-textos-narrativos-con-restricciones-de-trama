"""Payloads de features y juez para persistir en DB (sin I/O a disco).

Extrae features del cuento y arma el `judge_payload`, que el caller persiste en
`story_features` / `judge_evaluations`. No escribe archivos ni maneja paths.
"""

from __future__ import annotations

import logging
from typing import Any

from src.core.db.enums import StorySource
from src.story_engine.analysis.feature_extraction import extract_features_for_story

# ──────────────────────────────────────────────────────────────────────────────
# DB PAYLOADS · features + judge payload (sin I/O a disco)
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)


def build_db_payloads(
    *,
    run_id: str,
    display_title: str,
    story_text: str,
    mode_id: str,
    generation_model: str,
    judge_model: str,
    generation_client: Any,
    judge_evaluation: dict[str, Any] | None,
    multi_eval_payload: dict[str, Any] | None,
) -> dict[str, Any]:
    """Devuelve `{features_payload, judge_payload}` para persistir en DB.

    La extracción de features es best-effort (si falla, se loguea y se devuelve
    None, igual que el comportamiento previo): no debe tumbar la generación.
    """
    features_payload: dict[str, Any] | None = None
    try:
        story_for_features = {
            "id": run_id,
            "title": display_title,
            "author": "Generado (app)",
            "text": story_text,
        }
        features_payload = extract_features_for_story(story_for_features, generation_client, delay=0.0)
    except Exception as exc:
        logger.warning("No se pudieron extraer features de la corrida %s: %s", run_id, exc)

    judge_payload: dict[str, Any] | None = None
    if judge_evaluation is not None:
        judge_payload = {
            "run_id": run_id,
            "source": StorySource.REQUERIMIENTO.value,
            "mode": mode_id,
            "generation_model": generation_model,
            "judge_model": judge_model,
            "evaluation": judge_evaluation,
        }
    elif multi_eval_payload is not None:
        judge_payload = multi_eval_payload

    return {"features_payload": features_payload, "judge_payload": judge_payload}

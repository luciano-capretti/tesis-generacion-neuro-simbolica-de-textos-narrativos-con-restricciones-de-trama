"""Refinamiento de un fragmento del cuento vía LLM (mismo modelo de la generación si es posible)."""

from __future__ import annotations

import logging

from fastapi import HTTPException

from src.llm import get_client
from src.llm.models import DEFAULT_GENERATION_MODEL, MODELS

# ──────────────────────────────────────────────────────────────────────────────
# SERVICE · refinamiento de un fragmento del cuento (LLM)
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)


def _provider_for_model(model_name: str) -> str | None:
    for entry in MODELS:
        if entry.get("model") == model_name:
            return str(entry.get("provider") or "")
    return None


def refine_story_span(
    *,
    full_text: str,
    start: int,
    end: int,
    instructions: str,
    preferred_model: str | None,
    mode_id: str | None,
) -> tuple[str, str]:
    n = len(full_text)
    if start < 0 or end > n or start >= end:
        raise HTTPException(status_code=400, detail="Rango de texto inválido")

    span = full_text[start:end]
    if not span.strip():
        raise HTTPException(status_code=400, detail="El fragmento seleccionado está vacío")

    model = (preferred_model or "").strip()
    if not model:
        model = DEFAULT_GENERATION_MODEL
    mid = (mode_id or "").strip()
    if mid in ("3", "4") and _provider_for_model(model) != "openai":
        model = DEFAULT_GENERATION_MODEL

    system = (
        "Sos editor/a literario/a. Te pasan un cuento completo, un fragmento exacto a reemplazar "
        "e instrucciones del lector. Debés escribir SOLO el texto nuevo que sustituye a ese fragmento, "
        "sin comillas ni títulos ni explicación. Mantené voz, tiempo verbal y registro coherentes con el resto del cuento."
    )
    user_msg = (
        f"CUENTO COMPLETO ({len(full_text)} caracteres):\n{full_text}\n\n"
        f"FRAGMENTO ACTUAL (posiciones {start}..{end}):\n{span}\n\n"
        f"INSTRUCCIONES:\n{instructions.strip()}\n\n"
        "Respondé únicamente con el texto sustituto del fragmento."
    )

    try:
        client = get_client(model)
        out = client.generate(
            user_msg,
            system_prompt=system,
            temperature=0.55,
            max_tokens=2048,
            stream=False,
        )
    except RuntimeError as e:
        logger.warning("Refinamiento LLM config: %s", e)
        raise HTTPException(
            status_code=503,
            detail="No se pudo contactar al modelo. Revisá las variables de API en el servidor.",
        ) from e
    except Exception as e:  # noqa: BLE001 — catch-all para mapear a 502; el detalle va al log
        logger.exception("Error refinando fragmento: %s", e)
        raise HTTPException(
            status_code=502,
            detail=f"El modelo no pudo completar el refinamiento: {e}",
        ) from e

    replacement = (out or "").strip()
    if not replacement:
        raise HTTPException(status_code=502, detail="El modelo devolvió una respuesta vacía")
    return replacement, model

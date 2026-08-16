"""Helpers de propósito general usados por varios submódulos del package.

Funciones puras (sin estado, sin IO). Si alguno empieza a crecer en
responsabilidades específicas se mueve al submódulo que lo dueña.
"""

from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any, TypedDict

from src.llm.models import MODELS
from src.story_engine.schemas import StoryRequest

# ──────────────────────────────────────────────────────────────────────────────
# HELPERS · funciones puras del package story
# ──────────────────────────────────────────────────────────────────────────────


class TokenInfo(TypedDict):
    """Tokens + finish_reason del LLM extraidos para persistir en
    `story_generations`. Las 4 columnas son nullable (no inventamos data
    cuando el LLM no la devuelve)."""

    prompt_tokens: int | None
    completion_tokens: int | None
    total_tokens: int | None
    finish_reason: str | None


def _slugify_segment(label: str, max_len: int = 56) -> str:
    s = label.strip().lower()
    s = re.sub(r"\s+", "-", s)
    s = re.sub(r"[^a-z0-9\-áéíóúñü]+", "", s, flags=re.IGNORECASE)
    s = re.sub(r"-+", "-", s).strip("-")
    return s[:max_len] if s else "cuento"


def build_run_id(story_title: str | None, plot: str, suffix: str | None = None) -> str:
    ts = datetime.now().strftime("%Y%m%d-%H%M%S")
    raw = (story_title or "").strip() or plot.strip()[:56]
    slug = _slugify_segment(raw, max_len=72)
    parts = [ts, slug]
    if suffix:
        parts.append(suffix)
    rid = "-".join(parts)
    return rid[:200]


def build_display_title(request: StoryRequest, run_id: str) -> str:
    t = (request.story_title or "").strip()
    return t if t else run_id


def provider_for_model(model_name: str) -> str | None:
    for entry in MODELS:
        if entry.get("model") == model_name:
            return entry.get("provider")
    return None


def safe_json_dict(data: Any) -> dict[str, Any]:
    out: dict[str, Any] = json.loads(json.dumps(data, default=str, ensure_ascii=False))
    return out


def extract_token_info(response: dict[str, Any]) -> TokenInfo:
    """Extrae tokens + finish_reason del response del LLM.

    Tolera los 2 shapes que producimos hoy:
    - single-candidate: `response.llm_completion.{prompt_tokens, ...}`
      (modes 0..3 + flow `/requerimiento`).
    - multi-candidate: `response.llm_generation.usage.{...}` +
      `response.llm_generation.finish_reason` (mode 4 + flow public pairs).

    Devuelve un dict listo para `**kwargs` en `StoryRepository.add_generation`.
    Valores ausentes quedan en `None` para que las columnas persistan NULL
    (no inventamos data).
    """

    def _as_int(value: Any) -> int | None:
        try:
            return int(value)
        except (TypeError, ValueError):
            return None

    completion = response.get("llm_completion") if isinstance(response.get("llm_completion"), dict) else None
    generation = response.get("llm_generation") if isinstance(response.get("llm_generation"), dict) else None
    usage = (
        generation.get("usage") if isinstance(generation, dict) and isinstance(generation.get("usage"), dict) else None
    )

    source = completion or usage or {}
    finish_reason: Any
    if completion is not None:
        finish_reason = completion.get("finish_reason")
    elif generation is not None:
        finish_reason = generation.get("finish_reason")
    else:
        finish_reason = None

    return TokenInfo(
        prompt_tokens=_as_int(source.get("prompt_tokens")),
        completion_tokens=_as_int(source.get("completion_tokens")),
        total_tokens=_as_int(source.get("total_tokens")),
        finish_reason=(str(finish_reason).strip() or None) if finish_reason else None,
    )


def pop_generation_artifacts(capture: dict[str, Any] | None) -> dict[str, Any] | None:
    """Saca del capture dict del LLM los artefactos pesados que van a la tabla
    satélite `story_generation_prompts`: el prompt ensamblado (`system_prompt` +
    `user_prompt`) y la respuesta cruda del SDK (`raw`).

    Muta `capture` (pop in-place) a propósito: así estos blobs NO terminan
    además en `story_generations.llm_response_json` (que tiene que quedar
    liviano con solo finish_reason + usage). Devuelve `None` si no hay nada que
    persistir (p. ej. modo 2 o paths que no pasan por el builder estándar).
    """
    if not capture:
        return None
    system_prompt = capture.pop("system_prompt", None)
    user_prompt = capture.pop("user_prompt", None)
    llm_raw_response = capture.pop("raw", None)
    # Modo 2: artefactos de la 1ª llamada (planificación). Se popean siempre para que
    # no se cuelen en `llm_response_json`; quedan None en los modos de una sola llamada.
    planning_system_prompt = capture.pop("planning_system_prompt", None)
    planning_user_prompt = capture.pop("planning_user_prompt", None)
    planning_llm_raw_response = capture.pop("planning_raw", None)
    if all(
        v is None
        for v in (
            system_prompt,
            user_prompt,
            llm_raw_response,
            planning_system_prompt,
            planning_user_prompt,
            planning_llm_raw_response,
        )
    ):
        return None
    return {
        "system_prompt": system_prompt,
        "user_prompt": user_prompt,
        "llm_raw_response": llm_raw_response,
        "planning_system_prompt": planning_system_prompt,
        "planning_user_prompt": planning_user_prompt,
        "planning_llm_raw_response": planning_llm_raw_response,
    }


def editor_json_from_plain(story_text: str) -> dict[str, Any]:
    paragraphs: list[dict[str, Any]] = []
    for i, line in enumerate(story_text.split("\n")):
        paragraphs.append(
            {
                "id": f"p-{i}",
                "text": line,
            }
        )
    return {"schemaVersion": 1, "paragraphs": paragraphs}


def comparison_candidate_payload(
    candidate_id: int,
    interleaving_strategy: str,
    story_text: str,
    plot_schema: Any,
    evaluation: dict[str, Any],
    latency_generation_ms: int | None = None,
    latency_judge_ms: int | None = None,
    llm_completion: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "candidate_id": candidate_id,
        "interleaving_strategy": interleaving_strategy,
        "story": story_text,
        "plot_schema": plot_schema,
        "evaluation": evaluation,
        "latency_generation_ms": latency_generation_ms,
        "latency_judge_ms": latency_judge_ms,
        # finish_reason + tokens del candidato (Fix 4 de Paso 2.5).
        "llm_completion": llm_completion,
    }


# Bump cuando cambien las claves de `comparison_payload` para que análisis
# offline (CSVs, scripts) puedan ramificar por versión.
COMPARISON_PAYLOAD_SCHEMA_VERSION = 1

"""Modo 2: pipeline neuro-simbólico de dos llamadas al LLM.

1. Planificación: el LLM construye un Plot Schema integrando/ordenando los plot
   spans de los AOIs seleccionados (`build_planning_prompt` + parse/validación).
   Ante un schema inválido: 1 reintento, luego fallback determinístico
   (`create_plot_schema`, estrategia `sequential`) para que la corrida nunca falle.
2. Realización: el LLM redacta el cuento a partir de ese schema vía
   `build_story_prompt` (scaffolding compartido por los 5 modos). La asignación de
   personajes a roles la hace internamente el LLM (igual que el Modo 0).

Ambas llamadas se capturan en `llm_completion_out`: la realización con las claves
estándar (`system_prompt`/`user_prompt`/`raw`), la planificación con `planning_*`.
"""

import json
import logging
from typing import Any

from pydantic import ValidationError

from src.story_engine.aois.planning_prompt import build_planning_prompt, extract_plot_schema_json
from src.story_engine.aois.prompt_components import (
    StoryStructure,
    build_characters_section,
    build_story_prompt,
    resolve_max_tokens,
)
from src.story_engine.aois.registry import list_of_aoi
from src.story_engine.aois.schema_generator import create_plot_schema
from src.story_engine.aois.schemas import AxisOfInterest, PlotSchema
from src.story_engine.schemas import StoryRequest

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────────────────────────────────────
# MODE 2 · pipeline de dos llamadas (planificación → realización)
# ──────────────────────────────────────────────────────────────────────────────

_AOI_BY_NAME: dict[str, AxisOfInterest] = {aoi.name: aoi for aoi in list_of_aoi}

# Reintentos de la llamada de planificación antes de caer al fallback determinístico.
_PLANNING_ATTEMPTS = 2


def _default_aoi_names() -> list[str]:
    names = [aoi.name for aoi in list_of_aoi]
    if len(names) >= 2:
        return names[:2]
    return names[:1] if names else []


def _resolve_aois(names: list[str]) -> list[AxisOfInterest]:
    """Resuelve nombres → AxisOfInterest contra el registry, descartando los que
    no existen (la validación de 'al menos uno válido' la hace el caller)."""
    return [_AOI_BY_NAME[name] for name in names if name in _AOI_BY_NAME]


def _schema_description(data: StoryRequest) -> str:
    parts = [f"Trama: {data.plot}"]
    if data.genre:
        parts.append(f"Género: {data.genre}")
    if data.arc:
        parts.append(f"Arco: {data.arc}")
    if data.experiment_id:
        parts.append(f"Experimento: {data.experiment_id}")
    return " | ".join(parts)


def _validate_planned_schema(raw: dict[str, Any], allowed_aois: set[str]) -> PlotSchema:
    """Valida el dict del LLM como PlotSchema y chequea que tenga spans y que cada
    `axis_of_interest` pertenezca a los AOIs seleccionados (anti-alucinación)."""
    schema = PlotSchema.model_validate(raw)
    if not schema.plots_span:
        raise ValueError("El PlotSchema planificado no tiene plot spans")
    unknown = sorted({span.axis_of_interest for span in schema.plots_span} - allowed_aois)
    if unknown:
        raise ValueError(f"El PlotSchema referencia AOIs no seleccionados: {unknown}")
    return schema


def _plan_schema(
    data: StoryRequest,
    client: Any,
    aoi_names: list[str],
    characters_section: str,
    *,
    temperature: float,
    max_tokens: int | None,
) -> tuple[PlotSchema, dict[str, Any]]:
    """Etapa 1 — el LLM arma el PlotSchema. 1 reintento; luego fallback determinístico.

    Devuelve `(schema, planning_capture)`, donde `planning_capture` trae el prompt
    de planificación (`planning_system_prompt`/`planning_user_prompt`) y la respuesta
    cruda del SDK de la última llamada (`planning_raw`), para auditar la 1ª llamada.
    """
    aois = _resolve_aois(aoi_names)
    allowed = {aoi.name for aoi in aois}
    system_prompt, user_prompt = build_planning_prompt(
        plot=data.plot,
        genre=data.genre,
        arc=data.arc,
        aois=aois,
        characters_section=characters_section,
    )
    capture: dict[str, Any] = {
        "planning_system_prompt": system_prompt,
        "planning_user_prompt": user_prompt,
        "planning_raw": None,
    }

    last_error: Exception | None = None
    for attempt in range(_PLANNING_ATTEMPTS):
        comp = client.generate_completion(
            user_prompt,
            system_prompt=system_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        capture["planning_raw"] = comp.get("raw")
        try:
            raw = extract_plot_schema_json(comp.get("text") or "")
            schema = _validate_planned_schema(raw, allowed)
            return schema, capture
        except (ValueError, ValidationError) as exc:
            last_error = exc
            logger.warning(
                "Plot Schema planificado inválido (intento %d/%d)",
                attempt + 1,
                _PLANNING_ATTEMPTS,
                extra={"error": str(exc)},
            )

    # Fallback determinístico: el interleaving simbólico garantiza un schema válido,
    # así una planificación fallida no tumba la corrida (la tesis acepta que el LLM
    # pueda producir un schema inválido — acá la red de seguridad lo cubre).
    # El fallback honra `plot_schema_strategy` si vino (su único uso en modo 2). La
    # estrategia 'llm' no aplica acá: el fallback debe ser determinístico → sequential.
    fallback_strategy = (data.plot_schema_strategy or "sequential").strip().lower()
    if fallback_strategy == "llm":
        fallback_strategy = "sequential"
    logger.warning(
        "Planificación LLM falló tras los reintentos; usando fallback determinístico (%s)",
        fallback_strategy,
        extra={"error": str(last_error) if last_error else None, "aois": [aoi.name for aoi in aois]},
    )
    schema = create_plot_schema(
        "Story",
        [aoi.name for aoi in aois],
        strategy=fallback_strategy,
        description=_schema_description(data),
    )
    return schema, capture


def generate_story_mode2(
    data: StoryRequest,
    client: Any,
    *,
    temperature: float = 0.7,
    max_tokens: int | None = None,
    llm_completion_out: dict[str, Any] | None = None,
) -> tuple[str, dict[str, Any]]:
    """Genera un cuento con el flujo Modo 2 (planificación + realización).

    Devuelve `(story_text, plot_schema_dict)` — la tupla que el service persiste
    como `plot_schema_json`. Captura ambas llamadas en `llm_completion_out`.
    """
    aoi_names = data.plot_schema_aois if data.plot_schema_aois else _default_aoi_names()
    if not _resolve_aois(aoi_names):
        raise RuntimeError(
            "Modo 2 requiere al menos un Axis of Interest válido. "
            "Seleccioná AOIs en el formulario o configurá los Axis of Interest."
        )

    characters = data.characters if data.characters else ["Protagonista"]
    characters_section = build_characters_section(
        names=characters,
        descriptions=data.character_descriptions,
        attributes=data.character_attributes,
    )
    resolved_max_tokens = resolve_max_tokens(max_tokens)

    # ── Etapa 1: planificación ──
    schema, planning_capture = _plan_schema(
        data,
        client,
        aoi_names,
        characters_section,
        temperature=temperature,
        max_tokens=resolved_max_tokens,
    )

    # ── Etapa 2: realización ──
    schema_json = json.dumps(schema.model_dump(), indent=2, ensure_ascii=False)
    structure = StoryStructure(kind="plot_schema", content=schema_json)
    system_prompt, prompt = build_story_prompt(
        plot=data.plot,
        genre=data.genre,
        arc=data.arc,
        characters_section=characters_section,
        structure=structure,
        source=data.source,
    )
    comp = client.generate_completion(
        prompt,
        system_prompt=system_prompt,
        temperature=temperature,
        max_tokens=resolved_max_tokens,
    )

    if llm_completion_out is not None:
        llm_completion_out.clear()
        llm_completion_out.update(comp)
        # Artefactos de la realización (mismo contrato que _record_prompt_artifacts).
        llm_completion_out["system_prompt"] = system_prompt
        llm_completion_out["user_prompt"] = prompt
        # Artefactos de la planificación (1ª llamada) → columnas planning_* del satélite.
        llm_completion_out["planning_system_prompt"] = planning_capture["planning_system_prompt"]
        llm_completion_out["planning_user_prompt"] = planning_capture["planning_user_prompt"]
        llm_completion_out["planning_raw"] = planning_capture["planning_raw"]

    return comp.get("text") or "", schema.model_dump()

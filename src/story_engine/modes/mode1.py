import json

from src.llm import get_client, get_models
from src.story_engine.aois.character_assigner import assign_character_names
from src.story_engine.aois.prompt_components import (
    StoryStructure,
    build_characters_section,
    build_story_prompt,
)
from src.story_engine.aois.prompts import template_prompt_generar_axis_of_interest
from src.story_engine.aois.registry import list_of_aoi
from src.story_engine.aois.schema_generator import create_plot_schema
from src.story_engine.schemas import StoryRequest

# ──────────────────────────────────────────────────────────────────────────────
# MODE 1 · esquema narrativo asistido (Plot Schema)
# ──────────────────────────────────────────────────────────────────────────────


def create_prompt_mode1(data: StoryRequest) -> tuple[str, str]:
    aoi_list = data.plot_schema_aois or get_bests_aoi(data)
    strategy = data.plot_schema_strategy or "sequential"
    schema_description = _build_schema_description(data)
    schema_name = f"Historia con {', '.join(aoi_list)}" if aoi_list else "Historia"
    plot_schema = create_plot_schema(schema_name, aoi_list, strategy, schema_description)
    if data.characters:
        plot_schema = assign_character_names(plot_schema, data.characters, allow_reuse=True)
    plot_schema_json = json.dumps(plot_schema.model_dump(), indent=2, ensure_ascii=False)

    characters_section = build_characters_section(
        names=data.characters,
        descriptions=data.character_descriptions,
        attributes=data.character_attributes,
    )
    return build_story_prompt(
        plot=data.plot,
        genre=data.genre,
        arc=data.arc,
        characters_section=characters_section,
        structure=StoryStructure(kind="plot_schema", content=plot_schema_json),
        source=data.source,
    )


def get_bests_aoi(data: StoryRequest) -> list[str]:
    available_names = [aoi.name for aoi in list_of_aoi]
    if not available_names:
        return []

    prompt = template_prompt_generar_axis_of_interest.replace(
        "{data}", json.dumps(_build_story_payload(data), ensure_ascii=False)
    ).replace(
        "{axis_of_interest}",
        json.dumps([aoi.model_dump() for aoi in list_of_aoi], indent=2, ensure_ascii=False),
    )

    model_name = _resolve_model_name(data.model)
    client = get_client(model_name)
    try:
        response = client.generate(prompt)
    except Exception:
        return available_names[:2]

    names = _parse_aoi_response(response, available_names)
    return names or available_names[:2]


def _resolve_model_name(model_name: str | None) -> str:
    available = get_models()
    if model_name and model_name in available:
        return model_name
    return available[0]


def _build_story_payload(data: StoryRequest) -> dict:
    payload = {"plot": data.plot}
    if data.genre:
        payload["genre"] = data.genre
    if data.arc:
        payload["arc"] = data.arc
    if data.characters:
        payload["characters"] = data.characters
    if data.experiment_id:
        payload["experiment_id"] = data.experiment_id
    return payload


def _build_schema_description(data: StoryRequest) -> str:
    parts = [f"Trama: {data.plot}"]
    if data.genre:
        parts.append(f"Género: {data.genre}")
    if data.arc:
        parts.append(f"Arco narrativo: {data.arc}")
    if data.experiment_id:
        parts.append(f"Experimento: {data.experiment_id}")
    return " | ".join(parts)


def _parse_aoi_response(response: str, available_names: list[str]) -> list[str]:
    response = (response or "").strip()
    if not response:
        return []

    available_map = {name.lower(): name for name in available_names}
    candidates: list[str] = []

    try:
        parsed = json.loads(response)
        if isinstance(parsed, dict):
            for key in ("aoi_names", "aois", "axis_of_interest"):
                value = parsed.get(key)
                if isinstance(value, list):
                    parsed = value
                    break
        if isinstance(parsed, list):
            candidates = [str(item) for item in parsed]
    except json.JSONDecodeError:
        pass

    if not candidates:
        cleaned = response.replace("[", " ").replace("]", " ").replace("'", " ").replace('"', " ")
        for line in cleaned.splitlines():
            for token in line.split(","):
                token = token.strip()
                if token.startswith(("-", "*")):
                    token = token[1:].strip()
                if token:
                    candidates.append(token)

    normalized = _normalize_candidates(candidates, available_map)
    if normalized:
        return normalized

    lowered = response.lower()
    positions = []
    for name in available_names:
        idx = lowered.find(name.lower())
        if idx != -1:
            positions.append((idx, name))
    if positions:
        positions.sort()
        ordered = [name for _, name in positions]
        return _dedupe_keep_order(ordered)

    return []


def _normalize_candidates(candidates: list[str], available_map: dict[str, str]) -> list[str]:
    names: list[str] = []
    for candidate in candidates:
        cleaned = candidate.strip()
        if ":" in cleaned:
            cleaned = cleaned.split(":")[-1].strip()
        cleaned = cleaned.strip("-").strip("*").strip()
        if not cleaned:
            continue
        key = cleaned.lower()
        if key in available_map:
            name = available_map[key]
            if name not in names:
                names.append(name)
    return names


def _dedupe_keep_order(names: list[str]) -> list[str]:
    seen = set()
    output: list[str] = []
    for name in names:
        if name in seen:
            continue
        seen.add(name)
        output.append(name)
    return output

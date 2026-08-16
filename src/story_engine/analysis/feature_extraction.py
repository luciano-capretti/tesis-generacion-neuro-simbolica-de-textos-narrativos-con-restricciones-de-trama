"""Extracción de features narrativas del texto del cuento (CLI + API).

Espera un client que implemente `.generate(prompt, system_prompt=None, temperature=...)`.
"""

from __future__ import annotations

import json
import re
import time
from typing import Any

from src.story_engine.aois.registry import list_of_aoi

# ──────────────────────────────────────────────────────────────────────────────
# EXTRACCIÓN · features narrativas (CLI + API)
# ──────────────────────────────────────────────────────────────────────────────

ALL_AOI_NAMES = [aoi.name for aoi in list_of_aoi]

PROMPT_GENERAL_FEATURES = """\
Sos un experto en narratología y análisis literario. A continuación se presenta
un cuento. Tu tarea es analizar sus características narrativas y devolver un
objeto JSON con los siguientes campos:

- "genre": string con el género principal del cuento. Valores posibles (no
  exclusivos): "cuento_moral", "cuento_de_hadas", "horror_gotico",
  "realismo_magico", "memoria_autobiografica", "thriller", "fabula",
  "cuento_fantástico", u otro género si corresponde.
- "setting": string describiendo el escenario espacio-temporal del cuento
  (máximo 2 oraciones).
- "characters": lista de strings describiendo los personajes con su rol
  narrativo. Ejemplo: ["protagonista: usurero anciano", "antagonista: la
  codicia personificada"].
- "themes": lista de strings con los temas centrales del cuento.
- "tone": string describiendo el tono emocional dominante (e.g., "oscuro y
  moralista", "filosófico y melancólico", "humorístico", "ominoso").
- "narrative_style": string describiendo la voz y estilo narrativo (e.g.,
  "narrador omnisciente en tercera persona", "narrador en primera persona",
  "epistolar").
- "plot_summary": string con un resumen del arco narrativo completo en 3-4
  oraciones. Debe cubrir inicio, conflicto central y desenlace.

IMPORTANTE: Devuelve ÚNICAMENTE el objeto JSON, sin texto adicional, sin
bloques de código markdown, sin explicaciones.

Cuento:
\"\"\"
{story_text}
\"\"\"
"""

PROMPT_AOI_DETECTION = """\
Sos un experto en narrativa. Estás trabajando en un proyecto de escritura de cuentos
siguiendo un método neuro-simbólico basado en "Axis of Interest" (AOIs).

Los AOIs disponibles en el sistema son los siguientes (nombre - descripción):
{aoi_list}

Dado el siguiente cuento, identifica qué AOIs están presentes o son relevantes
para representar su estructura narrativa. Selecciona entre 1 y 3 AOIs que mejor
capturen la trama.

IMPORTANTE: Devuelve ÚNICAMENTE una lista JSON de strings con los nombres
exactos de los AOIs seleccionados (tal como aparecen arriba), sin texto
adicional, sin bloques de código markdown.

Ejemplo de respuesta válida: ["CONFLICT", "RAGS 2 RICHES"]

Cuento:
\"\"\"
{story_text}
\"\"\"
"""


def _build_aoi_list_str() -> str:
    lines = []
    for aoi in list_of_aoi:
        lines.append(f"- {aoi.name}: {aoi.description}")
    return "\n".join(lines)


def _extract_json(text: str) -> Any:
    """
    Extrae un objeto o array JSON de una respuesta del LLM que puede venir
    con prosa alrededor o fences de código markdown.
    """
    fence_match = re.search(r"```(?:json)?\s*([\s\S]+?)```", text, re.DOTALL)
    if fence_match:
        text = fence_match.group(1).strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    for start_char, end_char in [("{", "}"), ("[", "]")]:
        idx = text.find(start_char)
        if idx != -1:
            depth = 0
            for i, ch in enumerate(text[idx:], start=idx):
                if ch == start_char:
                    depth += 1
                elif ch == end_char:
                    depth -= 1
                    if depth == 0:
                        try:
                            return json.loads(text[idx : i + 1])
                        except json.JSONDecodeError:
                            break

    raise ValueError(f"Could not extract valid JSON from LLM response:\n{text[:500]}")


def _call_llm(client: Any, prompt: str, temperature: float, delay: float = 5.0) -> str:
    response = client.generate(prompt, system_prompt=None, temperature=temperature)
    if delay > 0:
        time.sleep(delay)
    return response


def extract_features_for_story(story: dict[str, Any], client: Any, delay: float = 5.0) -> dict[str, Any]:
    """
    Corre los dos prompts de extracción para un cuento y mergea los resultados.

    `story` debe incluir: id, title, author, text.
    """
    story_text = story["text"]

    prompt_general = PROMPT_GENERAL_FEATURES.format(story_text=story_text)
    response_general = _call_llm(client, prompt_general, temperature=0.2, delay=delay)
    general = _extract_json(response_general)

    aoi_list_str = _build_aoi_list_str()
    prompt_aoi = PROMPT_AOI_DETECTION.format(
        aoi_list=aoi_list_str,
        story_text=story_text,
    )
    response_aoi = _call_llm(client, prompt_aoi, temperature=0.1, delay=delay)
    aoi_names = _extract_json(response_aoi)

    if not isinstance(aoi_names, list):
        aoi_names = []

    valid_aoi_names = [n for n in aoi_names if n in ALL_AOI_NAMES]
    if not valid_aoi_names:
        valid_aoi_names = ["CONFLICT"]

    return {
        "story_id": story["id"],
        "title": story["title"],
        "author": story["author"],
        "genre": general.get("genre", "") if isinstance(general, dict) else "",
        "setting": general.get("setting", "") if isinstance(general, dict) else "",
        "characters": general.get("characters", []) if isinstance(general, dict) else [],
        "themes": general.get("themes", []) if isinstance(general, dict) else [],
        "tone": general.get("tone", "") if isinstance(general, dict) else "",
        "narrative_style": general.get("narrative_style", "") if isinstance(general, dict) else "",
        "plot_summary": general.get("plot_summary", "") if isinstance(general, dict) else "",
        "aoi_names": valid_aoi_names,
    }

"""Prompt de la etapa de planificación del Modo 2.

El Modo 2 separa la generación en dos llamadas al LLM: planificación (este
módulo arma el prompt que pide un PLOT SCHEMA en JSON, integrando los plot spans
de los AOIs seleccionados) y realización (`build_story_prompt`, scaffolding
compartido con los otros modos). `extract_plot_schema_json` parsea el objeto JSON
de la respuesta del LLM antes de validarlo contra `PlotSchema`.
"""

from __future__ import annotations

import json
from typing import Any

from src.story_engine.aois.prompt_components import build_isolation_rules
from src.story_engine.aois.prompt_isolation import isolate_user_input, make_user_data_nonce
from src.story_engine.aois.prompts import prompt_contexto_axis_of_interest
from src.story_engine.aois.schemas import AxisOfInterest

# ──────────────────────────────────────────────────────────────────────────────
# PLANNING PROMPT · Modo 2 (el LLM arma el PlotSchema)
# ──────────────────────────────────────────────────────────────────────────────

PLANNING_SYSTEM_PROMPT = (
    "Sos un planificador narrativo experto en un método neuro-simbólico de "
    "generación de cuentos. Tu tarea NO es escribir el cuento: es diseñar su "
    "estructura como un PLOT SCHEMA en JSON, integrando y ordenando los PLOT "
    "SPANS de los AXIS OF INTEREST provistos en una trama coherente y efectiva. "
    "Devolvés ÚNICAMENTE un objeto JSON válido, sin texto antes ni después, sin "
    "markdown ni comentarios."
)


# La forma de salida se enseña dos veces a propósito: en prosa acá (contrato
# explícito) y de hecho en el JSON de spans que se le pasa como insumo (cada
# span ya viene con la estructura exacta que debe devolver).
_PLANNING_TASK = """\
TAREA:
- Construí UN PLOT SCHEMA que integre y ordene los PLOT SPANS provistos en una
  trama coherente, guiada por la premisa, el género y el arco (si los hay).
- Elegí el orden narrativo de los spans entre los distintos AXIS OF INTEREST
  para maximizar coherencia e interés. Podés intercalar spans de distintos ejes.
- USÁ los spans provistos como base: NO inventes axis of interest nuevos. Cada
  `axis_of_interest` del schema debe ser uno de los AOIs seleccionados.
- Mantené los `characters`, `objects` y roles tal como vienen en los spans. Podés
  adaptar las `description` (de spans y atoms) para conectar mejor la trama.

FORMATO DE SALIDA (objeto JSON, sin texto alrededor):
{
  "id": "<slug>",
  "name": "<nombre del schema>",
  "description": "<resumen de la trama planificada>",
  "plots_span": [
    {
      "axis_of_interest": "<uno de los AOIs seleccionados>",
      "name": "<nombre del span>",
      "description": "<descripción del span>",
      "plots_atoms": [
        {"name": "<nombre>", "characters": {"rol": "personaje"}, "objects": {}, "description": "<...>"}
      ]
    }
  ]
}"""


def _serialize_aois(aois: list[AxisOfInterest]) -> str:
    """Serializa los AOIs seleccionados con sus plot spans completos (atoms,
    characters, objects) como insumo de planificación: la 'materia prima' que el
    LLM debe integrar/ordenar, y a la vez la forma exacta que deben tener los
    spans en la salida."""
    payload = [
        {
            "axis_of_interest": aoi.name,
            "description": aoi.description,
            "plot_spans": [span.model_dump() for span in aoi.plot_spans],
        }
        for aoi in aois
    ]
    return json.dumps(payload, ensure_ascii=False, indent=2)


def build_planning_prompt(
    *,
    plot: str | None,
    genre: str | None,
    arc: str | None,
    aois: list[AxisOfInterest],
    characters_section: str,
) -> tuple[str, str]:
    """Arma `(system, user)` para la etapa de planificación del Modo 2.

    El user prompt reúne: explicación de las entidades del método, reglas
    anti-injection, premisa y personajes (aislados con spotlighting), los AOIs
    seleccionados con sus plot spans, y la instrucción de devolver un PlotSchema
    JSON que integre/ordene esos spans (sin inventar AOIs nuevos).
    """
    nonce = make_user_data_nonce()
    plot_block = isolate_user_input(plot or "No especificado", nonce=nonce)
    characters_block = isolate_user_input(characters_section, nonce=nonce)
    aoi_names = ", ".join(aoi.name for aoi in aois)

    parts = [
        prompt_contexto_axis_of_interest.strip(),
        "REGLAS SOBRE EL INPUT DEL USUARIO:\n" + build_isolation_rules(nonce),
        f"<premisa>\n{plot_block}\n</premisa>",
    ]
    if genre:
        parts.append(f"<genero>\n{genre}\n</genero>")
    if arc:
        parts.append(f"<arco_narrativo>\n{arc}\n</arco_narrativo>")
    parts.append(f"<personajes>\n{characters_block}\n</personajes>")
    parts.append(
        "PLOT SPANS DISPONIBLES (materia prima a integrar/ordenar; un objeto por "
        f"cada AXIS OF INTEREST seleccionado: {aoi_names}):\n{_serialize_aois(aois)}"
    )
    parts.append(_PLANNING_TASK)
    return PLANNING_SYSTEM_PROMPT, "\n\n".join(parts)


def extract_plot_schema_json(text: str) -> dict[str, Any]:
    """Extrae el objeto JSON del PlotSchema desde la respuesta del LLM.

    Espejo de `PlotSchemaGenerator._extract_json_array` pero para un objeto: toma
    desde la primera `{` hasta la última `}`. Tolera texto/markdown alrededor;
    levanta ValueError si no hay un objeto JSON parseable.
    """
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise ValueError("La respuesta del LLM no contiene un objeto JSON válido")
    raw = text[start : end + 1]
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError("La respuesta del LLM no es un objeto JSON")
    return data

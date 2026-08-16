import json
import logging

from src.llm import get_client, get_models
from src.llm.models import MODELS
from src.story_engine.aois.character_assigner import (
    CharacterNameAssigner,
    assign_character_names,
)
from src.story_engine.aois.character_attributes import Character, CharacterAttributes
from src.story_engine.aois.prompt_components import (
    StoryStructure,
    build_characters_section,
    build_story_prompt,
    resolve_max_tokens,
)
from src.story_engine.aois.schema_generator import PlotSchemaGenerator
from src.story_engine.aois.schemas import CharacterDescriptionSchema, PlotSchema
from src.story_engine.aois.text_generator import generate_text
from src.story_engine.modes.mode0 import create_prompt_mode0
from src.story_engine.modes.mode1 import create_prompt_mode1
from src.story_engine.modes.mode2 import generate_story_mode2
from src.story_engine.schemas import StoryRequest

logger = logging.getLogger(__name__)

AVAILABLE_MODELS = get_models()
DEFAULT_MODEL = AVAILABLE_MODELS[0]

# ──────────────────────────────────────────────────────────────────────────────
# MODES · orquestador de generación (modos 0–4)
# ──────────────────────────────────────────────────────────────────────────────


def _apply_explicit_genders(schema: PlotSchema, descriptions: list[CharacterDescriptionSchema] | None) -> None:
    """Pisa `character_genders` con el género explícito del FE; los que no lo
    traen quedan con lo que dejó la inferencia por nombre.

    Depende de que `desc.name` matchee las keys que pobló `assign_character_names`
    (que keyea por `data.characters`). Por eso vive acá, acoplado a ese contrato.
    """
    if not descriptions or schema.character_genders is None:
        return
    for desc in descriptions:
        if desc.gender:
            schema.character_genders[desc.name] = desc.gender


def _store_llm_completion(out: dict | None, completion: dict) -> None:
    if out is None:
        return
    out.clear()
    out.update(completion)


def _record_prompt_artifacts(out: dict | None, system_prompt: str | None, user_prompt: str | None) -> None:
    """Adjunta el prompt ensamblado (system + user) al capture dict del LLM,
    junto al `raw` que ya trae el provider. El caller lo persiste en la tabla
    satélite `story_generation_prompts`. No-op si no hay capture. Debe llamarse
    DESPUÉS de `_store_llm_completion` (que hace `clear()`)."""
    if out is None:
        return
    out["system_prompt"] = system_prompt
    out["user_prompt"] = user_prompt


def get_modes() -> list:
    return [
        {
            "id": "0",
            "name": "Modo 0 · Generación directa",
            "description": (
                "Prompt directo al LLM: trama, género y arco narrativo. "
                "Los personajes son opcionales (si no cargás nombres, el modelo inventa todo a partir de la trama)."
            ),
        },
        {
            "id": "1",
            "name": "Modo 1 · Esquema narrativo asistido",
            "description": (
                "Como el 0, pero el prompt incluye un Plot Schema (JSON) armado con AOIs y la strategy que elijas; "
                "guiá la estructura sin escribir el schema a mano. Personajes opcionales."
            ),
        },
        {
            "id": "2",
            "name": "Modo 2 · Pipeline neuro-simbólico",
            "description": (
                "Pipeline de dos llamadas al LLM: primero el modelo planifica un Plot Schema integrando los Plot Spans "
                "de los AOIs que elijas, y luego redacta el cuento a partir de ese esquema. Personajes opcionales."
            ),
        },
        {
            "id": "3",
            "name": "Modo 3 · Composición por ejes",
            "description": (
                "Elegís qué AOIs usar y la estrategia de interleaving; el Plot Schema se genera solo y el cuento sale de ahí. "
                "Personajes opcionales (si no hay lista, el backend usa placeholders). "
                "También soporta generation_method: aoi_directo (default) o gramatica."
            ),
        },
        {
            "id": "4",
            "name": "Modo 4 · Composición por atributos",
            "description": (
                "Igual que el 3 en AOIs e interleaving, pero cada personaje lleva atributos 1–5 (valentía, bondad, etc.) "
                "para asignar mejor los nombres del formulario a roles del schema. Requiere al menos un personaje con nombre. "
                "También soporta generation_method: aoi_directo (default) o gramatica."
            ),
        },
    ]


def _resolve_model(model_name: str | None) -> str:
    if model_name:
        if model_name not in AVAILABLE_MODELS:
            raise RuntimeError(f"Modelo no habilitado: {model_name}")
        return model_name
    return DEFAULT_MODEL


def _get_provider_for_model(model_name: str) -> str | None:
    """Devuelve el proveedor asociado a un modelo."""
    for entry in MODELS:
        if entry.get("model") == model_name:
            return entry.get("provider")
    return None


def _build_prompts(data: StoryRequest, mode_id: str) -> tuple[str, str]:
    """Despacha al builder específico del modo. Modos 0/1/2 usan
    `build_story_prompt` por dentro; comparten el mismo scaffolding."""
    if mode_id == "1":
        return create_prompt_mode1(data)
    # Modo 0 (default) — Modo 2 entra por su propio path en _generate_mode_0.
    return create_prompt_mode0(data)


def _generate_mode_0(
    data: StoryRequest,
    mode_id: str = "0",
    *,
    candidate_seed: int = 42,
    llm_completion_out: dict | None = None,
) -> str:
    """Modo 0: Generación directa sin Plot Schema."""
    model_name = _resolve_model(data.model)
    client = get_client(model_name)
    temperature = data.temperature if data.temperature is not None else 0.7

    max_tokens = resolve_max_tokens(data.max_tokens)

    system_prompt, user_prompt = _build_prompts(data, mode_id)
    logger.debug(
        "LLM prompt enviado",
        extra={"mode_id": mode_id, "system_prompt": system_prompt, "user_prompt": user_prompt},
    )
    comp = client.generate_completion(
        user_prompt,
        system_prompt=system_prompt,
        temperature=temperature,
        max_tokens=max_tokens,
    )
    _store_llm_completion(llm_completion_out, comp)
    _record_prompt_artifacts(llm_completion_out, system_prompt, user_prompt)
    return comp.get("text") or ""


def _generate_mode_2(data: StoryRequest, llm_completion_out: dict | None = None) -> tuple[str, dict]:
    """Modo 2: planificación con LLM (arma el PlotSchema) → realización (redacta el
    cuento). Dos llamadas al LLM; `generate_story_mode2` captura ambas y devuelve
    el schema producido para que el service lo persista en `plot_schema_json`."""
    model_name = _resolve_model(data.model)
    client = get_client(model_name)
    temperature = data.temperature if data.temperature is not None else 0.7
    return generate_story_mode2(
        data,
        client,
        temperature=temperature,
        max_tokens=resolve_max_tokens(data.max_tokens),
        llm_completion_out=llm_completion_out,
    )


def _generate_mode_3(data: StoryRequest, llm_completion_out: dict | None = None) -> tuple[str, dict]:
    """Modo 3: Generación con Plot Schema basado en AOIs seleccionados."""
    if not data.interleaving_aois or len(data.interleaving_aois) == 0:
        raise RuntimeError("Modo 3 requiere al menos un Axis of Interest seleccionado")

    # Generar Plot Schema
    generator = PlotSchemaGenerator()
    interleaving_strategy = data.interleaving_strategy or "random"

    # Si la estrategia es LLM, necesitamos el proveedor, no el modelo
    llm_provider = None
    if interleaving_strategy == "llm":
        model_name = _resolve_model(data.model)
        llm_provider = _get_provider_for_model(model_name)

    schema = generator.generate_schema(
        schema_name=f"Historia con {', '.join(data.interleaving_aois)}",
        aoi_names=data.interleaving_aois,
        interleaving_strategy=interleaving_strategy,
        llm_provider=llm_provider,
        schema_description=f"Plot schema usando {interleaving_strategy} strategy",
    )

    # Asignar personajes
    character_names = data.characters if data.characters else ["Personaje A", "Personaje B", "Personaje C"]
    schema_with_names = assign_character_names(
        schema,
        character_names,
        allow_reuse=True,
        seed=42,
    )
    _apply_explicit_genders(schema_with_names, data.character_descriptions)

    # Generar cuento con LLM
    model_name = _resolve_model(data.model)
    client = get_client(model_name)

    generation_method = (data.generation_method or "aoi_directo").strip().lower()
    if generation_method not in ("gramatica", "aoi_directo"):
        generation_method = "aoi_directo"

    simple_text: str | None = None
    schema_dict = schema_with_names.model_dump()
    if generation_method == "gramatica":
        simple_text = generate_text(schema_with_names)
        structure = StoryStructure(kind="gramatica", content=simple_text)
    else:
        schema_json = json.dumps(schema_dict, indent=2, ensure_ascii=False)
        structure = StoryStructure(kind="plot_schema", content=schema_json)

    characters_section = build_characters_section(
        names=character_names,
        descriptions=data.character_descriptions,
        attributes=data.character_attributes,
    )
    system_prompt, prompt = build_story_prompt(
        plot=data.plot,
        genre=data.genre,
        arc=data.arc,
        characters_section=characters_section,
        structure=structure,
        source=data.source,
    )

    if logger.isEnabledFor(logging.DEBUG):
        # gramatica_text=None en path aoi_directo es intencional: clave fija facilita el query del agregador.
        logger.debug(
            "Generación con plot schema",
            extra={
                "mode_id": 3,
                "method": generation_method,
                "schema": schema_dict,
                "gramatica_text": simple_text,
                "system_prompt": system_prompt,
                "user_prompt": prompt,
            },
        )
    comp = client.generate_completion(
        prompt,
        system_prompt=system_prompt,
        temperature=data.temperature if data.temperature is not None else 0.7,
        max_tokens=resolve_max_tokens(data.max_tokens),
    )
    _store_llm_completion(llm_completion_out, comp)
    _record_prompt_artifacts(llm_completion_out, system_prompt, prompt)
    story = comp.get("text") or ""

    return story, schema_with_names.model_dump()


def _generate_mode_4(data: StoryRequest, llm_completion_out: dict | None = None) -> tuple[str, dict]:
    """Modo 4: Generación con Plot Schema y asignación de personajes basada en atributos."""
    if not data.interleaving_aois or len(data.interleaving_aois) == 0:
        raise RuntimeError("Modo 4 requiere al menos un Axis of Interest seleccionado")

    if not data.character_attributes or len(data.character_attributes) == 0:
        raise RuntimeError("Modo 4 requiere al menos un personaje con atributos")

    # Generar Plot Schema
    generator = PlotSchemaGenerator()
    interleaving_strategy = data.interleaving_strategy or "random"

    # Si la estrategia es LLM, necesitamos el proveedor
    llm_provider = None
    if interleaving_strategy == "llm":
        model_name = _resolve_model(data.model)
        llm_provider = _get_provider_for_model(model_name)

    schema = generator.generate_schema(
        schema_name=f"Historia con {', '.join(data.interleaving_aois)}",
        aoi_names=data.interleaving_aois,
        interleaving_strategy=interleaving_strategy,
        llm_provider=llm_provider,
        schema_description=f"Plot schema usando {interleaving_strategy} strategy",
    )

    # Convertir personajes del request a objetos Character
    characters = [
        Character(
            name=char.name,
            attributes=CharacterAttributes(
                valentia=char.attributes.valentia,
                bondad=char.attributes.bondad,
                astucia=char.attributes.astucia,
                maldad=char.attributes.maldad,
                carisma=char.attributes.carisma,
            ),
            description=char.description,
            gender=char.gender,
        )
        for char in data.character_attributes
    ]

    # Asignar personajes basándose en atributos
    assigner = CharacterNameAssigner(seed=42)
    schema_with_names = assigner.assign_names_by_attributes(
        schema,
        characters,
        allow_reuse=True,
    )

    # Generar cuento con LLM
    model_name = _resolve_model(data.model)
    client = get_client(model_name)

    generation_method = (data.generation_method or "aoi_directo").strip().lower()
    if generation_method not in ("gramatica", "aoi_directo"):
        generation_method = "aoi_directo"

    simple_text: str | None = None
    schema_dict = schema_with_names.model_dump()
    if generation_method == "gramatica":
        simple_text = generate_text(schema_with_names)
        structure = StoryStructure(kind="gramatica", content=simple_text)
    else:
        schema_json = json.dumps(schema_dict, indent=2, ensure_ascii=False)
        structure = StoryStructure(kind="plot_schema", content=schema_json)

    characters_section = build_characters_section(
        names=data.characters,
        descriptions=data.character_descriptions,
        attributes=data.character_attributes,
    )
    system_prompt, prompt = build_story_prompt(
        plot=data.plot,
        genre=data.genre,
        arc=data.arc,
        characters_section=characters_section,
        structure=structure,
        source=data.source,
    )

    if logger.isEnabledFor(logging.DEBUG):
        # gramatica_text=None en path aoi_directo es intencional: clave fija facilita el query del agregador.
        logger.debug(
            "Generación con plot schema",
            extra={
                "mode_id": 4,
                "method": generation_method,
                "schema": schema_dict,
                "gramatica_text": simple_text,
                "system_prompt": system_prompt,
                "user_prompt": prompt,
            },
        )
    comp = client.generate_completion(
        prompt,
        system_prompt=system_prompt,
        temperature=data.temperature if data.temperature is not None else 0.7,
        max_tokens=resolve_max_tokens(data.max_tokens),
    )
    _store_llm_completion(llm_completion_out, comp)
    _record_prompt_artifacts(llm_completion_out, system_prompt, prompt)
    story = comp.get("text") or ""

    return story, schema_with_names.model_dump()


def _generate_single_story(
    data: StoryRequest,
    mode_id: str,
    *,
    candidate_idx: int = 0,
    llm_completion_out: dict | None = None,
) -> dict:
    if mode_id == "0":
        return {
            "story": _generate_mode_0(
                data,
                mode_id="0",
                candidate_seed=42 + candidate_idx,
                llm_completion_out=llm_completion_out,
            )
        }
    if mode_id == "1":
        return {
            "story": _generate_mode_0(
                data,
                mode_id="1",
                candidate_seed=42 + candidate_idx,
                llm_completion_out=llm_completion_out,
            )
        }
    if mode_id == "2":
        story, plot_schema = _generate_mode_2(data, llm_completion_out=llm_completion_out)
        return {"story": story, "plot_schema": plot_schema}
    if mode_id == "3":
        story, plot_schema = _generate_mode_3(data, llm_completion_out=llm_completion_out)
        return {"story": story, "plot_schema": plot_schema}
    if mode_id == "4":
        story, plot_schema = _generate_mode_4(data, llm_completion_out=llm_completion_out)
        return {"story": story, "plot_schema": plot_schema}
    return {
        "story": _generate_mode_0(
            data,
            mode_id="0",
            candidate_seed=42 + candidate_idx,
            llm_completion_out=llm_completion_out,
        )
    }


def generate_story_candidates(
    data: StoryRequest,
    *,
    mode_id: str | None = None,
    num_candidates: int = 1,
) -> list[dict]:
    """Genera N candidatos. Cada dict incluye `llm_completion` para que
    el caller pueda inspeccionar `finish_reason`/usage del cuento ganador
    (Fix 4 de Paso 2.5 — observabilidad de cortes por `length`)."""
    selected_mode = mode_id or data.mode or "0"
    total_candidates = max(1, int(num_candidates))
    candidates: list[dict] = []
    for idx in range(total_candidates):
        completion: dict = {}
        generated = _generate_single_story(
            data,
            selected_mode,
            candidate_idx=idx,
            llm_completion_out=completion,
        )
        generated["candidate_id"] = idx + 1
        if completion:
            generated["llm_completion"] = completion
        candidates.append(generated)
    return candidates


def generate_story_with_llm_completion(
    data: StoryRequest,
    *,
    mode_id: str | None = None,
    llm_completion_out: dict | None = None,
) -> str | tuple[str, dict]:
    """Como ``generate_the_story``, pero permite capturar el dict de uso del LLM."""
    selected_mode = mode_id or data.mode or "0"
    generated = _generate_single_story(data, selected_mode, candidate_idx=0, llm_completion_out=llm_completion_out)
    if "plot_schema" in generated:
        return generated["story"], generated["plot_schema"]
    return generated["story"]


def generate_the_story(
    data: StoryRequest,
    mode_id: str | None = None,
) -> str | tuple[str, dict]:
    """Genera un cuento según el modo seleccionado."""
    return generate_story_with_llm_completion(data, mode_id=mode_id, llm_completion_out=None)

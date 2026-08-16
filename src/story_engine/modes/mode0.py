from src.story_engine.aois.prompt_components import (
    build_characters_section,
    build_story_prompt,
)
from src.story_engine.schemas import StoryRequest

# ──────────────────────────────────────────────────────────────────────────────
# MODE 0 · generación directa (sin Plot Schema)
# ──────────────────────────────────────────────────────────────────────────────


def create_prompt_mode0(data: StoryRequest) -> tuple[str, str]:
    """Modo 0 — generación directa: sin Plot Schema ni gramática.

    Usa el scaffolding compartido con `structure=None`. Trama, género,
    arco y personajes van por <context>; el resto del prompt es idéntico
    a los demás modos para garantizar comparabilidad.
    """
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
        structure=None,
        source=data.source,
    )

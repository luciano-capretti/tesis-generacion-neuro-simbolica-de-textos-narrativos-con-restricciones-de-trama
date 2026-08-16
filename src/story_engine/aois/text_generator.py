import logging

from src.story_engine.aois.grammar import Hero, infer_gender, interactiva_oracion
from src.story_engine.aois.schemas import PlotSchema

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────────────────────────────────────
# TEXTO · oraciones desde PlotSchema
# ──────────────────────────────────────────────────────────────────────────────


def generate_text(schema: PlotSchema) -> str:
    # character_genders es side-channel poblado por character_assigner. Si el schema
    # viene sin el campo (None — schemas viejos, tests), caemos a inferencia por nombre.
    gender_lookup = schema.character_genders or {}
    text = ""
    for i in schema.plots_span:
        for j in i.plots_atoms:
            heroes = []
            for name in j.characters.values():
                if gender_lookup and name not in gender_lookup:
                    # Edge case defensivo: el assigner debería populate todos los names
                    # asignados. Si llega un name fuera del lookup, suele ser un role
                    # literal sin nombre asignado (fallback de role_to_name.get) — vale
                    # la pena loggear para detectar en CI/staging.
                    logger.warning(
                        "Name no encontrado en character_genders; infiriendo del nombre",
                        extra={"name": name, "aoi": i.axis_of_interest, "span": i.name, "atom": j.name},
                    )
                gender = gender_lookup.get(name) or infer_gender(name)
                heroes.append(Hero(name=name, gender=gender))
            text += interactiva_oracion(i.axis_of_interest, i.name, j.name, heroes) + "\n"
    return text

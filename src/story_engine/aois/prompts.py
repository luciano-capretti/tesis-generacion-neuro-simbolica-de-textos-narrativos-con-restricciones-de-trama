prompt_contexto_axis_of_interest = """
Sos un experto en narrativa. Estás trabajando en un proyecto de escritura de cuentos siguiendo un método neuro-simbólico.

Este enfoque sigue la siguiente estructura:
- La trama de la historia se representa como un plot schema
- El plot schema está compuesto por plots span, los cuales representan algo parecido a una escena de la historia.
- Cada plot span está compuesto por plots atoms, los cuales representan algo parecido a un atomo de la historia.
- Cada plot atom está compuesto por un nombre y una descripción.
- A su vez, tenemos los axis of interest, los cuales representan los ejes narrativos de la historia.
- Cada plot span está asociado a un axis of interest.
- Los axis of interest nacen con el fin de manejar la coherencia narrativa de la historia y llevar relaciones de largo alcance entre los spans.

Ejemplo de Plot Schema: 

plot_schema_donor_fight = PlotSchema(
    id="plot_schema_donor_fight",
    name="DONOR-FIGHT",
    description=(
        "Trama básica que combina DONOR y CONFLICT: el héroe es probado, "
        "obtiene/usa un agente mágico y vence al villano. PROTAGONIST=hero."
    ),
    plots_span=[
        # DONOR — Tested
        PlotSpan(
            axis_of_interest="DONOR",
            name="Tested",
            description="El héroe (tested=hero) es probado por el donante (tester=donor).",
            plots_atoms=[
                PlotAtom(
                    name="Tested",
                    characters={"tested": "hero", "tester": "donor"},
                    # Incluimos gift=gift para reflejar el link de la tabla
                    objects={"gift": "gift"},
                    description="Prueba del héroe por parte del donante."
                )
            ],
        ),
        # CONFLICT — Struggle
        PlotSpan(
            axis_of_interest="CONFLICT",
            name="Struggle",
            description="Lucha entre el héroe atacante y el villano defensor.",
            plots_atoms=[
                PlotAtom(
                    name="Struggle",
                    characters={"attacker": "hero", "defender": "villain"},
                    objects={},
                    description="Enfrentamiento directo."
                )
            ],
        ),
        # DONOR — UseOfAMagicalAgent
        PlotSpan(
            axis_of_interest="DONOR",
            name="UseOfAMagicalAgent",
            description="El héroe usa el agente mágico otorgado por el donante.",
            plots_atoms=[
                PlotAtom(
                    name="UseOfAMagicalAgent",
                    characters={"user": "hero"},
                    objects={"gift": "gift"},
                    description="Uso del agente mágico por el héroe."
                )
            ],
        ),
        # CONFLICT — Victory
        PlotSpan(
            axis_of_interest="CONFLICT",
            name="Victory",
            description="Resolución del conflicto a favor del héroe.",
            plots_atoms=[
                PlotAtom(
                    name="Victory",
                    characters={"winner": "hero", "looser": "villain"},
                    objects={},
                    description="El héroe vence al villano."
                )
            ],
        ),
    ],
)
 """


# Las plantillas template_prompt_generate_cuento y
# template_prompt_generate_cuento_gramatica fueron reemplazadas por
# `src.story_engine.aois.prompt_components.build_story_prompt` (scaffolding
# compartido entre los 5 modos). Ver docs/prompts/prompt-engineering.md, Paso 2.

template_prompt_interleave_llm = (
    prompt_contexto_axis_of_interest
    + """
Vas a recibir un listado de PLOT SPANS (cada uno con id único, nombre, descripción y eje narrativo).
Tu tarea es devolver el mejor orden narrativo posible para intercalarlos en un único Plot Schema, de modo que la historia resultante sea lo más interesante, coherente y efectiva posible según tu criterio narrativo.

- No hay una única respuesta correcta: elegí el orden que, a tu juicio, permitiría generar el mejor cuento posible en el futuro.
- Debés incluir TODOS los ids exactamente una vez. No repitas ni omitas ningún id.
- El formato de salida debe ser un JSON ARRAY estricto de strings con los ids en el orden elegido. No incluyas texto adicional antes o después.

Listado de spans (JSON):
<<SPANS_JSON>>

Salida esperada (ejemplo):
Si los spans de entrada fueran:
[
    {"id": "JOURNEY::0", "axis_of_interest": "JOURNEY", "name": "Departure", "description": "El héroe parte de su hogar en busca de aventura."},
    {"id": "JOURNEY::1", "axis_of_interest": "JOURNEY", "name": "Return", "description": "El héroe regresa transformado tras su viaje."},
    {"id": "CONFLICT::0", "axis_of_interest": "CONFLICT", "name": "Struggle", "description": "El héroe enfrenta un obstáculo o enemigo."},
    {"id": "CONFLICT::1", "axis_of_interest": "CONFLICT", "name": "Victory", "description": "El héroe supera el conflicto y triunfa."}
]
Una posible salida sería:
[
    "JOURNEY::0",
    "CONFLICT::0",
    "CONFLICT::1",
    "JOURNEY::1"
]
"""
)

template_prompt_generar_axis_of_interest = (
    prompt_contexto_axis_of_interest
    + """ 
Dado las caracteristicas de esta historia {data} y los siguientes Axis of Interest {axis_of_interest}, devuelve una lista de Axis of Interest que abarquen la historia.

La lista tiene que contener solo los nombres

"""
)

from src.story_engine.aois.schemas import AxisOfInterest, PlotAtom, PlotSpan

# ──────────────────────────────────────────────────────────────────────────────
# AOI · RAGS 2 RICHES
# ──────────────────────────────────────────────────────────────────────────────

rags2_riches_aoi = AxisOfInterest(
    id="aoi_rags2_riches",
    name="RAGS 2 RICHES",
    description="Eje narrativo 'Rags 2 Riches' articulado en Rags, Aspiration, Transformation y Riches.",
    protagonist_role="aspirer",
    roles=["aspirer"],
    plot_spans=[
        PlotSpan(
            axis_of_interest="RAGS 2 RICHES",
            name="Rags",
            description="Etapa 'Rags' dentro del eje 'Rags 2 Riches'.",
            plots_atoms=[
                PlotAtom(
                    name="Poverty",
                    description="Personajes: aspirer=Hero. Objetos: ninguno. Ubicaciones: no registradas.",
                    characters={"aspirer": "Hero"},
                    objects={},
                ),
            ],
        ),
        PlotSpan(
            axis_of_interest="RAGS 2 RICHES",
            name="Aspiration",
            description="Etapa 'Aspiration' dentro del eje 'Rags 2 Riches'.",
            plots_atoms=[
                PlotAtom(
                    name="Aspiration",
                    description="Personajes: aspirer=Hero. Objetos: ninguno. Ubicaciones: no registradas.",
                    characters={"aspirer": "Hero"},
                    objects={},
                ),
            ],
        ),
        PlotSpan(
            axis_of_interest="RAGS 2 RICHES",
            name="Transformation",
            description="Etapa 'Transformation' dentro del eje 'Rags 2 Riches'.",
            plots_atoms=[
                PlotAtom(
                    name="Transformation",
                    description="Personajes: aspirer=Hero. Objetos: ninguno. Ubicaciones: no registradas.",
                    characters={"aspirer": "Hero"},
                    objects={},
                ),
            ],
        ),
        PlotSpan(
            axis_of_interest="RAGS 2 RICHES",
            name="Riches",
            description="Etapa 'Riches' dentro del eje 'Rags 2 Riches'.",
            plots_atoms=[
                PlotAtom(
                    name="Reward",
                    description="Personajes: aspirer=Hero. Objetos: ninguno. Ubicaciones: no registradas.",
                    characters={"aspirer": "Hero"},
                    objects={},
                ),
            ],
        ),
    ],
)

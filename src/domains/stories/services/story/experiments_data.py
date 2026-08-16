from typing import Any

# ──────────────────────────────────────────────────────────────────────────────
# EXPERIMENTS DATA · presets seed (requerimiento / evaluadores)
# ──────────────────────────────────────────────────────────────────────────────

EXPERIMENTS: list[dict[str, Any]] = [
    {
        "id": "exp-botanica",
        "title": "Botánica y el faro",
        "plot": (
            "En un pueblo costero, una científica descubre que un faro abandonado emite mensajes "
            "luminosos que predicen tormentas y secretos del pasado."
        ),
        "genre": "Aventura",
        "arc": "viaje_del_heroe",
        "characters": [
            "Lina, científica marina curiosa",
            "Eloy, farero retirado que guarda el secreto del faro",
            "Nora, niña aprendiz que descifra los códigos de luz",
        ],
        "plot_schema_aois": ["JOURNEY", "CONFLICT", "DONOR"],
        "plot_schema_strategy": "sequential",
    },
    {
        "id": "exp-biblioteca",
        "title": "La biblioteca sumergida",
        "plot": (
            "Una ciudad se queda sin historias cuando su biblioteca principal se hunde. "
            "Un grupo de amigos debe recuperar los relatos perdidos para evitar que el "
            "pueblo olvide quién es."
        ),
        "genre": "Fantasía contemporánea",
        "arc": "busqueda",
        "characters": [
            "Aria, narradora callejera",
            "Tono, buzo aficionado",
            "El bibliotecario que custodia los libros sumergidos",
        ],
        "plot_schema_aois": ["JOURNEY", "TASK", "CONFLICT"],
        "plot_schema_strategy": "round_robin",
    },
]


def get_experiments() -> list[dict[str, Any]]:
    return EXPERIMENTS

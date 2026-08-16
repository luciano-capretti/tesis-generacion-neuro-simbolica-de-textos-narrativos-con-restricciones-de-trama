"""Atributos de personalidad de personajes + matching rol↔personaje."""

from typing import Final, Literal

import numpy as np
from pydantic import BaseModel, Field
from scipy.optimize import linear_sum_assignment

# ──────────────────────────────────────────────────────────────────────────────
# ATRIBUTOS · perfiles de rol + matching bipartito
# ──────────────────────────────────────────────────────────────────────────────


class CharacterAttributes(BaseModel):
    """Atributos de personalidad de un personaje."""

    valentia: int = Field(ge=1, le=5, description="Valentía (1-5)")
    bondad: int = Field(ge=1, le=5, description="Bondad (1-5)")
    astucia: int = Field(ge=1, le=5, description="Astucia (1-5)")
    maldad: int = Field(ge=1, le=5, description="Maldad (1-5)")
    carisma: int = Field(ge=1, le=5, description="Carisma (1-5)")


class Character(BaseModel):
    """Personaje con nombre y atributos."""

    name: str
    attributes: CharacterAttributes
    description: str | None = None
    gender: Literal["m", "f", "x"] | None = Field(
        default=None,
        description="Género gramatical para concordancia (sg/pl × m/f). 'x' y None colapsan a 'm' en runtime.",
    )

    def __str__(self):
        description = f", Descripción:{self.description}" if self.description else ""
        return (
            f"{self.name} (Valentía:{self.attributes.valentia}, "
            f"Bondad:{self.attributes.bondad}, Astucia:{self.attributes.astucia}, "
            f"Maldad:{self.attributes.maldad}, Carisma:{self.attributes.carisma}{description})"
        )


# Perfiles predefinidos basados en roles típicos
ROLE_ATTRIBUTE_PROFILES: dict[str, CharacterAttributes] = {
    # Roles heroicos
    "tested": CharacterAttributes(valentia=4, bondad=4, astucia=4, maldad=1, carisma=4),
    "user": CharacterAttributes(valentia=4, bondad=4, astucia=4, maldad=1, carisma=4),
    "traveller": CharacterAttributes(valentia=5, bondad=3, astucia=4, maldad=1, carisma=3),
    "rescuer": CharacterAttributes(valentia=5, bondad=4, astucia=4, maldad=1, carisma=4),
    # Roles antagónicos
    "attacker": CharacterAttributes(valentia=4, bondad=2, astucia=3, maldad=4, carisma=3),
    "defender": CharacterAttributes(valentia=4, bondad=4, astucia=3, maldad=2, carisma=3),
    "abductor": CharacterAttributes(valentia=2, bondad=1, astucia=4, maldad=5, carisma=2),
    "pursuer": CharacterAttributes(valentia=4, bondad=1, astucia=3, maldad=5, carisma=3),
    "rival": CharacterAttributes(valentia=4, bondad=3, astucia=4, maldad=4, carisma=4),
    "rival1": CharacterAttributes(valentia=4, bondad=2, astucia=4, maldad=2, carisma=5),
    "rival2": CharacterAttributes(valentia=4, bondad=2, astucia=4, maldad=4, carisma=4),
    "punished": CharacterAttributes(valentia=2, bondad=1, astucia=4, maldad=5, carisma=2),
    "repenter": CharacterAttributes(valentia=4, bondad=1, astucia=4, maldad=4, carisma=3),
    # roles de pelea
    "winner": CharacterAttributes(valentia=5, bondad=3, astucia=5, maldad=3, carisma=4),
    "loser": CharacterAttributes(valentia=3, bondad=3, astucia=4, maldad=3, carisma=3),
    # Roles de víctima
    "abducted": CharacterAttributes(valentia=2, bondad=4, astucia=2, maldad=1, carisma=2),
    "pursued": CharacterAttributes(valentia=4, bondad=4, astucia=2, maldad=1, carisma=3),
    "beloved": CharacterAttributes(valentia=3, bondad=3, astucia=4, maldad=1, carisma=5),
    # Roles de mentor/donante
    "tester": CharacterAttributes(valentia=3, bondad=4, astucia=5, maldad=1, carisma=3),
    "setter": CharacterAttributes(valentia=3, bondad=3, astucia=5, maldad=2, carisma=3),
    "solver": CharacterAttributes(valentia=4, bondad=4, astucia=4, maldad=1, carisma=4),
    # Roles neutrales/otros
    "caller": CharacterAttributes(valentia=3, bondad=3, astucia=4, maldad=2, carisma=3),
    "absentee": CharacterAttributes(valentia=3, bondad=3, astucia=3, maldad=2, carisma=3),
    "called": CharacterAttributes(valentia=4, bondad=4, astucia=3, maldad=1, carisma=3),
    "aspirer": CharacterAttributes(valentia=4, bondad=3, astucia=4, maldad=1, carisma=3),
    "rewarded": CharacterAttributes(valentia=4, bondad=1, astucia=4, maldad=3, carisma=3),
    "interdicted": CharacterAttributes(valentia=4, bondad=4, astucia=3, maldad=1, carisma=3),
    "violator": CharacterAttributes(valentia=4, bondad=4, astucia=3, maldad=1, carisma=3),
    "lover": CharacterAttributes(valentia=4, bondad=4, astucia=3, maldad=1, carisma=5),
    "interdicter": CharacterAttributes(valentia=3, bondad=2, astucia=3, maldad=4, carisma=2),
    # Roles de guardián
    "guardian": CharacterAttributes(valentia=4, bondad=3, astucia=4, maldad=3, carisma=3),
}

ATTRIBUTE_NAMES: Final[tuple[str, ...]] = ("valentia", "bondad", "astucia", "maldad", "carisma")

DEFAULT_ROLE_PROFILE = CharacterAttributes(valentia=3, bondad=3, astucia=3, maldad=3, carisma=3)

# Pesos por atributo para cada rol.
# Valor 0 ignora el atributo; cuanto mayor el peso, mayor influencia en la distancia.
ROLE_ATTRIBUTE_WEIGHTS: dict[str, dict[str, float]] = {
    "tested": {"valentia": 1.6, "bondad": 0.6, "maldad": 0.4, "astucia": 1.4, "carisma": 1.0},
    "traveller": {"valentia": 2, "astucia": 1.5, "bondad": 0.5, "maldad": 0.5, "carisma": 0.5},
    "rescuer": {"valentia": 2, "bondad": 1.0, "maldad": 0.2, "astucia": 1, "carisma": 0.8},
    "attacker": {"valentia": 1.6, "maldad": 1.0, "astucia": 0.7, "bondad": 1.0, "carisma": 0.7},
    "defender": {"valentia": 1.6, "bondad": 1.0, "astucia": 0.7, "maldad": 1.0, "carisma": 0.7},
    "abductor": {"maldad": 2.5, "astucia": 1.0, "carisma": 0.2, "bondad": 0.5, "valentia": 0.8},
    "pursuer": {"maldad": 2, "astucia": 1.0, "carisma": 0.5, "bondad": 0.5, "valentia": 1.0},
    "rival": {"astucia": 1.0, "valentia": 0.5, "carisma": 1.5, "maldad": 1.5, "bondad": 0.5},
    "rival1": {"astucia": 1.5, "valentia": 1.5, "carisma": 1.0, "maldad": 0.5, "bondad": 0.5},
    "rival2": {"astucia": 1.5, "valentia": 1.5, "carisma": 1.0, "maldad": 0.5, "bondad": 0.5},
    "punished": {"maldad": 2.5, "astucia": 1.0, "carisma": 0.2, "bondad": 0.5, "valentia": 0.8},
    "repenter": {"valentia": 1.0, "bondad": 0.5, "astucia": 1.0, "maldad": 2, "carisma": 0.5},
    "winner": {"valentia": 1.8, "bondad": 0.4, "astucia": 1.0, "maldad": 0.4, "carisma": 1.4},
    "loser": {"valentia": 1.8, "bondad": 0.4, "astucia": 1.0, "maldad": 0.4, "carisma": 1.4},
    "abducted": {"bondad": 1.0, "maldad": 0.5, "valentia": 1.5, "astucia": 1.5, "carisma": 0.5},
    "pursued": {"maldad": 0.5, "astucia": 1.5, "carisma": 0.5, "bondad": 1, "valentia": 1.5},
    "beloved": {"carisma": 2, "bondad": 1, "maldad": 0.5, "valentia": 1, "astucia": 0.5},
    "tester": {"valentia": 1.2, "bondad": 0.6, "maldad": 0.4, "astucia": 1.6, "carisma": 1.2},
    "user": {"valentia": 1.6, "bondad": 0.6, "maldad": 0.4, "astucia": 1.4, "carisma": 1.0},
    "setter": {"bondad": 0.5, "carisma": 1.0, "astucia": 2.0, "valentia": 1.0, "maldad": 0.5},
    "solver": {"astucia": 2.0, "valentia": 1.0, "bondad": 0.5, "maldad": 0.5, "carisma": 1.0},
    "caller": {"carisma": 0.7, "bondad": 0.7, "astucia": 1.5, "valentia": 0.6, "maldad": 0.5},
    "absentee": {"bondad": 1.3, "carisma": 0.7, "astucia": 1.0, "valentia": 0.7, "maldad": 1.3},
    "called": {"valentia": 1.4, "bondad": 0.8, "astucia": 0.8, "maldad": 1.0, "carisma": 1.0},
    "aspirer": {"valentia": 1.8, "bondad": 0.2, "astucia": 1.8, "maldad": 0.2, "carisma": 1.0},
    "rewarded": {"valentia": 1.8, "bondad": 0.2, "astucia": 1.8, "maldad": 0.2, "carisma": 1.0},
    "interdicted": {"bondad": 1.5, "astucia": 0.8, "valentia": 1.2, "maldad": 0.5, "carisma": 1.0},
    "violator": {"bondad": 1.5, "astucia": 0.8, "valentia": 1.2, "maldad": 0.5, "carisma": 1.0},
    "lover": {"carisma": 2, "bondad": 1, "maldad": 0.5, "valentia": 1, "astucia": 0.5},
    "interdicter": {"bondad": 1.3, "carisma": 0.7, "astucia": 1.0, "valentia": 0.7, "maldad": 1.3},
    "guardian": {"valentia": 1.0, "bondad": 0.5, "astucia": 2.0, "maldad": 0.5, "carisma": 1.0},
}


def get_role_profile(role: str) -> CharacterAttributes:
    return ROLE_ATTRIBUTE_PROFILES.get(role.lower(), DEFAULT_ROLE_PROFILE)


def get_role_attribute_weights(role: str) -> dict[str, float]:
    default_weights = dict.fromkeys(ATTRIBUTE_NAMES, 1.0)
    custom_weights = ROLE_ATTRIBUTE_WEIGHTS.get(role.lower(), {})
    default_weights.update(custom_weights)
    return default_weights


def calculate_attribute_distance(
    char_attrs: CharacterAttributes,
    role_attrs: CharacterAttributes,
    weights: dict[str, float] | None = None,
) -> float:
    """
    Calcula la distancia euclidiana entre los atributos de un personaje y un rol.
    Menor distancia = mejor match.
    """
    role_weights = weights or dict.fromkeys(ATTRIBUTE_NAMES, 1.0)
    weighted_squared_sum = 0.0
    for attr_name in ATTRIBUTE_NAMES:
        weight = max(0.0, float(role_weights.get(attr_name, 1.0)))
        if weight == 0.0:
            continue
        delta = getattr(char_attrs, attr_name) - getattr(role_attrs, attr_name)
        weighted_squared_sum += weight * (delta**2)
    return weighted_squared_sum**0.5


def get_best_character_for_role(
    role: str,
    available_characters: list[Character],
    used_characters: set[str] | None = None,
) -> Character:
    """
    Encuentra el mejor personaje para un rol basándose en la distancia de atributos.

    Args:
        role: Nombre del rol (ej: "tested", "pursuer")
        available_characters: Lista de personajes disponibles
        used_characters: Set de nombres ya usados (para evitar duplicados)

    Returns:
        El personaje que mejor encaja con el rol
    """
    if used_characters is None:
        used_characters = set()

    # Obtener perfil ideal para el rol (lowercase para matching)
    role_profile = get_role_profile(role)
    role_weights = get_role_attribute_weights(role)

    # Filtrar personajes no usados
    candidates = [c for c in available_characters if c.name not in used_characters]

    if not candidates:
        # Si no hay candidatos, permitir reuso
        candidates = available_characters

    # Encontrar el mejor match
    best_char = min(
        candidates,
        key=lambda c: calculate_attribute_distance(c.attributes, role_profile, weights=role_weights),
    )

    return best_char


def assign_roles_bipartite(
    roles: list[str],
    available_characters: list[Character],
) -> dict[str, Character]:
    """Asigna roles a personajes minimizando la distancia total (matching bipartito).

    Requiere `n_chars >= n_roles`. Si `n_chars > n_roles`, la matriz de costos es
    rectangular (n_roles x n_chars) y `linear_sum_assignment` devuelve la asignación
    óptima usando todos los roles y un subconjunto de personajes.
    """
    if not roles:
        return {}
    if not available_characters:
        raise ValueError("Debe proporcionar al menos un personaje")
    if len(available_characters) < len(roles):
        raise ValueError("No hay suficientes personajes para asignación bipartita sin repetición")

    n_roles = len(roles)
    n_chars = len(available_characters)

    role_profiles = [get_role_profile(role) for role in roles]
    role_weights = [get_role_attribute_weights(role) for role in roles]
    cost_matrix = np.array(
        [
            [
                calculate_attribute_distance(
                    available_characters[char_idx].attributes,
                    role_profiles[role_idx],
                    weights=role_weights[role_idx],
                )
                for char_idx in range(n_chars)
            ]
            for role_idx in range(n_roles)
        ]
    )

    row_ind, col_ind = linear_sum_assignment(cost_matrix)
    return {roles[r]: available_characters[c] for r, c in zip(row_ind, col_ind, strict=True)}

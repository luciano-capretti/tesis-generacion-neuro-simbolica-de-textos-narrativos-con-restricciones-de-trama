"""
Sistema de asignación de nombres a personajes en Plot Schemas.

Permite asignar nombres reales a los placeholders de personajes,
manteniendo consistencia dentro de cada AOI pero permitiendo variación entre AOIs.
Soporta dos modos: asignación aleatoria o basada en atributos de personalidad.
"""

import logging
import random
from copy import deepcopy

from src.story_engine.aois.character_attributes import (
    Character,
    assign_roles_bipartite,
    calculate_attribute_distance,
    get_best_character_for_role,
    get_role_attribute_weights,
    get_role_profile,
)
from src.story_engine.aois.grammar import infer_gender
from src.story_engine.aois.registry import list_of_aoi
from src.story_engine.aois.schemas import PlotSchema

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────────────────────────────────────
# ASIGNACIÓN · nombres/personajes a roles del schema
# ──────────────────────────────────────────────────────────────────────────────


class CharacterNameAssigner:
    """
    Asigna nombres reales a los personajes placeholders en un PlotSchema.

    Características:
    - Consistencia intra-AOI: Dentro de un mismo AOI, el mismo placeholder siempre recibe el mismo nombre
    - Variación inter-AOI: Entre diferentes AOIs, los placeholders pueden tener nombres diferentes
    - Asignación aleatoria: Los nombres se asignan aleatoriamente de una lista proporcionada

    Ejemplo:
        assigner = CharacterNameAssigner()

        schema = generate_schema(["JOURNEY", "CONFLICT"])
        names = ["Alice", "Bob", "Charlie"]

        schema_con_nombres = assigner.assign_names(schema, names)

        # Resultado posible:
        # JOURNEY: traveller="Alice" en todos los spans
        # CONFLICT: attacker="Bob", defender="Charlie" en todos los spans
    """

    def __init__(self, seed: int | None = None):
        """
        Inicializa el asignador de nombres.

        Args:
            seed: Semilla para el generador aleatorio (para reproducibilidad)
        """
        self.random = random.Random(seed)

    def assign_names(self, schema: PlotSchema, character_names: list[str], allow_reuse: bool = True) -> PlotSchema:
        """
        Asigna nombres a los personajes del schema.

        Args:
            schema: PlotSchema con placeholders
            character_names: Lista de nombres disponibles para asignar
            allow_reuse: Si True, permite que el mismo nombre aparezca en diferentes AOIs.
                        Si False, cada nombre solo se usa una vez en todo el schema.

        Returns:
            Nuevo PlotSchema con nombres asignados

        Raises:
            ValueError: Si no hay suficientes nombres para los personajes
        """
        if not character_names:
            raise ValueError("Debe proporcionar al menos un nombre de personaje")

        # Crear copia profunda del schema para no modificar el original
        new_schema = deepcopy(schema)

        # Rastrear nombres usados globalmente (solo si allow_reuse=False)
        global_used_names = set()
        aoi_role_to_name: dict[tuple[str, str], str] = {}

        # Crear un diccionario de AOIs por nombre para acceso rápido
        aoi_dict = {aoi.name: aoi for aoi in list_of_aoi}

        # Procesar cada span por separado: shuffle por span (no por AOI)
        for span in new_schema.plots_span:
            aoi_name = span.axis_of_interest
            if aoi_name not in aoi_dict:
                raise ValueError(f"No se encontró el AOI: {aoi_name}")

            # Roles presentes en este span (orden de primera aparición)
            roles_in_span: list[str] = []
            for atom in span.plots_atoms:
                for role in atom.characters:
                    if role not in roles_in_span:
                        roles_in_span.append(role)

            available_names = (
                [n for n in character_names if n not in global_used_names]
                if not allow_reuse
                else character_names.copy()
            )

            if not available_names:
                raise ValueError("No hay nombres disponibles para asignar")

            # Si no permitimos reuso global, solo exigimos nombres para roles no cacheados.
            uncached_roles_in_span = [r for r in roles_in_span if (aoi_name, r) not in aoi_role_to_name]
            if not allow_reuse and len(available_names) < len(uncached_roles_in_span):
                raise ValueError(
                    f"No hay suficientes nombres únicos. "
                    f"Se necesitan {len(uncached_roles_in_span)} nombres únicos "
                    f"pero solo hay {len(available_names)} disponibles para el span {aoi_name}/{span.name}"
                )

            # Si en este span ya hay roles cacheados, sus nombres quedan reservados
            # para esos roles y se excluyen del pool random de roles nuevos.
            reserved_names_in_span = {
                aoi_role_to_name[(aoi_name, role)] for role in roles_in_span if (aoi_name, role) in aoi_role_to_name
            }

            shuffled_names = [n for n in available_names if n not in reserved_names_in_span]
            if not shuffled_names:
                # Fallback por escasez: si no queda pool tras excluir reservados,
                # mantener comportamiento previo reciclando desde disponibles.
                shuffled_names = available_names.copy()
            self.random.shuffle(shuffled_names)

            role_to_name: dict[str, str] = {}
            uncached_idx = 0
            for role in roles_in_span:
                cached_name = aoi_role_to_name.get((aoi_name, role))
                if cached_name is not None:
                    role_to_name[role] = cached_name
                    continue

                # Asignación random por span para roles nuevos del AOI.
                assigned_name = shuffled_names[uncached_idx % len(shuffled_names)]
                uncached_idx += 1

                role_to_name[role] = assigned_name
                aoi_role_to_name[(aoi_name, role)] = assigned_name

                if not allow_reuse:
                    global_used_names.add(assigned_name)

            # Aplicar mapeo dentro del span
            for atom in span.plots_atoms:
                new_characters = {}
                for role in atom.characters:
                    new_characters[role] = role_to_name.get(role, role)
                atom.characters = new_characters

        # Path random: sin info de Character.gender → inferir por nombre. text_generator
        # consume este side-channel para concordancia m/f en oraciones generadas.
        new_schema.character_genders = {name: infer_gender(name) for name in character_names}

        return new_schema

    def assign_names_by_attributes(
        self, schema: PlotSchema, characters: list[Character], allow_reuse: bool = True
    ) -> PlotSchema:
        """
        Asigna personajes a roles basándose en sus atributos de personalidad.

        Args:
            schema: PlotSchema con placeholders
            characters: Lista de personajes con atributos
            allow_reuse: Si True, permite que el mismo personaje aparezca en diferentes AOIs

        Returns:
            Nuevo PlotSchema con nombres asignados basados en atributos
        """
        if not characters:
            raise ValueError("Debe proporcionar al menos un personaje")

        # Crear copia profunda del schema
        new_schema = deepcopy(schema)

        # Rastrear nombres usados globalmente
        global_used_names = set()

        # Crear diccionario de AOIs
        aoi_dict = {aoi.name: aoi for aoi in list_of_aoi}

        # Procesar cada span por separado para mantener consistencia intra-span
        for span in new_schema.plots_span:
            aoi_name = span.axis_of_interest
            aoi = aoi_dict.get(aoi_name)
            if not aoi:
                raise ValueError(f"No se encontró el AOI: {aoi_name}")

            # Roles presentes en este span (según los atoms)
            roles_in_span = []
            for atom in span.plots_atoms:
                for role in atom.characters:
                    if role not in roles_in_span:
                        roles_in_span.append(role)

            # Personajes disponibles para este span
            available_chars = (
                [c for c in characters if c.name not in global_used_names] if not allow_reuse else characters
            )

            if not available_chars:
                available_chars = characters

            # Asignar personajes por rol maximizando calidad global en el span.
            role_to_name: dict[str, str] = {}
            role_to_character: dict[str, Character] = {}
            span_used_names: set[str] = set()

            logger.debug(
                "Asignando personajes en span",
                extra={"aoi": aoi_name, "span": span.name, "n_roles": len(roles_in_span)},
            )

            if len(available_chars) >= len(roles_in_span):
                try:
                    role_to_character = assign_roles_bipartite(roles_in_span, available_chars)
                except Exception:
                    # Hungarian falla en runtime (scipy crash, matriz degenerada): caemos
                    # a greedy en vez de tirar 500 al cliente. La calidad del matching baja
                    # pero el pipeline sigue.
                    logger.exception(
                        "Hungarian matching falló; fallback a greedy",
                        extra={"aoi": aoi_name, "span": span.name, "n_roles": len(roles_in_span)},
                    )
                    role_to_character = {}
                    for role in roles_in_span:
                        best_char = get_best_character_for_role(role, available_chars, span_used_names)
                        role_to_character[role] = best_char
                        span_used_names.add(best_char.name)
            else:
                # Si faltan personajes para cubrir todos los roles del span, mantener fallback greedy con reuso.
                for role in roles_in_span:
                    best_char = get_best_character_for_role(role, available_chars, span_used_names)
                    role_to_character[role] = best_char
                    span_used_names.add(best_char.name)

            for role in roles_in_span:
                assigned_char = role_to_character[role]
                role_to_name[role] = assigned_char.name

                role_profile = get_role_profile(role)
                role_weights = get_role_attribute_weights(role)
                distance = calculate_attribute_distance(assigned_char.attributes, role_profile, weights=role_weights)

                # Log estructurado para post-mortem de asignaciones (grep por
                # aoi/role/distance). Solo `debug` — no spamea logs de prod
                # salvo que `LOG_LEVEL=DEBUG` esté activo.
                logger.debug(
                    "Personaje asignado a rol",
                    extra={
                        "aoi": aoi_name,
                        "span": span.name,
                        "role": role,
                        "assigned_name": assigned_char.name,
                        "distance": round(distance, 2),
                        "role_profile": role_profile.model_dump(),
                        "char_profile": assigned_char.attributes.model_dump(),
                        "role_weights": role_weights,
                    },
                )

                if not allow_reuse:
                    global_used_names.add(assigned_char.name)

            # Aplicar el mapeo a todos los atoms del span
            for atom in span.plots_atoms:
                new_characters = {}
                for role in atom.characters:
                    new_characters[role] = role_to_name.get(role, role)
                atom.characters = new_characters

        # Path by_attributes: si el Character trae gender explícito, lo respetamos;
        # sino caemos a la inferencia heurística. text_generator consume este side-channel.
        new_schema.character_genders = {c.name: c.gender or infer_gender(c.name) for c in characters}

        return new_schema

    def get_character_summary(self, schema: PlotSchema) -> dict[str, dict[str, set]]:
        """
        Obtiene un resumen de qué personajes aparecen en cada AOI.

        Args:
            schema: PlotSchema a analizar

        Returns:
            Diccionario con formato:
            {
                "AOI_NAME": {
                    "role1": {"Alice", "Bob"},  # nombres que aparecen en ese rol
                    "role2": {"Charlie"}
                }
            }
        """
        summary = {}

        for span in schema.plots_span:
            aoi_name = span.axis_of_interest
            if aoi_name not in summary:
                summary[aoi_name] = {}

            for atom in span.plots_atoms:
                for role, character_name in atom.characters.items():
                    if role not in summary[aoi_name]:
                        summary[aoi_name][role] = set()
                    summary[aoi_name][role].add(character_name)

        # Convertir sets a listas para mejor visualización
        return {aoi: {role: sorted(names) for role, names in roles.items()} for aoi, roles in summary.items()}


def assign_character_names(
    schema: PlotSchema,
    names: list[str],
    allow_reuse: bool = True,
    seed: int | None = None,
) -> PlotSchema:
    """
    Función de conveniencia para asignar nombres rápidamente.

    Args:
        schema: PlotSchema con placeholders
        names: Lista de nombres de personajes
        allow_reuse: Permitir que el mismo nombre aparezca en diferentes AOIs
        seed: Semilla para reproducibilidad

    Returns:
        PlotSchema con nombres asignados

    Ejemplo:
        schema = create_plot_schema("My Story", ["JOURNEY", "CONFLICT"])
        schema_con_nombres = assign_character_names(
            schema,
            ["Alice", "Bob", "Charlie"],
            allow_reuse=True
        )
    """
    assigner = CharacterNameAssigner(seed=seed)
    return assigner.assign_names(schema, names, allow_reuse=allow_reuse)


def assign_character_names_by_attributes(
    schema: PlotSchema, characters: list[Character], allow_reuse: bool = True, seed: int | None = None
) -> PlotSchema:
    """
    Asigna personajes a un schema basándose en sus atributos de personalidad.

    Args:
        schema: PlotSchema con placeholders
        characters: Lista de personajes con atributos (Character objects)
        allow_reuse: Si True, permite que el mismo personaje aparezca en diferentes AOIs
        seed: Semilla para reproducibilidad (usado en caso de empates)

    Returns:
        PlotSchema con personajes asignados según sus atributos

    Ejemplo:
        from src.story_engine.aois.character_attributes import Character, CharacterAttributes

        characters = [
            Character(name="Alice", attributes=CharacterAttributes(
                valentia=5, bondad=4, astucia=3, maldad=1, carisma=5
            )),
            Character(name="Bob", attributes=CharacterAttributes(
                valentia=3, bondad=1, astucia=4, maldad=5, carisma=4
            ))
        ]

        schema = create_plot_schema("My Story", ["JOURNEY", "CONFLICT"])
        schema_con_personajes = assign_character_names_by_attributes(
            schema,
            characters,
            allow_reuse=True
        )
    """
    assigner = CharacterNameAssigner(seed=seed)
    return assigner.assign_names_by_attributes(schema, characters, allow_reuse=allow_reuse)

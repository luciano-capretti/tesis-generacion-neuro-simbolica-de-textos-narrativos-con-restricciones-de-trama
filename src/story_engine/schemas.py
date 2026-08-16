"""Schemas de entrada del engine narrativo.

`StoryRequest` vive acá (no en `src.api.global_schemas`) para que
`src.story_engine.modes.*` no tenga que importar nada de la capa HTTP.
R4.13.b/c: rompe el último acoplamiento inverso pendiente desde R3.4.

`src.api.global_schemas` re-exporta este símbolo para preservar los
imports históricos (`from src.api.global_schemas import StoryRequest`).
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator

from src.story_engine.aois.schemas import (
    CharacterDescriptionSchema,
    CharacterWithAttributesSchema,
)

# ──────────────────────────────────────────────────────────────────────────────
# SCHEMAS · engine narrativo (StoryRequest)
# ──────────────────────────────────────────────────────────────────────────────

# ── Constantes de dominio expuestas como tipos ────────────────────────────────
# Los Literal sirven para que (a) el HTTP layer rechace strings invalidos
# en 422 antes de llegar al service, y (b) el reader del schema sepa cuales
# son los valores posibles sin tener que grepear el codigo.

ModeId = Literal["0", "1", "2", "3", "4"]

# Modes que disparan interleaving comparison (5 estrategias x N candidatos).
# Re-exportado tambien desde generation_service como COMPARISON_MODES pero
# este es el lugar canonico (los tipos viven aca).
INTERLEAVING_MODES: frozenset[ModeId] = frozenset({"3", "4"})

# Estrategia simbólica de interleaving de plot spans (`aois/schema_generator.py`).
# La usan el plot-schema build del mode 1 (`plot_schema_strategy`) y el interleaving
# comparison de modes 3/4 (`interleaving_strategy`). En el mode 2 ya NO dirige la
# generación (el LLM planifica el schema): si llega, sólo se usa como estrategia del
# fallback determinístico. Son fields distintos en el contrato porque significan
# cosas diferentes y nunca coexisten en un mismo request.
InterleavingStrategy = Literal["sequential", "round_robin", "weighted_round_robin", "random", "llm"]

# Método interno de los modes 3/4 (`aoi_directo` default | `gramatica`). En el mode 2
# quedó sin uso tras pasar a planificación con LLM.
GenerationMethod = Literal["gramatica", "aoi_directo"]

# Origen del pedido (contadores en metrics).
SourceFlow = Literal["requerimiento", "evaluadores", "evaluator_public"]

# Politica de seleccion del best candidate cuando num_candidates > 1.
SelectionPolicy = Literal["mean", "weighted"]


class StoryRequest(BaseModel):
    """Body de POST /api/story.

    Aplica a los 5 modos de generacion. Cada mode usa un subset de los
    fields; los `Optional` son contrato real, no ruido. Validacion
    cross-field (ej. mode 4 requiere character_attributes) vive en el
    model_validator de abajo.
    """

    # ── Comunes a todos los modos ─────────────────────────────────────────────
    plot: str = Field(..., min_length=5)
    story_title: str | None = Field(
        default=None,
        max_length=200,
        description="Título o etiqueta corta para nombrar la corrida (timestamp + slug en disco)",
    )
    genre: str | None = None
    arc: str | None = None
    characters: list[str] = Field(default_factory=list)
    temperature: float | None = Field(default=None, ge=0, le=2)
    max_tokens: int | None = Field(default=None, gt=0)
    model: str | None = Field(default=None, description="Modelo LLM a usar")
    judge_model: str | None = Field(
        default=None,
        description="Modelo LLM evaluador (juez). Si es None se usa el default del servidor.",
    )
    mode: ModeId | None = Field(default=None, description="Modo de creación backend (0..4)")
    experiment_id: str | None = Field(default=None, description="Identificador de experimento opcional")
    num_candidates: int = Field(
        default=1,
        ge=1,
        description="Cantidad de candidatos a generar antes de seleccionar el mejor",
    )
    selection_policies: list[SelectionPolicy] | None = Field(
        default=None,
        description="Políticas de selección habilitadas: 'mean' (promedio) o 'weighted' (con pesos)",
    )
    weighted_policy_weights: dict[str, float] | None = Field(
        default=None,
        description="Pesos para policy weighted: novelty, sensicality, pragmaticality, "
        "desarrollo_personajes, cierre_resolucion (las 5 dimensiones del judge)",
    )
    source: SourceFlow | None = Field(
        default=None,
        description="Origen del pedido. Usado para contar por flujo (REQ-XXX / EV-XXX).",
    )

    # ── Modes 1/2 (plot schema generation) ────────────────────────────────────
    plot_schema_aois: list[str] | None = Field(
        default=None,
        description="AOIs para mode 1/2 (plot schema generation). Para mode 3/4 usar `interleaving_aois`.",
    )
    plot_schema_strategy: InterleavingStrategy | None = Field(
        default=None,
        description="Estrategia del plot schema build del mode 1. En mode 2 sólo dirige el fallback "
        "determinístico (la planificación la hace el LLM). Para mode 3/4 usar `interleaving_strategy`.",
    )
    generation_method: GenerationMethod | None = Field(
        default=None,
        description="Método interno de mode 3/4: 'aoi_directo' (default) o 'gramatica'. Sin uso en mode 2.",
    )

    # ── Modes 3/4 (interleaving comparison) ───────────────────────────────────
    interleaving_aois: list[str] | None = Field(
        default=None,
        description="Lista de Axis of Interest para mode 3/4 (interleaving comparison). Para mode 1/2 usar `plot_schema_aois`.",
    )
    interleaving_strategy: InterleavingStrategy | None = Field(
        default=None,
        description="Estrategia de interleaving para mode 3/4. Para mode 1/2 usar `plot_schema_strategy`.",
    )

    # ── Mode 3 (character descriptions) ───────────────────────────────────────
    character_descriptions: list[CharacterDescriptionSchema] | None = Field(
        default=None,
        description="Lista de personajes con descripción (opcional, especialmente útil en Modo 3)",
    )

    # ── Mode 4 (character attributes 1..5) ────────────────────────────────────
    character_attributes: list[CharacterWithAttributesSchema] | None = Field(
        default=None, description="Lista de personajes con atributos (para Modo 4)"
    )

    @model_validator(mode="after")
    def validate_character_descriptions_require_names(self) -> StoryRequest:
        if self.character_descriptions and not self.characters:
            raise ValueError("character_descriptions requiere personajes: enviá al menos un nombre en `characters`")

        if self.character_descriptions:
            valid_names = {name.strip() for name in self.characters if name.strip()}
            unknown_names = [item.name for item in self.character_descriptions if item.name.strip() not in valid_names]
            if unknown_names:
                raise ValueError(
                    "Hay descripciones sin personaje correspondiente en `characters`: " + ", ".join(unknown_names)
                )
        return self

    @model_validator(mode="after")
    def validate_pipeline_fields_exclusive(self) -> StoryRequest:
        """Cada mode usa SU pipeline; no aceptar el set del otro.

        Antes del rename (CO-1), el FE legacy hacia dual-write (mandaba
        `aoi_names` Y `aois` en mode 3/4) y el contrato lo toleraba; el
        BE consumia solo uno, el otro se grababa muerto en `request_json`.
        Eso era la deuda que el rename queria romper. Sin este validator,
        el bug "se ignora silenciosamente" sigue posible bajo otros nombres.

        Solo se enforza si `mode` esta seteado. Si mode es None (legacy
        clients raros que no envian el field) no se valida para no romper.
        """
        if self.mode in ("1", "2") and (self.interleaving_aois or self.interleaving_strategy):
            raise ValueError(
                f"mode {self.mode} usa plot_schema_*; no enviar interleaving_aois ni interleaving_strategy."
            )
        if self.mode in INTERLEAVING_MODES and (self.plot_schema_aois or self.plot_schema_strategy):
            raise ValueError(
                f"mode {self.mode} usa interleaving_*; no enviar plot_schema_aois ni plot_schema_strategy."
            )
        return self

    @model_validator(mode="after")
    def validate_mode34_require_interleaving_aois(self) -> StoryRequest:
        """Mode 3/4 hacen interleaving comparison; requieren al menos 1 AOI.

        El FE bloquea el boton "Generar" si no hay AOIs (Requerimiento.tsx:116
        y Evaluadores.tsx:113). Esta validacion atrapa requests directos a la
        API o jobs guardados que pierdan los AOIs por alguna razon, devolviendo
        422 con mensaje claro en vez de fallar adentro del LLM con error oscuro.

        NOTA: solo se valida si `mode` esta seteado. Si mode es None (legacy
        clients que no envian el field) no se enforza para no romper.
        """
        if self.mode in INTERLEAVING_MODES and not self.interleaving_aois:
            raise ValueError(
                f"mode {self.mode} (interleaving comparison) requiere al menos un AOI "
                "en el campo `interleaving_aois`. El FE deberia bloquear el envio; si "
                "llegaste aca, puede ser un job guardado con AOIs perdidos."
            )
        return self


__all__ = [
    "INTERLEAVING_MODES",
    "GenerationMethod",
    "InterleavingStrategy",
    "ModeId",
    "SelectionPolicy",
    "SourceFlow",
    "StoryRequest",
]

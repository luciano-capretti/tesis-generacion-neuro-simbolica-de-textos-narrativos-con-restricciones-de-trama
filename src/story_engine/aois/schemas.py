from typing import Literal

from pydantic import BaseModel, Field

# ──────────────────────────────────────────────────────────────────────────────
# SCHEMAS · AOI / PlotSchema / personajes
# ──────────────────────────────────────────────────────────────────────────────

Gender = Literal["m", "f", "x"]


class CharacterAttributesSchema(BaseModel):
    """Atributos de personalidad de un personaje (1-5)."""

    valentia: int = Field(ge=1, le=5)
    bondad: int = Field(ge=1, le=5)
    astucia: int = Field(ge=1, le=5)
    maldad: int = Field(ge=1, le=5)
    carisma: int = Field(ge=1, le=5)


class CharacterWithAttributesSchema(BaseModel):
    """Personaje con nombre y atributos."""

    name: str
    attributes: CharacterAttributesSchema
    description: str | None = None
    gender: Gender | None = Field(
        default=None,
        description="Género gramatical (m/f/x). Opcional, default None → masculino genérico.",
    )


class CharacterDescriptionSchema(BaseModel):
    """Personaje con nombre y descripcion (sin atributos)."""

    name: str
    description: str
    gender: Gender | None = Field(
        default=None,
        description="Género gramatical (m/f/x). Opcional, default None → masculino genérico.",
    )


class PlotAtom(BaseModel):
    name: str
    characters: dict[str, str]
    objects: dict[str, str]
    description: str


class PlotSpan(BaseModel):
    axis_of_interest: str
    name: str
    description: str
    plots_atoms: list[PlotAtom]


class PlotSchema(BaseModel):
    id: str
    name: str
    description: str
    plots_span: list[PlotSpan]
    character_genders: dict[str, Gender] | None = Field(
        default=None,
        description="Side-channel nombre→género para que text_generator pueda emitir oraciones con concordancia m/f. Lo populate character_assigner.",
    )


class AxisOfInterest(BaseModel):
    id: str
    name: str
    protagonist_role: str
    description: str
    roles: list[str]
    plot_spans: list[PlotSpan]

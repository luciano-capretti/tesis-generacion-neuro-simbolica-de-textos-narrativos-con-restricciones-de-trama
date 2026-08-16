"""HTTP schemas del dominio evaluation.

Centraliza los modelos que el router `/api/public/pairs` consume y devuelve.
Antes vivian inline en `src/api/routers/evaluator_public.py`; se extraen aca
para que (a) el dominio sea autocontenido y (b) sean reutilizables por tests
y otros consumers sin levantar todo el router.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from src.core.db.enums import PairType
from src.domains.evaluation.judge_dimensions import SCORE_MAX, SCORE_MIN

# ──────────────────────────────────────────────────────────────────────────────
# SCHEMAS · evaluation (evaluator-public)
# ──────────────────────────────────────────────────────────────────────────────

# Annotated[int, Field(ge=..., le=...)] reemplaza el legacy `conint(...)` que
# pydantic v2 implementa como factoria y mypy strict rechaza como anotacion.
_Score1to10 = Annotated[int, Field(ge=SCORE_MIN, le=SCORE_MAX)]
_Score1to5 = Annotated[int, Field(ge=1, le=5)]

# ── Inputs ────────────────────────────────────────────────────────────────────


class PublicCharacterAttrs(BaseModel):
    """Atributos de personalidad para modo 4. Valores enteros 1..5."""

    valentia: _Score1to5
    bondad: _Score1to5
    astucia: _Score1to5
    maldad: _Score1to5
    carisma: _Score1to5


class PublicCharacterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    attrs: PublicCharacterAttrs | None = None  # solo modo 4
    # Género gramatical explícito del FE. None → el assigner infiere por nombre.
    gender: Literal["m", "f", "x"] | None = None


# PairType ahora vive en src/core/db/enums.py como StrEnum y se importa arriba.
# Reexport para preservar import path historico de los consumers.
__all_pair_type__ = PairType


class PublicPairCreate(BaseModel):
    """POST /api/public/pairs — request body."""

    preset_id: str | None = None
    # Reserva sorteada en la landing (`GET /presets/next`). Si viene y sigue
    # abierta, fija la terna (preset/pair_type/modelo) del par; si no, fallback.
    reservation_id: str | None = None
    plot_override: str | None = Field(default=None, max_length=4000)
    characters_override: list[PublicCharacterIn] | None = None
    # Dev-only: forzar el pair_type en vez del sorteo aleatorio. Si viene set,
    # la respuesta incluye `debug` con los parametros efectivos de cada lado.
    # En el flujo publico real este campo nunca se manda -> respuesta blindada.
    pair_type: PairType | None = None


class RubricScores(BaseModel):
    """Rubrica humana, mismo shape que el LaaJ pero entera y obligatoria."""

    sensicality: _Score1to10
    novelty: _Score1to10
    pragmaticality: _Score1to10
    desarrollo_personajes: _Score1to10
    cierre_resolucion: _Score1to10


class EvaluatorTimingIn(BaseModel):
    """Timestamps client-reported de las dos pantallas del flujo del evaluador.

    Todos opcionales (best-effort): el browser los captura con un mismo reloj y los
    manda en el submit. El backend los guarda crudos; el análisis hace las cuentas.
    """

    time_init_config: datetime | None = None
    time_finish_config: datetime | None = None
    time_init_readevaluate: datetime | None = None
    time_finish_readevaluate: datetime | None = None


class PublicPairEvalIn(BaseModel):
    """POST /api/public/pairs/{id}/evaluation — body con scores A y B + timing."""

    scores_a: RubricScores
    scores_b: RubricScores
    timing: EvaluatorTimingIn | None = None


_SurveyAnswer = Annotated[str, Field(max_length=4000)]


class PublicPairSurveyIn(BaseModel):
    """POST /api/public/pairs/{id}/survey — 3 respuestas de texto, opcionales.

    Las `question_key` (`liked`/`disliked`/`comments`) son estables y semánticas;
    el texto de cada pregunta vive en i18n del FE. El servicio descarta las
    vacías/`None`.
    """

    liked: _SurveyAnswer | None = None
    disliked: _SurveyAnswer | None = None
    comments: _SurveyAnswer | None = None


# ── Outputs ───────────────────────────────────────────────────────────────────


class PublicStoryOut(BaseModel):
    text: str


# Debug dev-only del par (solo cuando se fuerza pair_type). Espeja
# `_extract_side_debug` + el dict de `pairs.py`; tiparlo acá evita el view-model
# hand-made del FE.


class PublicPairCharacterDescDebug(BaseModel):
    name: str
    description: str | None


class PublicPairCharacterAttrsDebug(BaseModel):
    name: str
    description: str | None
    valentia: int
    bondad: int
    astucia: int
    maldad: int
    carisma: int


class PublicPairSideDebug(BaseModel):
    mode: Literal["0", "3", "4"]
    plot_effective: str
    genre: str | None
    arc: str | None
    interleaving_aois: list[str]
    interleaving_strategy: str | None
    temperature: float | None
    character_descriptions: list[PublicPairCharacterDescDebug] | None
    character_attributes: list[PublicPairCharacterAttrsDebug] | None


class PublicPairSides(BaseModel):
    a: PublicPairSideDebug
    b: PublicPairSideDebug


class PublicPairDebug(BaseModel):
    pair_type: PairType
    preset_id: str | None
    sides: PublicPairSides


class PublicPairOut(BaseModel):
    """Response blindada al evaluador: NO leak de mode/preset/judge eval."""

    pair_id: uuid.UUID
    story_a: PublicStoryOut
    story_b: PublicStoryOut
    # Solo presente cuando el request envio `pair_type` (modo dev). Contiene
    # pair_type resuelto, preset_id y por lado: mode/aois/interleaving/temp/attrs.
    debug: PublicPairDebug | None = None


# Presets públicos (vista blindada: sin AOIs/temperature/interleaving/genre
# server-side). Espeja `list_public_presets()`.


class PublicPresetCharacterAttrs(BaseModel):
    # Sin bounds (a diferencia del input PublicCharacterAttrs): son valores ya
    # diseñados en el preset; el output no re-valida rangos.
    valentia: int
    bondad: int
    astucia: int
    maldad: int
    carisma: int


class PublicPresetCharacter(BaseModel):
    name: str
    description: str | None = None
    attrs: PublicPresetCharacterAttrs
    # Género pre-seteado en la config (no inferido); puede faltar en presets viejos.
    gender: Literal["m", "f"] | None = None


class PublicPresetOut(BaseModel):
    # Vista blindada (`list_public_presets`): NO expone genre/arc/interleaving/aois
    # (eso queda server-side). Solo id, label, plot y los personajes con attrs.
    id: str
    label: str
    plot: str
    characters: list[PublicPresetCharacter]


class PublicPresetsResponse(BaseModel):
    presets: list[PublicPresetOut]
    # Compat: el BE seguía devolviendo esta key (siempre None ahora). El balanceo
    # real vive en `/presets/next`.
    next_preset_id: str | None = None


class PublicNextPresetResponse(BaseModel):
    reservation_id: str | None = None
    preset_id: str | None = None
    next_preset_id: str | None = None


__all__ = [
    "EvaluatorTimingIn",
    "PairType",
    "PublicCharacterAttrs",
    "PublicCharacterIn",
    "PublicNextPresetResponse",
    "PublicPairCreate",
    "PublicPairDebug",
    "PublicPairEvalIn",
    "PublicPairOut",
    "PublicPairSurveyIn",
    "PublicPresetOut",
    "PublicPresetsResponse",
    "PublicStoryOut",
    "RubricScores",
]

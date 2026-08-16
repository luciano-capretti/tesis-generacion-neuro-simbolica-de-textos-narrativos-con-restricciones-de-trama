"""Regresión de `_serialize_suggestion_for_revision`.

El anchor de una sugerencia LLM vive en las columnas `anchor_start` /
`anchor_end` del modelo, no en un (inexistente) `target_anchor_json`. El código
viejo leía el atributo equivocado → AttributeError → 500 al listar el historial
de un documento cuya revisión venía de aceptar un refine. No había test que
pegara a ese path (las revisiones `author_kind=llm` eran 0 en la data real, pero
las sugerencias resueltas se linkean a revisiones `user`/`system`).
"""

from __future__ import annotations

import uuid

from src.api.routers.story import _serialize_suggestion_for_revision
from src.core.db.models import LlmTextSuggestion

# ──────────────────────────────────────────────────────────────────────────────
# TEST · revision suggestion serializer
# ──────────────────────────────────────────────────────────────────────────────


def test_serialize_suggestion_lee_anchor_de_columnas() -> None:
    sug = LlmTextSuggestion(
        id=uuid.uuid4(),
        original_text="texto viejo",
        proposed_text="texto nuevo",
        rationale="más claro",
        model="gpt-5.5",
        status="accepted",
        anchor_start=911,
        anchor_end=1388,
    )

    out = _serialize_suggestion_for_revision(sug)

    assert out is not None
    assert out.anchor.start == 911
    assert out.anchor.end == 1388
    assert out.status == "accepted"
    assert out.proposed_text == "texto nuevo"


def test_serialize_suggestion_none_es_none() -> None:
    assert _serialize_suggestion_for_revision(None) is None

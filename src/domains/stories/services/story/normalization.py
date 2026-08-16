"""Normalización de personajes y atributos para los modos 3 / 4.

Usado tanto por `presets.list_public_presets()` (vista pública del preset)
como por `pairs._build_request_for_pair_mode()` (construcción del request
de cada lado del par cross-modo).
"""

from __future__ import annotations

from typing import Any

from src.story_engine.aois.schemas import CharacterAttributesSchema

# ──────────────────────────────────────────────────────────────────────────────
# NORMALIZACIÓN · personajes / atributos (modos 3 / 4)
# ──────────────────────────────────────────────────────────────────────────────

# Valor por defecto de cada atributo del modo 4 (1-5). Se aplica cuando el
# preset / caller no especifica un valor concreto.
DEFAULT_M4_ATTRIBUTE = 3


def normalize_characters(raw: Any) -> list[dict[str, Any]]:
    """Acepta seed con characters como list[str] o list[{name, description, attributes?, gender?}]
    y devuelve siempre list[{name, description, attributes?, gender?}]. Preserva
    `attributes` si viene como dict para que mode 4 pueda usar los valores del preset,
    y `gender` ("m"/"f") si viene seteado en la config del preset."""
    out: list[dict[str, Any]] = []
    if not isinstance(raw, list):
        return out
    for x in raw:
        if isinstance(x, str):
            name = x.strip()
            if name:
                out.append({"name": name, "description": ""})
        elif isinstance(x, dict):
            name = str(x.get("name", "")).strip()
            if not name:
                continue
            desc = str(x.get("description") or "").strip()
            entry: dict[str, Any] = {"name": name, "description": desc}
            attrs = x.get("attributes")
            if isinstance(attrs, dict):
                entry["attributes"] = attrs
            gender = x.get("gender")
            if gender in ("m", "f"):
                entry["gender"] = gender
            out.append(entry)
    return out


def coerce_mode4_attrs(raw: Any) -> CharacterAttributesSchema:
    base = {
        "valentia": DEFAULT_M4_ATTRIBUTE,
        "bondad": DEFAULT_M4_ATTRIBUTE,
        "astucia": DEFAULT_M4_ATTRIBUTE,
        "maldad": DEFAULT_M4_ATTRIBUTE,
        "carisma": DEFAULT_M4_ATTRIBUTE,
    }
    if isinstance(raw, dict):
        for k in base:
            v = raw.get(k)
            if isinstance(v, (int, float)):
                base[k] = max(1, min(5, int(v)))
    return CharacterAttributesSchema(**base)

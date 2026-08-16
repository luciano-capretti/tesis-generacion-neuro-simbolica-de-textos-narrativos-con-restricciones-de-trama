"""Lectura cacheada de `evaluation/interleaving_experiments.json` + vista pública.

El archivo JSON se recarga automáticamente cuando cambia su mtime (permite
editarlo sin reiniciar el server). El mutex evita race conditions entre
requests concurrentes que toquen el cache al mismo tiempo.
"""

from __future__ import annotations

import json
import random
import threading
from pathlib import Path
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from src.core.db.models import StoryPair
from src.domains.stories.services.story.normalization import (
    coerce_mode4_attrs,
    normalize_characters,
)

# ──────────────────────────────────────────────────────────────────────────────
# PRESETS · cache de interleaving_experiments.json + vista pública
# ──────────────────────────────────────────────────────────────────────────────

# `parents[3]` sube de .../domains/stories/services/story/ hasta .../domains/;
# de ahí cuelga /evaluation/interleaving_experiments.json.
_PRESETS_PATH = Path(__file__).resolve().parents[3] / "evaluation" / "interleaving_experiments.json"
_PRESETS_CACHE: dict[str, Any] = {"mtime": None, "data": None}
# Mutex para evitar lecturas inconsistentes del cache cuando dos requests
# concurrentes intentan recargar el JSON al mismo tiempo (read+write no atomico).
_PRESETS_LOCK = threading.Lock()


def _load_presets() -> dict[str, Any]:
    """Carga `evaluation/interleaving_experiments.json` con cache por mtime.

    Permite editar el JSON sin reiniciar el server. Devuelve el dict completo
    (con `version`, `experiments`, etc.).
    """
    with _PRESETS_LOCK:
        mtime = _PRESETS_PATH.stat().st_mtime if _PRESETS_PATH.exists() else None
        if _PRESETS_CACHE["data"] is not None and _PRESETS_CACHE["mtime"] == mtime:
            cached: dict[str, Any] = _PRESETS_CACHE["data"]
            return cached
        if not _PRESETS_PATH.exists():
            raise RuntimeError(f"Preset file not found: {_PRESETS_PATH}")
        with _PRESETS_PATH.open("r", encoding="utf-8") as f:
            data: dict[str, Any] = json.load(f)
        _PRESETS_CACHE["data"] = data
        _PRESETS_CACHE["mtime"] = mtime
        return data


def get_preset_by_id(preset_id: str) -> dict[str, Any]:
    presets = _load_presets()
    for entry in presets.get("experiments", []):
        if entry.get("id") == preset_id:
            result: dict[str, Any] = entry
            return result
    raise HTTPException(status_code=404, detail=f"Preset desconocido: {preset_id}")


def pick_default_preset() -> dict[str, Any]:
    presets = _load_presets()
    experiments = presets.get("experiments") or []
    if not experiments:
        raise RuntimeError("No hay presets cargados en interleaving_experiments.json")
    first: dict[str, Any] = experiments[0]
    return first


def pick_balanced_preset(db: Session) -> dict[str, Any]:
    """Elige un preset balanceando uso historico en `story_pairs`.

    Calcula la cantidad de pares persistidos por preset_id y elige uno entre
    los menos usados (tie-break random). Presets nunca usados cuentan como 0
    y por lo tanto entran primero en la rotacion. La balanza es eventual:
    bajo carga concurrente dos requests pueden ver el mismo conteo y elegir
    el mismo preset; eso solo retrasa la convergencia, no la rompe."""
    presets = _load_presets()
    experiments = presets.get("experiments") or []
    if not experiments:
        raise RuntimeError("No hay presets cargados en interleaving_experiments.json")

    rows = db.execute(
        select(StoryPair.preset_id, func.count(StoryPair.id).label("n")).group_by(StoryPair.preset_id)
    ).all()
    counts: dict[str, int] = {str(r[0]): int(r[1]) for r in rows}

    min_count = min(counts.get(str(e.get("id")), 0) for e in experiments)
    candidates = [e for e in experiments if counts.get(str(e.get("id")), 0) == min_count]
    chosen: dict[str, Any] = random.choice(candidates)
    return chosen


def list_evaluator_presets() -> list[dict[str, Any]]:
    """Presets para el flujo logueado de /evaluadores (mode 3/4).

    Como /evaluadores deja al user elegir temperatura e interleaving_strategy,
    los 12 entries del JSON (3 plots x 2 temps x 2 strategies) se deduplican
    por plot: quedan 3 tramas unicas. Por cada plot se toma la primera variante
    (characters + interleaving_aois son identicos entre variantes del mismo
    plot, verificado).

    Devuelve plot + characters (name/role/attrs) + interleaving_aois.
    El user puede modificar todo en el form.
    """
    seen_plots: set[str] = set()
    out: list[dict[str, Any]] = []
    for entry in _load_presets().get("experiments", []):
        plot = (entry.get("plot") or "").strip()
        if not plot or plot in seen_plots:
            continue
        seen_plots.add(plot)
        raw_characters = normalize_characters(entry.get("characters"))
        characters: list[dict[str, Any]] = []
        for p in raw_characters:
            attrs_schema = coerce_mode4_attrs(p.get("attributes"))
            characters.append(
                {
                    "name": p["name"],
                    "description": p["description"],
                    "attrs": attrs_schema.model_dump(),
                }
            )
        out.append(
            {
                "id": entry.get("id"),
                "label": entry.get("title") or entry.get("id"),
                "plot": plot,
                "genre": entry.get("genre"),
                "arc": entry.get("arc"),
                "interleaving_aois": list(entry.get("interleaving_aois") or []),
                "characters": characters,
            }
        )
    return out


def list_public_presets() -> list[dict[str, Any]]:
    """Vista pública de los presets (sin AOIs, temperature, interleaving ni
    género; eso queda server-side).

    Como el `pair_type` (0v3 | 0v4 | 3v4) se sortea en el runtime, no se
    expone `mode` por preset: cualquier preset puede caer en cualquier modo,
    y por eso siempre devolvemos `characters` con sus `attrs` (los que diseñó
    el preset o defaults si faltan) para que el lado mode 4 los pueda usar.
    """
    out: list[dict[str, Any]] = []
    for entry in _load_presets().get("experiments", []):
        preset_id = entry.get("id")
        raw_characters = normalize_characters(entry.get("characters"))
        characters: list[dict[str, Any]] = []
        for p in raw_characters:
            attrs_schema = coerce_mode4_attrs(p.get("attributes"))
            character: dict[str, Any] = {
                "name": p["name"],
                "description": p["description"],
                "attrs": attrs_schema.model_dump(),
            }
            # Genero hardcodeado en la config del preset (no se infiere). El FE
            # lo usa para precargar el toggle m/f. Si falta, el FE lo deja sin
            # seleccionar y la generacion cae a su fallback de siempre.
            if p.get("gender") in ("m", "f"):
                character["gender"] = p["gender"]
            characters.append(character)
        out.append(
            {
                "id": preset_id,
                "label": entry.get("title") or preset_id,
                "plot": entry.get("plot", ""),
                "characters": characters,
            }
        )
    return out

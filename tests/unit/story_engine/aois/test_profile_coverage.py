"""Tests de cobertura de perfiles: todo role en characters={...} de un PlotAtom tiene perfil."""

from __future__ import annotations

from src.story_engine.aois.character_attributes import ROLE_ATTRIBUTE_PROFILES
from src.story_engine.aois.registry import list_of_aoi

# ──────────────────────────────────────────────────────────────────────────────
# TEST · profile coverage
# ──────────────────────────────────────────────────────────────────────────────


def _all_roles_in_aois() -> set[str]:
    """Recolecta roles (lowercase) presentes en characters={...} de cada PlotAtom."""
    roles: set[str] = set()
    for aoi in list_of_aoi:
        for span in aoi.plot_spans:
            for atom in span.plots_atoms:
                roles.update(role.lower() for role in atom.characters)
    return roles


def test_every_aoi_role_has_profile() -> None:
    missing = sorted(role for role in _all_roles_in_aois() if role not in ROLE_ATTRIBUTE_PROFILES)
    assert not missing, f"Roles usados en AOIs sin entrada en ROLE_ATTRIBUTE_PROFILES (caen al neutral): {missing}"

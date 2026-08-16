"""Tests de cobertura léxica: toda tupla (aoi, span, atom) real tiene entrada explícita en grammar.py."""

from __future__ import annotations

from src.story_engine.aois.grammar import OBJETOS_POR_ATOM, VERBOS_FEM_POR_ATOM, VERBOS_POR_ATOM, verbo
from src.story_engine.aois.registry import list_of_aoi

# ──────────────────────────────────────────────────────────────────────────────
# TEST · grammar coverage
# ──────────────────────────────────────────────────────────────────────────────


def _all_aoi_span_atom_tuples() -> list[tuple[str, str, str]]:
    """Expande list_of_aoi a tuplas (aoi_name, span_name, atom_name) reales."""
    tuples: list[tuple[str, str, str]] = []
    for aoi in list_of_aoi:
        for span in aoi.plot_spans:
            for atom in span.plots_atoms:
                tuples.append((aoi.name, span.name, atom.name))
    return tuples


def test_every_real_atom_has_verbo_entry() -> None:
    # Cada tupla real debe tener entrada con ambas formas sg+pl no vacías
    # (PR fix/grammar-verb-conjugation cierra A4 del audit).
    incomplete: list[tuple[tuple[str, str, str], str]] = []
    for t in _all_aoi_span_atom_tuples():
        entry = VERBOS_POR_ATOM.get(t)
        if entry is None:
            incomplete.append((t, "ausente"))
        elif not isinstance(entry, dict):
            incomplete.append((t, f"shape inesperado: {type(entry).__name__}"))
        elif not entry.get("sg"):
            incomplete.append((t, "sg ausente o vacío"))
        elif not entry.get("pl"):
            incomplete.append((t, "pl ausente o vacío"))
    assert not incomplete, f"Atoms reales con entrada incompleta en VERBOS_POR_ATOM: {incomplete}"


def test_every_real_atom_has_objeto_entry() -> None:
    # Presencia, no valor no-vacío: REPENTANCE y RAGS 2 RICHES tienen "" como objeto legítimo.
    missing = [t for t in _all_aoi_span_atom_tuples() if t not in OBJETOS_POR_ATOM]
    assert not missing, f"Atoms reales sin entrada explícita en OBJETOS_POR_ATOM: {missing}"


def test_grammar_has_no_dead_entries() -> None:
    # Dirección inversa: ninguna key del dict apunta a un (aoi, span, atom) que no existe.
    # Las keys 2-tupla (fallback por span) se ignoran si su (aoi, span) corresponde a algún
    # span real; si el aoi no existe en list_of_aoi, también se reporta como muerta.
    real_atoms = set(_all_aoi_span_atom_tuples())
    real_aoi_spans = {(a, s) for (a, s, _atom) in real_atoms}

    dead: list[tuple[str, ...]] = []
    for dict_name, d in (("VERBOS_POR_ATOM", VERBOS_POR_ATOM), ("OBJETOS_POR_ATOM", OBJETOS_POR_ATOM)):
        for key in d:
            if len(key) == 3:
                if key not in real_atoms:
                    dead.append((dict_name, *key))
            elif len(key) == 2:
                # Una key 2-tupla (fallback por span) debe corresponder a un (aoi, span) real.
                # Tightening de la review: chequear el span además del aoi (antes solo aoi).
                if key not in real_aoi_spans:
                    dead.append((dict_name, *key))
            else:
                dead.append((dict_name, *key))

    assert not dead, f"Entradas muertas (keys del dict que no mapean a atoms reales): {dead}"


def test_fem_entries_correspond_to_real_atoms() -> None:
    # Toda key de VERBOS_FEM_POR_ATOM debe ser una tupla (aoi, span, atom)
    # real del registry; sino es residuo de rename/typo.
    real_atoms = set(_all_aoi_span_atom_tuples())
    orphans = [k for k in VERBOS_FEM_POR_ATOM if k not in real_atoms]
    assert not orphans, f"VERBOS_FEM_POR_ATOM tiene keys huérfanas: {orphans}"


def test_a1_kidnapping_rescue_typo_fixed() -> None:
    # Regression: audit PR #62 A1. El typo "es rescado" iba literal al prompt LLM en
    # generation_method='gramatica'. Único test de valor literal: ancla el fix histórico
    # sin escalar a un dict-gold paralelo (overkill — ver notas.md de este spec).
    assert verbo("KIDNAPPING", "Rescue", "Rescue", number="sg") == "es rescatado"

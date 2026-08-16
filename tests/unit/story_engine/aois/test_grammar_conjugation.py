"""Tests de concordancia verbal de número (sg/pl) en grammar.py.

Cierra el item A4 de la auditoría del sistema de gramáticas (2026-05-19):
el verbo del léxico debe concordar en número con el sujeto de la oración
generada, sin que el LLM tenga que arreglarlo downstream.
"""

from __future__ import annotations

import pytest

from src.story_engine.aois.grammar import (
    VERBOS_FEM_POR_ATOM,
    VERBOS_POR_ATOM,
    Hero,
    interactiva_oracion,
    oracionMultipleSujetos,
    oracionUnicoSujeto,
    verbo,
)
from src.story_engine.aois.registry import list_of_aoi


def _all_aoi_span_atom_tuples() -> list[tuple[str, str, str]]:
    tuples: list[tuple[str, str, str]] = []
    for aoi in list_of_aoi:
        for span in aoi.plot_spans:
            for atom in span.plots_atoms:
                tuples.append((aoi.name, span.name, atom.name))
    return tuples


# ─── (a) Invariante parametrizado: sg != pl para todos los atoms reales ──


@pytest.mark.parametrize("tupla", _all_aoi_span_atom_tuples())
def test_sg_differs_from_pl(tupla: tuple[str, str, str]) -> None:
    entry = VERBOS_POR_ATOM[tupla]
    assert entry["sg"] != entry["pl"], (
        f"Atom {tupla} tiene sg == pl ({entry['sg']!r}); si el verbo es invariante "
        f"en español, agregar a una whitelist explícita con motivo documentado."
    )


@pytest.mark.parametrize("tupla", list(VERBOS_FEM_POR_ATOM.keys()))
def test_fem_differs_from_base_m(tupla: tuple[str, str, str]) -> None:
    fem = VERBOS_FEM_POR_ATOM[tupla]
    base = VERBOS_POR_ATOM[tupla]
    assert fem["sg"] != base["sg"], (
        f"Atom {tupla} tiene fem['sg'] == base['sg'] ({fem['sg']!r}); "
        f"si el verbo es invariante por género, removerlo de VERBOS_FEM_POR_ATOM."
    )
    assert fem["pl"] != base["pl"], (
        f"Atom {tupla} tiene fem['pl'] == base['pl'] ({fem['pl']!r}); "
        f"si el verbo es invariante por género, removerlo de VERBOS_FEM_POR_ATOM."
    )


# ─── (b) Invariantes del despachador interactiva_oracion ──────────────────


def test_dispatcher_len_1_is_singular() -> None:
    out = interactiva_oracion("JOURNEY", "Out", "Departure", [Hero("Ana")])
    assert verbo("JOURNEY", "Out", "Departure", number="sg") in out
    # El plural NO debe aparecer.
    assert verbo("JOURNEY", "Out", "Departure", number="pl") not in out


def test_dispatcher_len_2_singular_with_complement() -> None:
    out = interactiva_oracion("CONFLICT", "Struggle", "Struggle", [Hero("Ana"), Hero("Beto")])
    # Verbo en sg (Ana es el único sujeto; Beto va como complemento).
    # El negativo evita el substring trap: 'lucha' in 'luchan' es True, así
    # que sin el `pl not in out` un bug del dispatcher devolvería pl y el
    # test pasaría igual.
    assert verbo("CONFLICT", "Struggle", "Struggle", number="sg") in out
    assert verbo("CONFLICT", "Struggle", "Struggle", number="pl") not in out
    assert out.endswith("Beto.")


def test_dispatcher_len_3_plural_coordinated() -> None:
    out = interactiva_oracion(
        "SHIFTING LOVE", "FirstMeeting", "BoyMeetsGirl", [Hero("Ana"), Hero("Beto"), Hero("Cora")]
    )
    assert "Ana, Beto y Cora" in out
    assert verbo("SHIFTING LOVE", "FirstMeeting", "BoyMeetsGirl", number="pl") in out
    # Negativo: el sg no debe aparecer como token aislado. Usamos pattern
    # explícito porque 'conoce' es substring de 'conocen' (substring trap).
    assert " conoce " not in out and not out.endswith(" conoce.")


def test_dispatcher_len_4_plural_coordinated_no_cap() -> None:
    # Cierra bug latente del oracionMultipleSujetos viejo (cap a 3 sujetos):
    # ahora con 4+ heroes el sujeto coordinado incluye a todos.
    out = interactiva_oracion(
        "TASK", "TaskSet", "DifficultTask", [Hero("Ana"), Hero("Beto"), Hero("Cora"), Hero("Dora")]
    )
    assert "Ana, Beto, Cora y Dora" in out
    assert verbo("TASK", "TaskSet", "DifficultTask", number="pl") in out
    # Negativo: 'recibe' es substring de 'reciben'; chequear aislado.
    assert " recibe " not in out and not out.endswith(" recibe.")


def test_dispatcher_empty_raises() -> None:
    with pytest.raises(ValueError, match="al menos 1 hero"):
        interactiva_oracion("JOURNEY", "Out", "Departure", [])


# ─── (c) Golden tests literales — regression contra bugs históricos ──────


def test_a4_regression_kidnapping_rescue_plural() -> None:
    # Audit A4: con 3+ heroes el verbo debe estar en plural, no en singular.
    # Usar KIDNAPPING/Rescue porque también valida que A1 (PR #73) sigue cerrado.
    out = interactiva_oracion("KIDNAPPING", "Rescue", "Rescue", [Hero("Ana"), Hero("Beto"), Hero("Cora")])
    assert "son rescatados" in out
    assert "es rescatado" not in out


def test_simetric_regression_singular_with_originally_plural_only() -> None:
    # Las 4 entradas que ANTES estaban hardcodeadas en plural ('son impedidos',
    # 'logran convencer', 'intentan convencer', 'fracasan en casarse') ahora
    # tienen su forma sg curada. Llamarlas con 1 hero debe dar la forma sg.
    # Uso "Bruno" para que infer_gender devuelva 'm' (el PR de género agregó
    # inferencia en _effective_gender — "Aurelia" daría fem y el assert cambiaría).
    out = oracionUnicoSujeto("RELENTING GUARDIAN", "Obstacle", "UnrelentingGuardian", "Bruno")
    assert "es impedido" in out
    assert "son impedidos" not in out


def test_couple_wedding_relenting_preserves_2chars_semantic() -> None:
    # Para len==2, preservamos la semántica 'X verbo objeto Y' (Y como complemento).
    # Aquí la "pareja" Aurelia + Teo se renderea como Aurelia(sujeto) + Teo(complemento).
    out = interactiva_oracion("RELENTING GUARDIAN", "Joining", "Wedding", [Hero("Aurelia"), Hero("Teo")])
    assert "se casa" in out
    assert out.endswith("Teo.")


def test_wrapper_unico_sujeto_backcompat() -> None:
    assert oracionUnicoSujeto("JOURNEY", "Out", "Departure", "Ana") == "Ana parte hacia lo desconocido."


def test_wrapper_multiple_sujetos_backcompat() -> None:
    out = oracionMultipleSujetos("TASK", "TaskSet", "DifficultTask", "Ana", "Beto", "Cora")
    assert "Ana, Beto y Cora" in out
    assert "reciben" in out

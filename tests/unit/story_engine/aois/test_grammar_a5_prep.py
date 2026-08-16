"""Tests anti-preposición-colgante (A5).

Antes del PR: si un objeto del léxico era solo una preposición (`"por"`, `"con"`,
`"a"`...) o terminaba en preposición, y el dispatcher no inyectaba complemento
humano, la oración generada terminaba con la prep antes del punto:
`"Nora, Teo y Aurelia cambian de amor por."`.

Ahora `OBJETOS_POR_ATOM` separa `frase` (siempre se imprime) de
`prep_complemento` (sólo se imprime con complemento). Estos tests verifican
el invariante: ninguna oración generada por `interactiva_oracion` termina en
preposición colgante.
"""

from __future__ import annotations

import pytest

from src.story_engine.aois.grammar import OBJETOS_POR_ATOM, Hero, interactiva_oracion
from src.story_engine.aois.registry import list_of_aoi

# ──────────────────────────────────────────────────────────────────────────────
# TEST · grammar a5 prep
# ──────────────────────────────────────────────────────────────────────────────

_DANGLING_PREPS = ("por", "con", "a", "de", "para", "contra", "hacia", "hasta", "desde", "en")


def _all_aoi_span_atom_tuples() -> list[tuple[str, str, str]]:
    tuples: list[tuple[str, str, str]] = []
    for aoi in list_of_aoi:
        for span in aoi.plot_spans:
            for atom in span.plots_atoms:
                tuples.append((aoi.name, span.name, atom.name))
    return tuples


def _ends_with_prep(text: str) -> str | None:
    """Devuelve la prep si la oración termina en una; sino None."""
    stripped = text.rstrip(".").rstrip()
    last_token = stripped.rsplit(" ", 1)[-1].lower() if " " in stripped else stripped.lower()
    return last_token if last_token in _DANGLING_PREPS else None


@pytest.mark.parametrize("tupla", _all_aoi_span_atom_tuples())
def test_a5_no_dangling_prep_len_1(tupla: tuple[str, str, str]) -> None:
    aoi, span, atom = tupla
    out = interactiva_oracion(aoi, span, atom, [Hero("Ana")])
    prep = _ends_with_prep(out)
    assert prep is None, f"len=1 {tupla}: la oración termina en prep '{prep}': {out!r}"


@pytest.mark.parametrize("tupla", _all_aoi_span_atom_tuples())
def test_a5_no_dangling_prep_len_3(tupla: tuple[str, str, str]) -> None:
    aoi, span, atom = tupla
    out = interactiva_oracion(aoi, span, atom, [Hero("Ana"), Hero("Beto"), Hero("Cora")])
    prep = _ends_with_prep(out)
    assert prep is None, f"len=3 {tupla}: la oración termina en prep '{prep}': {out!r}"


def test_a5_complemento_engancha_prep_humano() -> None:
    """Cuando el atom tiene prep_complemento y hay complemento, la prep aparece entre objeto y complemento."""
    # KIDNAPPING/Abduction tiene prep_complemento='por'. Con 2 chars, complemento = heroes[1].
    out = interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Ana"), Hero("Teo")])
    assert "por Teo" in out, out


def test_a5_complemento_se_omite_prep_humano_si_no_hay_prep() -> None:
    """Cuando el atom NO tiene prep_complemento, el complemento se concatena sin prep extra."""
    # JOURNEY/Out/Departure tiene frase='hacia lo desconocido', prep_complemento=None.
    # Con 2 chars el complemento Teo se agrega sin prep (no es la semántica natural pero
    # confirma que no inventamos prep).
    out = interactiva_oracion("JOURNEY", "Out", "Departure", [Hero("Ana"), Hero("Teo")])
    assert out.endswith("Teo."), out


def test_a5_specific_regression_shifting_love_cambia_de_amor() -> None:
    """Caso histórico documentado en el audit: 'Nora, Teo y Aurelia cambian de amor por.' (sin complemento)."""
    out = interactiva_oracion(
        "SHIFTING LOVE",
        "LoveShift",
        "LoveShift",
        [Hero("Nora"), Hero("Teo"), Hero("Aurelia")],
    )
    assert "por" not in out.split()[-1].rstrip("."), f"prep colgante en: {out!r}"
    assert "cambian de amor" in out


def test_a5_shape_invariant() -> None:
    """Cada entrada de OBJETOS_POR_ATOM tiene la shape correcta."""
    for tupla, entry in OBJETOS_POR_ATOM.items():
        assert isinstance(entry, dict), f"{tupla}: no es dict"
        assert "frase" in entry, f"{tupla}: falta 'frase'"
        assert "prep_complemento" in entry, f"{tupla}: falta 'prep_complemento'"
        assert entry["prep_complemento"] is None or isinstance(entry["prep_complemento"], str), (
            f"{tupla}: prep_complemento debe ser None o str"
        )

"""Tests de concordancia de género (m/f) en grammar.py.

Cierra el follow-up de PR #76 (A4 cerró número sg/pl; este PR cierra género).
Verifica:
    - sg/pl femenino se usan cuando el Hero tiene gender='f'.
    - Regla clásica del español: plural mixto → masculino genérico.
    - 'x' y None colapsan a masculino.
    - Override explícito > inferencia heurística.
    - Verbos invariantes (parte/lucha/conoce) preservan forma con cualquier género.
"""

from __future__ import annotations

from src.story_engine.aois.grammar import Hero, infer_gender, interactiva_oracion

# ─── Goldens de género en oraciones generadas ────────────────────────────


def test_singular_female_uses_fem_form() -> None:
    out = interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Aurelia", "f")])
    assert "es secuestrada" in out, out
    assert "es secuestrado" not in out, out


def test_singular_male_uses_masc_form() -> None:
    out = interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Teo", "m")])
    assert "es secuestrado" in out, out
    assert "es secuestrada" not in out, out


def test_plural_all_female_uses_fem_form() -> None:
    out = interactiva_oracion(
        "KIDNAPPING",
        "Rescue",
        "Rescue",
        [Hero("Aurelia", "f"), Hero("Nora", "f"), Hero("Sofía", "f")],
    )
    assert "son rescatadas" in out, out
    assert "son rescatados" not in out, out


def test_plural_all_male_uses_masc_form() -> None:
    out = interactiva_oracion(
        "KIDNAPPING",
        "Rescue",
        "Rescue",
        [Hero("Teo", "m"), Hero("Bruno", "m"), Hero("Luis", "m")],
    )
    assert "son rescatados" in out, out
    assert "son rescatadas" not in out, out


def test_plural_mixed_uses_masculine_generic() -> None:
    """Regla clásica español: al menos un m → masculino genérico."""
    out = interactiva_oracion(
        "KIDNAPPING",
        "Rescue",
        "Rescue",
        [Hero("Aurelia", "f"), Hero("Teo", "m"), Hero("Nora", "f")],
    )
    assert "son rescatados" in out, out
    assert "son rescatadas" not in out, out


# ─── Asimetría len==2: el género del primer hero decide ──────────────────


def test_len_2_uses_first_hero_gender_f_then_m() -> None:
    """len==2: el género del sujeto principal (heroes[0]) decide, no heroes[1]."""
    out = interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Aurelia", "f"), Hero("Teo", "m")])
    assert "es secuestrada" in out, out
    assert "es secuestrado" not in out, out
    assert out.endswith("Teo."), out


def test_len_2_uses_first_hero_gender_m_then_f() -> None:
    """Caso inverso: si heroes[0] es m, el verbo va en m aunque heroes[1] sea f."""
    out = interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Teo", "m"), Hero("Aurelia", "f")])
    assert "es secuestrado" in out, out
    assert "es secuestrada" not in out, out
    assert out.endswith("Aurelia."), out


# ─── Inferencia desde gender=None (consistencia dispatcher ↔ text_generator) ──


def test_dispatcher_with_none_gender_infers_from_name() -> None:
    """Hero(name) sin gender infiere via _effective_gender (consistente con text_generator)."""
    # Aurelia inferiría 'f' por NAMES_TO_GENDER → verbo en fem.
    out = interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Aurelia")])
    assert "es secuestrada" in out, out


# ─── Inferencia heurística (infer_gender) ───────────────────────────────


def test_inference_known_name_aurelia_is_f() -> None:
    assert infer_gender("Aurelia") == "f"


def test_inference_known_name_teo_is_m() -> None:
    assert infer_gender("Teo") == "m"


def test_inference_unknown_endswith_a_is_f() -> None:
    assert infer_gender("Maritza") == "f"


def test_inference_unknown_default_is_m() -> None:
    assert infer_gender("Xavier") == "m"


# ─── Override explícito > inferencia ─────────────────────────────────────


def test_explicit_gender_overrides_inference() -> None:
    """Aurelia inferiría 'f', pero gender='m' explícito gana."""
    out = interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Aurelia", "m")])
    assert "es secuestrado" in out, out
    assert "es secuestrada" not in out, out


# ─── 'x' y None colapsan a m ─────────────────────────────────────────────


def test_x_gender_uses_masculine() -> None:
    out = interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Alex", "x")])
    assert "es secuestrado" in out, out


def test_none_gender_uses_masculine() -> None:
    out = interactiva_oracion("KIDNAPPING", "Abduction", "Abduction", [Hero("Alex", None)])
    assert "es secuestrado" in out, out


# ─── Verbos invariantes preservan forma con cualquier género ─────────────


def test_invariant_verb_does_not_change_by_gender() -> None:
    """JOURNEY/Out/Departure no tiene entry en VERBOS_FEM_POR_ATOM (verbo invariante)."""
    out_f = interactiva_oracion("JOURNEY", "Out", "Departure", [Hero("Aurelia", "f")])
    out_m = interactiva_oracion("JOURNEY", "Out", "Departure", [Hero("Teo", "m")])
    assert "parte" in out_f and "parte" in out_m


def test_invariant_plural_verb_does_not_change_by_gender() -> None:
    """JOURNEY/Back/Return plural: 'parten' es invariante."""
    out_f = interactiva_oracion(
        "JOURNEY", "Back", "Return", [Hero("Aurelia", "f"), Hero("Nora", "f"), Hero("Sofía", "f")]
    )
    out_m = interactiva_oracion("JOURNEY", "Back", "Return", [Hero("Teo", "m"), Hero("Bruno", "m"), Hero("Luis", "m")])
    assert "regresan" in out_f and "regresan" in out_m

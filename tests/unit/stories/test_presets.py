"""Tests del cache + dedup de los presets de interleaving."""

from __future__ import annotations

from src.domains.stories.services.story.presets import (
    list_evaluator_presets,
    list_public_presets,
)

# ──────────────────────────────────────────────────────────────────────────────
# TEST · presets
# ──────────────────────────────────────────────────────────────────────────────


def test_evaluator_presets_dedupes_by_plot() -> None:
    """El JSON tiene 12 entries = 3 plots x 2 temps x 2 strategies. El endpoint
    de /evaluadores deduplica por plot porque el form maneja temp y strategy
    aparte: el user ve 3 tramas, no 12."""
    presets = list_evaluator_presets()
    assert len(presets) == 3
    plots = {p["plot"] for p in presets}
    assert len(plots) == 3, "plots tienen que ser todos distintos"


def test_evaluator_presets_shape_has_interleaving_aois_and_attrs() -> None:
    """Contrato consumido por Evaluadores.tsx / Requerimiento.tsx: cada preset
    trae characters con attrs mode 4 + interleaving_aois (que el FE pisa en el
    form al aplicar el preset)."""
    presets = list_evaluator_presets()
    assert presets, "fixture sanity"
    for p in presets:
        assert p["id"], "id non-empty"
        assert p["plot"], "plot non-empty"
        assert isinstance(p["interleaving_aois"], list)
        assert p["interleaving_aois"], "todo preset trae al menos 1 AOI"
        assert p["characters"], "todo preset trae characters"
        for c in p["characters"]:
            assert c["name"], "character con name"
            assert set(c["attrs"]) == {
                "valentia",
                "bondad",
                "astucia",
                "maldad",
                "carisma",
            }


def test_public_presets_strips_aois_and_strategy() -> None:
    """Regresion: /evaluadores y /api/public/presets devuelven sets distintos.
    El publico NO debe exponer interleaving_aois (evita sesgo en el evaluador
    anonimo). Ambos endpoints leen el mismo JSON pero filtran distinto."""
    public = list_public_presets()
    assert public, "fixture sanity"
    for p in public:
        assert "interleaving_aois" not in p
        assert "interleaving_strategy" not in p
        assert "temperature" not in p


def test_public_presets_carry_hardcoded_character_gender() -> None:
    """El genero viene pre-seteado en la config del preset (no se infiere) para
    que el FE precargue el toggle m/f. Contrato consumido por presetToOverrides
    en el evaluador publico."""
    public = list_public_presets()
    assert public, "fixture sanity"
    for p in public:
        for c in p["characters"]:
            assert c.get("gender") in ("m", "f"), f"{c['name']} sin gender m/f"

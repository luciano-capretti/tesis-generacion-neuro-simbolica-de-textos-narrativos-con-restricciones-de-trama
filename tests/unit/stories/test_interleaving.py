"""Tests-guardrail de las constantes de interleaving.

La logica de cada estrategia es interna a `generate_story_with_llm_completion`
y se cubre end-to-end en `test_generation_service.py` con LLM mockeado.
Aca verificamos las invariantes que NO pueden cambiar sin coordinar con FE +
docs:

- 5 estrategias exactas (FE lista esto en /modes y en preset overrides).
- Solo modes 3 y 4 disparan la comparacion interleaving.
"""

from __future__ import annotations

from src.domains.stories.services.story.generation_service import (
    COMPARISON_MODES,
    INTERLEAVING_COMPARISON_STRATEGIES,
)

# ──────────────────────────────────────────────────────────────────────────────
# TEST · interleaving
# ──────────────────────────────────────────────────────────────────────────────


def test_interleaving_strategies_are_exactly_five() -> None:
    assert len(INTERLEAVING_COMPARISON_STRATEGIES) == 5


def test_interleaving_strategies_match_documented_names() -> None:
    """Cambiar estos nombres requiere migracion del FE + presets JSON + docs."""
    assert set(INTERLEAVING_COMPARISON_STRATEGIES) == {
        "sequential",
        "round_robin",
        "weighted_round_robin",
        "random",
        "llm",
    }


def test_comparison_modes_are_3_and_4_only() -> None:
    """Modes 0/1/2 hacen generacion simple sin comparison_payload."""
    assert frozenset({"3", "4"}) == COMPARISON_MODES


def test_comparison_modes_do_not_include_simple_modes() -> None:
    for mode in ("0", "1", "2"):
        assert mode not in COMPARISON_MODES

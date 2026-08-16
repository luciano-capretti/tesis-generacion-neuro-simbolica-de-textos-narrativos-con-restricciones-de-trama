"""Tests de PlotSchemaGenerator: estrategias de interleaving + integración LLM mockeada."""

from __future__ import annotations

import pytest

from src.story_engine.aois.schema_generator import (
    WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS,
    PlotSchemaGenerator,
    create_plot_schema,
)
from src.story_engine.aois.schemas import AxisOfInterest, PlotAtom, PlotSpan


def _span(aoi_name: str, name: str) -> PlotSpan:
    return PlotSpan(
        axis_of_interest=aoi_name,
        name=name,
        description=f"{name} desc",
        plots_atoms=[PlotAtom(name=f"{name}_atom", characters={"hero": "hero"}, objects={}, description="d")],
    )


def _aoi(name: str, n_spans: int) -> AxisOfInterest:
    return AxisOfInterest(
        id=name.lower().replace(" ", "_"),
        name=name,
        protagonist_role="hero",
        description=f"{name} desc",
        roles=["hero"],
        plot_spans=[_span(name, f"{name}_s{i}") for i in range(n_spans)],
    )


# ─── sequential ───────────────────────────────────────────────────


def test_sequential_concatenates_in_order() -> None:
    aois = [_aoi("A", 2), _aoi("B", 3)]
    gen = PlotSchemaGenerator(available_aois=aois)
    schema = gen.generate_schema("S", ["A", "B"], interleaving_strategy="sequential")
    names = [s.name for s in schema.plots_span]
    assert names == ["A_s0", "A_s1", "B_s0", "B_s1", "B_s2"]


# ─── round_robin ──────────────────────────────────────────────────


def test_round_robin_interleaves_one_per_turn() -> None:
    aois = [_aoi("A", 3), _aoi("B", 2)]
    gen = PlotSchemaGenerator(available_aois=aois)
    schema = gen.generate_schema("S", ["A", "B"], interleaving_strategy="round_robin")
    names = [s.name for s in schema.plots_span]
    # A,B,A,B,A (B se agota antes)
    assert names == ["A_s0", "B_s0", "A_s1", "B_s1", "A_s2"]


# ─── weighted_round_robin ─────────────────────────────────────────


def test_weighted_round_robin_respects_weights(monkeypatch: pytest.MonkeyPatch) -> None:
    # Forzar pesos conocidos: A=2, B=1.
    monkeypatch.setattr(
        "src.story_engine.aois.schema_generator.WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS",
        {"A": 2},
    )
    aois = [_aoi("A", 4), _aoi("B", 2)]
    gen = PlotSchemaGenerator(available_aois=aois)
    schema = gen.generate_schema("S", ["A", "B"], interleaving_strategy="weighted_round_robin")
    names = [s.name for s in schema.plots_span]
    # Turno 1: A toma 2 (A_s0,A_s1) → B toma 1 (B_s0). Turno 2: A_s2,A_s3 → B_s1.
    assert names == ["A_s0", "A_s1", "B_s0", "A_s2", "A_s3", "B_s1"]


def test_weighted_round_robin_default_weight_is_one() -> None:
    # AOI sin entrada en WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS → peso 1 (== round_robin).
    aois = [_aoi("UNREGISTERED_AOI_X", 2), _aoi("UNREGISTERED_AOI_Y", 2)]
    gen = PlotSchemaGenerator(available_aois=aois)
    schema = gen.generate_schema(
        "S", ["UNREGISTERED_AOI_X", "UNREGISTERED_AOI_Y"], interleaving_strategy="weighted_round_robin"
    )
    names = [s.name for s in schema.plots_span]
    assert names == [
        "UNREGISTERED_AOI_X_s0",
        "UNREGISTERED_AOI_Y_s0",
        "UNREGISTERED_AOI_X_s1",
        "UNREGISTERED_AOI_Y_s1",
    ]


def test_weighted_round_robin_aoi_weights_keys_match_registry() -> None:
    # Los 4 nombres hardcoded deben matchear AOIs reales (case-sensitive).
    from src.story_engine.aois.registry import list_of_aoi

    registry_names = {aoi.name for aoi in list_of_aoi}
    for weighted_name in WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS:
        assert weighted_name in registry_names, (
            f"'{weighted_name}' en WEIGHTED_ROUND_ROBIN_AOI_WEIGHTS no existe en el registry"
        )


# ─── random ───────────────────────────────────────────────────────


def test_random_preserves_intra_aoi_order() -> None:
    aois = [_aoi("A", 3), _aoi("B", 3)]
    gen = PlotSchemaGenerator(available_aois=aois)
    schema = gen.generate_schema("S", ["A", "B"], interleaving_strategy="random")
    names = [s.name for s in schema.plots_span]
    # Cada AOI debe aparecer en su orden interno aunque se mezcle con otros.
    a_order = [n for n in names if n.startswith("A_")]
    b_order = [n for n in names if n.startswith("B_")]
    assert a_order == ["A_s0", "A_s1", "A_s2"]
    assert b_order == ["B_s0", "B_s1", "B_s2"]
    assert len(names) == 6


# ─── strategy validation ──────────────────────────────────────────


def test_unknown_strategy_raises() -> None:
    aois = [_aoi("A", 1)]
    gen = PlotSchemaGenerator(available_aois=aois)
    with pytest.raises(ValueError, match="no reconocida"):
        gen.generate_schema("S", ["A"], interleaving_strategy="parallel")


def test_parallel_strategy_was_removed() -> None:
    # Smoke: la string "parallel" no debe figurar en la lista de estrategias del docstring.
    aois = [_aoi("A", 1)]
    gen = PlotSchemaGenerator(available_aois=aois)
    with pytest.raises(ValueError):
        gen.generate_schema("S", ["A"], interleaving_strategy="parallel")


def test_unknown_aoi_raises() -> None:
    gen = PlotSchemaGenerator(available_aois=[_aoi("A", 1)])
    with pytest.raises(ValueError, match="no encontrado"):
        gen.generate_schema("S", ["INVENTED_XYZ"])


def test_generate_schema_rejects_empty_aoi_names() -> None:
    gen = PlotSchemaGenerator(available_aois=[_aoi("A", 1)])
    with pytest.raises(ValueError, match="vacío"):
        gen.generate_schema("S", [])


def test_generate_schema_rejects_duplicate_aoi_names() -> None:
    gen = PlotSchemaGenerator(available_aois=[_aoi("A", 2)])
    with pytest.raises(ValueError, match=r"duplicados: \['A'\]"):
        gen.generate_schema("S", ["A", "A"])


# ─── LLM strategy (mocked) ────────────────────────────────────────


class _FakeLLMResponse:
    def __init__(self, payload: str) -> None:
        self._payload = payload

    def generate(self, prompt: str, temperature: float = 0.2) -> str:  # noqa: ARG002
        return self._payload


def test_llm_strategy_orders_by_returned_ids(monkeypatch: pytest.MonkeyPatch) -> None:
    aois = [_aoi("A", 2), _aoi("B", 2)]
    # El LLM nos devuelve un orden específico embebido en texto + JSON array.
    fake_response = 'Aquí va el orden:\n["B::0", "A::0", "B::1", "A::1"]\nlisto.'

    def _fake_builder(provider: str) -> _FakeLLMResponse:  # noqa: ARG001
        return _FakeLLMResponse(fake_response)

    monkeypatch.setattr(
        "src.story_engine.aois.schema_generator.build_client_by_provider",
        _fake_builder,
    )
    gen = PlotSchemaGenerator(available_aois=aois)
    schema = gen.generate_schema("S", ["A", "B"], interleaving_strategy="llm")
    names = [s.name for s in schema.plots_span]
    assert names == ["B_s0", "A_s0", "B_s1", "A_s1"]


def test_llm_strategy_completes_missing_ids_at_end(monkeypatch: pytest.MonkeyPatch) -> None:
    aois = [_aoi("A", 2), _aoi("B", 1)]
    # El LLM solo devuelve 1 de 3 ids → los faltantes se appendean al final.
    fake_response = '["A::0"]'

    def _fake_builder(provider: str) -> _FakeLLMResponse:  # noqa: ARG001
        return _FakeLLMResponse(fake_response)

    monkeypatch.setattr(
        "src.story_engine.aois.schema_generator.build_client_by_provider",
        _fake_builder,
    )
    gen = PlotSchemaGenerator(available_aois=aois)
    schema = gen.generate_schema("S", ["A", "B"], interleaving_strategy="llm")
    names = [s.name for s in schema.plots_span]
    # A_s0 primero (lo devolvió el LLM), luego A_s1 y B_s0 (faltantes en orden de declaración).
    assert names[0] == "A_s0"
    assert set(names[1:]) == {"A_s1", "B_s0"}
    assert len(names) == 3


# ─── create_plot_schema convenience ───────────────────────────────


def test_create_plot_schema_uses_registry() -> None:
    # Smoke contra el registry real (AOIs publicados).
    schema = create_plot_schema("Smoke", ["JOURNEY", "CONFLICT"], strategy="sequential")
    assert schema.name == "Smoke"
    assert len(schema.plots_span) > 0

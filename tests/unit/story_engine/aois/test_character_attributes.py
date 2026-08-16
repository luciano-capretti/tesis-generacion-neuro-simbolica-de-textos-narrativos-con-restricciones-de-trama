"""Tests de character_attributes: perfiles, pesos, distancia ponderada, matching bipartito."""

from __future__ import annotations

import pytest

from src.story_engine.aois.character_attributes import (
    ATTRIBUTE_NAMES,
    DEFAULT_ROLE_PROFILE,
    ROLE_ATTRIBUTE_PROFILES,
    ROLE_ATTRIBUTE_WEIGHTS,
    Character,
    CharacterAttributes,
    assign_roles_bipartite,
    calculate_attribute_distance,
    get_best_character_for_role,
    get_role_attribute_weights,
    get_role_profile,
)


def _char(name: str, **attrs: int) -> Character:
    defaults = dict.fromkeys(ATTRIBUTE_NAMES, 3)
    defaults.update(attrs)
    return Character(name=name, attributes=CharacterAttributes(**defaults))


# ─── get_role_profile ─────────────────────────────────────────────


def test_get_role_profile_known_role_returns_profile() -> None:
    assert get_role_profile("tested") is ROLE_ATTRIBUTE_PROFILES["tested"]


def test_get_role_profile_case_insensitive() -> None:
    assert get_role_profile("TESTED") is ROLE_ATTRIBUTE_PROFILES["tested"]


def test_get_role_profile_unknown_role_returns_default() -> None:
    assert get_role_profile("nonexistent_role_xyz") is DEFAULT_ROLE_PROFILE


# ─── get_role_attribute_weights ───────────────────────────────────


def test_get_role_weights_unknown_returns_all_ones() -> None:
    weights = get_role_attribute_weights("nonexistent_role_xyz")
    assert weights == dict.fromkeys(ATTRIBUTE_NAMES, 1.0)


def test_get_role_weights_known_merges_with_defaults() -> None:
    weights = get_role_attribute_weights("tested")
    # tested define los 5; el merge no debe perder ninguna key.
    assert set(weights.keys()) == set(ATTRIBUTE_NAMES)
    assert weights == ROLE_ATTRIBUTE_WEIGHTS["tested"]


# ─── calculate_attribute_distance ─────────────────────────────────


def test_distance_identical_attrs_is_zero() -> None:
    attrs = CharacterAttributes(valentia=3, bondad=3, astucia=3, maldad=3, carisma=3)
    assert calculate_attribute_distance(attrs, attrs) == 0.0


def test_distance_default_weights_is_euclidean() -> None:
    a = CharacterAttributes(valentia=1, bondad=1, astucia=1, maldad=1, carisma=1)
    b = CharacterAttributes(valentia=2, bondad=2, astucia=2, maldad=2, carisma=2)
    # Cada delta=1, suma=5, sqrt(5)
    assert calculate_attribute_distance(a, b) == pytest.approx(5**0.5)


def test_distance_weight_zero_ignores_attribute() -> None:
    a = CharacterAttributes(valentia=1, bondad=3, astucia=3, maldad=3, carisma=3)
    b = CharacterAttributes(valentia=5, bondad=3, astucia=3, maldad=3, carisma=3)
    weights = {"valentia": 0.0, "bondad": 1.0, "astucia": 1.0, "maldad": 1.0, "carisma": 1.0}
    assert calculate_attribute_distance(a, b, weights=weights) == 0.0


def test_distance_negative_weight_clamped_to_zero() -> None:
    a = CharacterAttributes(valentia=1, bondad=3, astucia=3, maldad=3, carisma=3)
    b = CharacterAttributes(valentia=5, bondad=3, astucia=3, maldad=3, carisma=3)
    weights = {"valentia": -10.0, "bondad": 1.0, "astucia": 1.0, "maldad": 1.0, "carisma": 1.0}
    assert calculate_attribute_distance(a, b, weights=weights) == 0.0


# ─── get_best_character_for_role ──────────────────────────────────


def test_get_best_character_picks_closest() -> None:
    hero_like = _char("Alice", valentia=5, bondad=4, astucia=3, maldad=1, carisma=4)
    villain_like = _char("Bob", valentia=4, bondad=1, astucia=4, maldad=5, carisma=3)
    chosen = get_best_character_for_role("tested", [hero_like, villain_like])
    assert chosen.name == "Alice"


def test_get_best_character_respects_used_set() -> None:
    hero_like = _char("Alice", valentia=5, bondad=4, astucia=3, maldad=1, carisma=4)
    other = _char("Bob", valentia=4, bondad=4, astucia=3, maldad=1, carisma=4)
    chosen = get_best_character_for_role("tested", [hero_like, other], used_characters={"Alice"})
    assert chosen.name == "Bob"


def test_get_best_character_allows_reuse_when_all_used() -> None:
    hero_like = _char("Alice", valentia=5, bondad=4, astucia=3, maldad=1, carisma=4)
    chosen = get_best_character_for_role("tested", [hero_like], used_characters={"Alice"})
    assert chosen.name == "Alice"


# ─── assign_roles_bipartite ───────────────────────────────────────


def test_bipartite_empty_roles_returns_empty() -> None:
    assert assign_roles_bipartite([], [_char("A")]) == {}


def test_bipartite_no_characters_raises() -> None:
    with pytest.raises(ValueError):
        assign_roles_bipartite(["tested"], [])


def test_bipartite_insufficient_characters_raises() -> None:
    with pytest.raises(ValueError):
        assign_roles_bipartite(["tested", "pursuer"], [_char("A")])


def test_bipartite_assigns_unique_characters_per_role() -> None:
    chars = [
        _char("Alice", valentia=5, bondad=4, astucia=3, maldad=1, carisma=4),
        _char("Bob", valentia=4, bondad=1, astucia=4, maldad=5, carisma=3),
    ]
    assignment = assign_roles_bipartite(["tested", "pursuer"], chars)
    assert set(assignment.keys()) == {"tested", "pursuer"}
    assigned_names = {c.name for c in assignment.values()}
    assert len(assigned_names) == 2  # sin repetición
    assert assignment["tested"].name == "Alice"
    assert assignment["pursuer"].name == "Bob"


def test_bipartite_optimizes_total_cost_over_greedy() -> None:
    # Caso clásico: greedy elige óptimo local pero rompe global.
    # tested perfil: valentia=4, bondad=4, astucia=4. pursuer perfil: maldad=5, astucia=3.
    # Alice encaja bien como tested; Bob encaja mucho mejor como pursuer que como tested.
    # Hungarian debe preferir Alice→tested + Bob→pursuer (mínimo costo global).
    alice = _char("Alice", valentia=4, bondad=4, astucia=3, maldad=2, carisma=3)
    bob = _char("Bob", valentia=3, bondad=1, astucia=4, maldad=5, carisma=3)
    assignment = assign_roles_bipartite(["tested", "pursuer"], [alice, bob])
    assert assignment["tested"].name == "Alice"
    assert assignment["pursuer"].name == "Bob"


def test_bipartite_more_characters_than_roles_uses_subset() -> None:
    # n_chars > n_roles: scipy devuelve asignación óptima usando todos los roles
    # y un subconjunto de personajes; no debe romper ni dejar roles sin asignar.
    alice = _char("Alice", valentia=5, bondad=4, astucia=3, maldad=1, carisma=4)
    bob = _char("Bob", valentia=4, bondad=1, astucia=4, maldad=5, carisma=3)
    charlie = _char("Charlie", valentia=2, bondad=2, astucia=2, maldad=2, carisma=2)
    assignment = assign_roles_bipartite(["tested", "pursuer"], [alice, bob, charlie])
    assert set(assignment.keys()) == {"tested", "pursuer"}
    assigned_names = {c.name for c in assignment.values()}
    assert len(assigned_names) == 2  # sin repetición
    assert assignment["tested"].name == "Alice"
    assert assignment["pursuer"].name == "Bob"


def test_bipartite_scales_to_large_pools() -> None:
    # Hungarian (linear_sum_assignment) escala a pools grandes sin necesidad del
    # fallback greedy que existía cuando se usaba DP+bitmask con cota n_chars≤15.
    chars = [_char(f"C{i}", valentia=(i % 5) + 1) for i in range(20)]
    assignment = assign_roles_bipartite(["tested", "pursuer", "rescuer"], chars)
    assert set(assignment.keys()) == {"tested", "pursuer", "rescuer"}
    assigned = {c.name for c in assignment.values()}
    assert len(assigned) == 3  # asignación sin repetición

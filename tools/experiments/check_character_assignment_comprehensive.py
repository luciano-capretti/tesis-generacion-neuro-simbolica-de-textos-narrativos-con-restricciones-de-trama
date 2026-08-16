"""Chequeo comprensivo del sistema de asignacion de personajes.

Muestra y valida:
1) Distancia ponderada y efecto de los pesos por rol.
2) Seleccion local con get_best_character_for_role y exclusion por usados.
3) Diferencia entre greedy local y matching bipartito global.
4) Impacto de lru_cache en un solver equivalente (menos llamadas, mismo resultado).
"""

from __future__ import annotations

import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from functools import lru_cache

from src.story_engine.aois.character_attributes import (
    Character,
    CharacterAttributes,
    assign_roles_bipartite,
    calculate_attribute_distance,
    get_best_character_for_role,
    get_role_attribute_weights,
    get_role_profile,
)

# ──────────────────────────────────────────────────────────────────────────────
# EXPERIMENTOS · asignación de personajes
# ──────────────────────────────────────────────────────────────────────────────


def _mk(name: str, v: int, b: int, a: int, m: int, c: int) -> Character:
    return Character(
        name=name,
        attributes=CharacterAttributes(valentia=v, bondad=b, astucia=a, maldad=m, carisma=c),
    )


def _assignment_cost(assignment: dict[str, Character]) -> float:
    total = 0.0
    for role, char in assignment.items():
        profile = get_role_profile(role)
        weights = get_role_attribute_weights(role)
        total += calculate_attribute_distance(char.attributes, profile, weights=weights)
    return total


def _print_distance_breakdown(role: str, char: Character) -> None:
    profile = get_role_profile(role)
    weights = get_role_attribute_weights(role)
    attrs = ("valentia", "bondad", "astucia", "maldad", "carisma")

    print(f"    Desglose {char.name} vs rol={role}:")
    weighted_sum = 0.0
    for attr in attrs:
        char_val = getattr(char.attributes, attr)
        role_val = getattr(profile, attr)
        delta = char_val - role_val
        w = weights[attr]
        contrib = w * (delta**2)
        weighted_sum += contrib
        print(f"      - {attr:8s} char={char_val} ideal={role_val} delta={delta:+d} peso={w:.2f} contrib={contrib:.3f}")
    print(f"      => suma_ponderada={weighted_sum:.3f}, distancia={weighted_sum**0.5:.3f}")


def _greedy_assign_no_reuse(roles: list[str], chars: list[Character]) -> dict[str, Character]:
    used: set[str] = set()
    out: dict[str, Character] = {}
    for role in roles:
        best = get_best_character_for_role(role, chars, used)
        out[role] = best
        used.add(best.name)
    return out


def section_1_weighted_distance() -> None:
    print("\n" + "=" * 88)
    print("1) Distancia ponderada: un atributo importante penaliza mas")

    role = "villain"
    profile = get_role_profile(role)
    weights = get_role_attribute_weights(role)

    # Caso armado para mostrar flip por pesos:
    # - X falla en maldad (atributo muy pesado para villain)
    # - Y falla en bondad (atributo poco pesado para villain)
    x = _mk("X_mal_maldad", 4, 1, 4, 2, 4)
    y = _mk("Y_mal_bondad", 4, 5, 4, 5, 4)

    uniform = {k: 1.0 for k in ("valentia", "bondad", "astucia", "maldad", "carisma")}
    dx_u = calculate_attribute_distance(x.attributes, profile, weights=uniform)
    dy_u = calculate_attribute_distance(y.attributes, profile, weights=uniform)
    dx_w = calculate_attribute_distance(x.attributes, profile, weights=weights)
    dy_w = calculate_attribute_distance(y.attributes, profile, weights=weights)

    print(f"Rol: {role}")
    print(f"Pesos del rol: {weights}")
    print(f"Sin pesos (todos=1): {x.name}={dx_u:.3f}, {y.name}={dy_u:.3f}")
    print(f"Con pesos de rol:      {x.name}={dx_w:.3f}, {y.name}={dy_w:.3f}")
    _print_distance_breakdown(role, x)
    _print_distance_breakdown(role, y)

    assert dx_u < dy_u, "En uniforme, X deberia quedar mas cerca que Y"
    assert dy_w < dx_w, "Con pesos de villain, Y deberia pasar a ser mejor que X"
    print("[OK] Se verifica que los pesos cambian la preferencia de matching.")


def section_2_best_character_and_used_filter() -> None:
    print("\n" + "=" * 88)
    print("2) get_best_character_for_role: mejor candidato local y filtro de usados")

    role = "hero"
    chars = [
        _mk("Ana", 5, 4, 3, 1, 5),
        _mk("Bruno", 4, 4, 3, 1, 4),
        _mk("Carla", 2, 2, 3, 4, 2),
    ]

    best_no_used = get_best_character_for_role(role, chars)
    best_with_used = get_best_character_for_role(role, chars, used_characters={best_no_used.name})

    print(f"Rol: {role}")
    print("Candidatos:")
    for c in chars:
        d = calculate_attribute_distance(c.attributes, get_role_profile(role), get_role_attribute_weights(role))
        print(f"  - {c.name:6s} distancia={d:.3f}")

    print(f"Mejor sin usados: {best_no_used.name}")
    print(f"Mejor excluyendo {best_no_used.name}: {best_with_used.name}")
    _print_distance_breakdown(role, best_no_used)
    _print_distance_breakdown(role, best_with_used)

    assert best_no_used.name != best_with_used.name
    print("[OK] El filtro de usados evita duplicar personaje cuando hay alternativa.")


def section_3_bipartite_vs_greedy() -> None:
    print("\n" + "=" * 88)
    print("3) Greedy local vs matching bipartito global")

    roles = ["hero", "villain", "victim"]
    rnd = random.Random(20260518)

    # Buscamos automaticamente un caso donde el global supere al greedy.
    found_case: tuple[list[Character], dict[str, Character], dict[str, Character]] | None = None

    for _ in range(5000):
        chars = [
            _mk(
                name=f"P{i}",
                v=rnd.randint(1, 5),
                b=rnd.randint(1, 5),
                a=rnd.randint(1, 5),
                m=rnd.randint(1, 5),
                c=rnd.randint(1, 5),
            )
            for i in range(5)
        ]
        greedy = _greedy_assign_no_reuse(roles, chars)
        bipartite = assign_roles_bipartite(roles, chars)
        if _assignment_cost(bipartite) + 1e-9 < _assignment_cost(greedy):
            found_case = (chars, greedy, bipartite)
            break

    assert found_case is not None, "No se encontro caso donde bipartite supere al greedy"

    chars, greedy, bipartite = found_case
    greedy_cost = _assignment_cost(greedy)
    bip_cost = _assignment_cost(bipartite)

    print("Roles:", roles)
    print("Personajes del caso encontrado:")
    for c in chars:
        a = c.attributes
        print(f"  - {c.name}: V={a.valentia} B={a.bondad} A={a.astucia} M={a.maldad} C={a.carisma}")

    print("\nAsignacion greedy (local):")
    for role in roles:
        print(f"  {role:7s} -> {greedy[role].name}")
    print(f"Costo total greedy: {greedy_cost:.3f}")

    print("\nAsignacion bipartita (global):")
    for role in roles:
        print(f"  {role:7s} -> {bipartite[role].name}")
    print(f"Costo total bipartito: {bip_cost:.3f}")

    print("\\nMatriz de costos (distancia por rol/personaje):")
    header = "role\\char".ljust(12) + " ".join(f"{c.name:>8s}" for c in chars)
    print(header)
    for role in roles:
        row = [f"{role:12s}"]
        profile = get_role_profile(role)
        weights = get_role_attribute_weights(role)
        for c in chars:
            d = calculate_attribute_distance(c.attributes, profile, weights=weights)
            row.append(f"{d:8.3f}")
        print(" ".join(row))

    print("\\nDesglose por rol (greedy):")
    for role in roles:
        _print_distance_breakdown(role, greedy[role])

    print("\\nDesglose por rol (bipartito):")
    for role in roles:
        _print_distance_breakdown(role, bipartite[role])

    assert bip_cost <= greedy_cost + 1e-9
    assert bip_cost < greedy_cost
    print("[OK] Se muestra un caso real donde el optimo global mejora al greedy.")


def section_4_lru_cache_impact() -> None:
    print("\n" + "=" * 88)
    print("4) Efecto de lru_cache en solver tipo assign_roles_bipartite")

    rnd = random.Random(7)
    n_roles = 6
    n_chars = 10
    cost_matrix = [[rnd.uniform(0.0, 10.0) for _ in range(n_chars)] for _ in range(n_roles)]

    calls_no_cache = 0

    def solve_no_cache(role_idx: int, used_mask: int) -> float:
        nonlocal calls_no_cache
        calls_no_cache += 1
        if role_idx == n_roles:
            return 0.0

        best = float("inf")
        for char_idx in range(n_chars):
            if used_mask & (1 << char_idx):
                continue
            total = cost_matrix[role_idx][char_idx] + solve_no_cache(role_idx + 1, used_mask | (1 << char_idx))
            if total < best:
                best = total
        return best

    calls_with_cache = 0

    @lru_cache(maxsize=None)
    def solve_with_cache(role_idx: int, used_mask: int) -> float:
        nonlocal calls_with_cache
        calls_with_cache += 1
        if role_idx == n_roles:
            return 0.0

        best = float("inf")
        for char_idx in range(n_chars):
            if used_mask & (1 << char_idx):
                continue
            total = cost_matrix[role_idx][char_idx] + solve_with_cache(role_idx + 1, used_mask | (1 << char_idx))
            if total < best:
                best = total
        return best

    res_no_cache = solve_no_cache(0, 0)
    res_with_cache = solve_with_cache(0, 0)
    cache_info = solve_with_cache.cache_info()

    print(f"Resultado sin cache: {res_no_cache:.6f}")
    print(f"Resultado con cache: {res_with_cache:.6f}")
    print(f"Llamadas sin cache: {calls_no_cache}")
    print(f"Llamadas con cache: {calls_with_cache}")
    print(
        "cache_info: "
        f"hits={cache_info.hits}, misses={cache_info.misses}, currsize={cache_info.currsize}, maxsize={cache_info.maxsize}"
    )

    assert abs(res_no_cache - res_with_cache) < 1e-9
    assert calls_with_cache < calls_no_cache
    print("[OK] Mismo resultado, muchas menos llamadas gracias a lru_cache.")


def section_5_cache_trace_small() -> None:
    print("\\n" + "=" * 88)
    print("5) Traza paso a paso de cache (demo chica y legible)")

    roles = ["hero", "villain", "victim"]
    chars = [
        _mk("A", 5, 4, 3, 1, 5),
        _mk("B", 4, 1, 4, 5, 4),
        _mk("C", 2, 4, 2, 1, 2),
        _mk("D", 3, 3, 3, 3, 3),
    ]
    n_roles = len(roles)
    n_chars = len(chars)

    cost_matrix = []
    for role in roles:
        profile = get_role_profile(role)
        weights = get_role_attribute_weights(role)
        cost_matrix.append([calculate_attribute_distance(c.attributes, profile, weights=weights) for c in chars])

    print("Roles:", roles)
    print("Chars:", [c.name for c in chars])
    print("Cost matrix:")
    print("  role\\char  " + "  ".join(c.name for c in chars))
    for i, role in enumerate(roles):
        print("  " + role.ljust(10) + " " + "  ".join(f"{cost_matrix[i][j]:.2f}" for j in range(n_chars)))

    memo: dict[tuple[int, int], tuple[float, tuple[int, ...]]] = {}
    hits = 0
    misses = 0

    def solve_trace(role_idx: int, used_mask: int, depth: int = 0) -> tuple[float, tuple[int, ...]]:
        nonlocal hits, misses
        indent = "  " * depth
        key = (role_idx, used_mask)
        if key in memo:
            hits += 1
            print(f"{indent}[HIT] estado={key} -> costo={memo[key][0]:.3f}")
            return memo[key]

        misses += 1
        print(f"{indent}[MISS] estado={key}")
        if role_idx == n_roles:
            memo[key] = (0.0, ())
            print(f"{indent}  base -> (0.0, ())")
            return memo[key]

        best_cost = float("inf")
        best_assignment: tuple[int, ...] = ()

        for char_idx in range(n_chars):
            if used_mask & (1 << char_idx):
                print(f"{indent}  skip char={chars[char_idx].name} (ya usado)")
                continue

            tail_cost, tail_assign = solve_trace(role_idx + 1, used_mask | (1 << char_idx), depth + 1)
            total = cost_matrix[role_idx][char_idx] + tail_cost
            print(
                f"{indent}  try role={roles[role_idx]} -> {chars[char_idx].name} "
                f"cost={cost_matrix[role_idx][char_idx]:.3f} + tail={tail_cost:.3f} = {total:.3f}"
            )
            if total < best_cost:
                best_cost = total
                best_assignment = (char_idx,) + tail_assign
                print(f"{indent}    new best: costo={best_cost:.3f}, asign={best_assignment}")

        memo[key] = (best_cost, best_assignment)
        print(f"{indent}=> guarda estado={key} costo={best_cost:.3f} asign={best_assignment}")
        return memo[key]

    total_cost, char_indices = solve_trace(0, 0)
    result = {roles[i]: chars[char_indices[i]].name for i in range(len(char_indices))}

    print("\nResultado demo:")
    print(f"  asignacion={result}")
    print(f"  costo_total={total_cost:.3f}")
    print(f"  cache hits={hits}, misses={misses}, estados_guardados={len(memo)}")


def main() -> int:
    print("Iniciando chequeo comprensivo de asignacion de personajes...")
    section_1_weighted_distance()
    section_2_best_character_and_used_filter()
    section_3_bipartite_vs_greedy()
    section_4_lru_cache_impact()
    section_5_cache_trace_small()
    print("\nTodo OK. El flujo completo quedo validado y explicado con datos concretos.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

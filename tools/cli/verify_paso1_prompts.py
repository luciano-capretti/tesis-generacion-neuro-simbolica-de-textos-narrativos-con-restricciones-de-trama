"""Verificación de prompts de generación de cuento (Pasos 1 y 2).

Chequea que todos los modos:
  (Paso 1) no dejen placeholders sin sustituir;
  (Paso 2) compartan el scaffolding XML-tagged: <rules>,
           <creative_objective> y <output_format> byte-idénticos entre
           los 5 modos. Modo 0 no debe tener <background> ni <structure>;
           modos 1-4 deben tener ambos.

Corre dentro del container con:
    docker compose exec -e PYTHONPATH=/app web python /app/scripts/verify_paso1_prompts.py
"""

from __future__ import annotations

import re
import sys
from typing import Any

from src.api.global_schemas import (
    CharacterAttributesSchema,
    CharacterDescriptionSchema,
    CharacterWithAttributesSchema,
    StoryRequest,
)

# ──────────────────────────────────────────────────────────────────────────────
# CLI · verificación de prompts (Pasos 1-2)
# ──────────────────────────────────────────────────────────────────────────────

PLACEHOLDER_RE = re.compile(
    r"\{(ambiente|nonce|plot_schema|genre_section|characters_section|texto_gramatica|data|src.story_engine.aois)\}"
)


def _extract_block(prompt: str, tag: str) -> str | None:
    """Devuelve el contenido (sin tags) del primer bloque <tag>...</tag>."""
    pattern = rf"<{tag}(?:\s[^>]*)?>(.*?)</{tag}>"
    m = re.search(pattern, prompt, re.DOTALL)
    return m.group(1) if m else None


def _has_block(prompt: str, tag: str) -> bool:
    return _extract_block(prompt, tag) is not None


class CapturingClient:
    """Cliente LLM falso que devuelve un cuento dummy y captura el prompt."""

    def __init__(self) -> None:
        self.last_prompt: str | None = None
        self.last_system: str | None = None

    def generate(
        self,
        prompt: str,
        *,
        system_prompt: str | None = None,
        temperature: float = 0.7,
        max_tokens: int | None = None,
    ) -> str:
        self.last_prompt = prompt
        self.last_system = system_prompt
        return "Cuento dummy."

    def generate_completion(
        self,
        prompt: str,
        *,
        system_prompt: str | None = None,
        temperature: float = 0.7,
        max_tokens: int | None = None,
    ) -> dict[str, Any]:
        self.last_prompt = prompt
        self.last_system = system_prompt
        return {"text": "Cuento dummy.", "usage": {}, "model": "fake"}


def _base_request(**overrides: Any) -> StoryRequest:
    payload = {
        "plot": "Una niña encuentra un mapa antiguo en el desván.",
        "genre": "aventura",
        "characters": ["Lucía", "Don Tomás"],
    }
    payload.update(overrides)
    return StoryRequest(**payload)


def build_mode0() -> tuple[str, str]:
    from src.story_engine.modes.mode0 import create_prompt_mode0

    return create_prompt_mode0(_base_request(arc="exposición-conflicto-resolución"))


def build_mode1() -> tuple[str, str]:
    from src.story_engine.modes.mode1 import create_prompt_mode1

    return create_prompt_mode1(_base_request(plot_schema_aois=["DONOR", "CONFLICT"]))


def build_mode2_gramatica() -> tuple[str, str]:
    from src.story_engine.modes.mode2 import generate_story_mode2

    data = _base_request(
        plot_schema_aois=["DONOR", "CONFLICT"],
        generation_method="gramatica",
    )
    client = CapturingClient()
    generate_story_mode2(data, client)
    return client.last_system or "", client.last_prompt or ""


def build_mode2_aoi() -> tuple[str, str]:
    from src.story_engine.modes.mode2 import generate_story_mode2

    data = _base_request(
        plot_schema_aois=["DONOR", "CONFLICT"],
        generation_method="aoi_directo",
    )
    client = CapturingClient()
    generate_story_mode2(data, client)
    return client.last_system or "", client.last_prompt or ""


def _run_mode_via_modes(generation_method: str, *, mode: str) -> tuple[str, str]:
    import src.story_engine.modes.modes as modes_mod
    from src.llm import get_client as _real_get_client

    captured = CapturingClient()
    modes_mod.get_client = lambda *_a, **_k: captured  # type: ignore[assignment]
    try:
        if mode == "3":
            data = _base_request(
                aois=["DONOR", "CONFLICT"],
                interleaving_strategy="random",
                generation_method=generation_method,
                character_descriptions=[
                    CharacterDescriptionSchema(name="Lucía", description="curiosa y valiente"),
                ],
            )
            modes_mod._generate_mode_3(data)
        elif mode == "4":
            data = _base_request(
                aois=["DONOR", "CONFLICT"],
                interleaving_strategy="random",
                generation_method=generation_method,
                character_attributes=[
                    CharacterWithAttributesSchema(
                        name="Lucía",
                        attributes=CharacterAttributesSchema(valentia=5, bondad=4, astucia=4, maldad=1, carisma=4),
                        description="curiosa",
                    ),
                    CharacterWithAttributesSchema(
                        name="Don Tomás",
                        attributes=CharacterAttributesSchema(valentia=3, bondad=5, astucia=4, maldad=1, carisma=3),
                    ),
                ],
            )
            modes_mod._generate_mode_4(data)
        else:
            raise AssertionError(mode)
    finally:
        modes_mod.get_client = _real_get_client  # type: ignore[assignment]
    return captured.last_system or "", captured.last_prompt or ""


def build_mode3_aoi() -> tuple[str, str]:
    return _run_mode_via_modes("aoi_directo", mode="3")


def build_mode3_gramatica() -> tuple[str, str]:
    return _run_mode_via_modes("gramatica", mode="3")


def build_mode4_aoi() -> tuple[str, str]:
    return _run_mode_via_modes("aoi_directo", mode="4")


def build_mode4_gramatica() -> tuple[str, str]:
    return _run_mode_via_modes("gramatica", mode="4")


def main() -> int:
    paths: dict[str, tuple[str, str]] = {
        "mode0": build_mode0(),
        "mode1": build_mode1(),
        "mode2_gramatica": build_mode2_gramatica(),
        "mode2_aoi": build_mode2_aoi(),
        "mode3_aoi": build_mode3_aoi(),
        "mode3_gramatica": build_mode3_gramatica(),
        "mode4_aoi": build_mode4_aoi(),
        "mode4_gramatica": build_mode4_gramatica(),
    }

    print("=" * 70)
    print("CHECK 1 — placeholders sin sustituir")
    print("=" * 70)
    failures: list[str] = []
    for name, (system, user) in paths.items():
        bad = sorted(set(PLACEHOLDER_RE.findall(user)))
        bad_sys = sorted(set(PLACEHOLDER_RE.findall(system or "")))
        if bad or bad_sys:
            failures.append(name)
            print(f"  ❌ {name}: prompt={bad} system={bad_sys}")
        else:
            print(f"  ✅ {name}")

    print("\n" + "=" * 70)
    print("CHECK 2 — system prompt idéntico entre los 5 modos")
    print("=" * 70)
    systems = {name: sys for name, (sys, _) in paths.items()}
    distinct_systems = set(systems.values())
    if len(distinct_systems) == 1:
        print(f"  ✅ todos comparten el mismo SYSTEM ({len(next(iter(distinct_systems)))} chars)")
    else:
        failures.append("system_mismatch")
        print(f"  ❌ {len(distinct_systems)} versiones de SYSTEM distintas:")
        for name, sys_text in systems.items():
            print(f"     · {name}: {sys_text[:80]!r}")

    print("\n" + "=" * 70)
    print("CHECK 3 — <rules>, <creative_objective>, <output_format> idénticos entre modos")
    print("=" * 70)
    for tag in ("rules", "creative_objective", "output_format"):
        blocks = {name: _extract_block(user, tag) for name, (_, user) in paths.items()}
        # <rules> contiene el nonce, que cambia por request → comparar con
        # nonce normalizado.
        if tag == "rules":
            nonce_re = re.compile(r"USER_DATA_(BEGIN|END)_[0-9a-f]{8}")
            blocks = {n: nonce_re.sub(r"USER_DATA_\1_<NONCE>", b or "") for n, b in blocks.items()}
        distinct = set(blocks.values())
        if None in distinct:
            failures.append(f"{tag}_missing")
            missing = [n for n, b in blocks.items() if b is None]
            print(f"  ❌ <{tag}> faltante en: {missing}")
        elif len(distinct) == 1:
            print(f"  ✅ <{tag}> idéntico en los {len(blocks)} modos")
        else:
            failures.append(f"{tag}_mismatch")
            print(f"  ❌ <{tag}> tiene {len(distinct)} variantes")
            for name, b in blocks.items():
                head = (b or "")[:60].replace("\n", " ")
                print(f"     · {name}: {head!r}")

    print("\n" + "=" * 70)
    print("CHECK 4 — Mode 0 no tiene <background> ni <structure>; modos 1-4 sí")
    print("=" * 70)
    for name, (_, user) in paths.items():
        has_bg = _has_block(user, "background")
        has_struct = _has_block(user, "structure")
        if name == "mode0":
            if has_bg or has_struct:
                failures.append(f"{name}_should_be_bare")
                print(f"  ❌ {name}: bg={has_bg} structure={has_struct} (debe no tener ninguno)")
            else:
                print(f"  ✅ {name}: sin background ni structure")
        else:
            if has_bg and has_struct:
                print(f"  ✅ {name}: background y structure presentes")
            else:
                failures.append(f"{name}_missing_blocks")
                print(f"  ❌ {name}: bg={has_bg} structure={has_struct} (debe tener ambos)")

    print("\n" + "=" * 70)
    print("RESUMEN")
    print("=" * 70)
    if failures:
        print(f"  ❌ FAIL: {failures}")
        return 1
    print("  ✅ todos los chequeos pasaron")
    return 0


if __name__ == "__main__":
    sys.exit(main())

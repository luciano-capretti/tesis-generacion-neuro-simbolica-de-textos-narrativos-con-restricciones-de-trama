"""Dump del prompt completo armado para cada modo (sin LLM real).
Uso interno para inspección — no usado por la app.
"""

from __future__ import annotations

import sys

from src.api.global_schemas import (
    CharacterAttributesSchema,
    CharacterWithAttributesSchema,
    StoryRequest,
)

# ──────────────────────────────────────────────────────────────────────────────
# CLI · dump de prompts por modo
# ──────────────────────────────────────────────────────────────────────────────


class CapturingClient:
    def __init__(self) -> None:
        self.last_prompt = None
        self.last_system = None

    def generate(self, prompt, *, system_prompt=None, **kw):
        self.last_prompt = prompt
        self.last_system = system_prompt
        return "x"

    def generate_completion(self, prompt, *, system_prompt=None, **kw):
        self.last_prompt = prompt
        self.last_system = system_prompt
        return {"text": "x", "usage": {}, "model": "fake"}


def dump_mode4_aoi_directo() -> None:
    import src.story_engine.modes.modes as modes_mod
    from src.llm import get_client as _real_get_client

    data = StoryRequest(
        plot="En una aldea rodeada de montañas, un aprendiz de botánica descubre que las flores del valle reaccionan a la música.",
        genre="Realismo mágico",
        arc="viaje",
        aois=["CALL TO ACTION REWARD", "CONFLICT"],
        interleaving_strategy="random",
        generation_method="aoi_directo",
        character_attributes=[
            CharacterWithAttributesSchema(
                name="Aurelia",
                attributes=CharacterAttributesSchema(valentia=4, bondad=5, astucia=4, maldad=1, carisma=3),
                description="aprendiz de botánica",
            ),
            CharacterWithAttributesSchema(
                name="Teo",
                attributes=CharacterAttributesSchema(valentia=2, bondad=4, astucia=3, maldad=1, carisma=4),
                description="hermano menor",
            ),
        ],
    )
    cap = CapturingClient()
    modes_mod.get_client = lambda *_a, **_k: cap
    try:
        modes_mod._generate_mode_4(data)
    finally:
        modes_mod.get_client = _real_get_client

    print("=" * 78)
    print("SYSTEM PROMPT")
    print("=" * 78)
    print(cap.last_system)
    print()
    print("=" * 78)
    print("USER PROMPT (mode 4, aoi_directo)")
    print("=" * 78)
    print(cap.last_prompt)


if __name__ == "__main__":
    dump_mode4_aoi_directo()
    sys.exit(0)

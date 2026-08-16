"""Quick one-shot test: genera una historia con la primera config del JSON."""

from __future__ import annotations

import json
import os
import sys
import uuid

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from dotenv import load_dotenv

load_dotenv()

from src.api.global_schemas import StoryRequest
from src.domains.stories.services.story.generation_service import StoryGenerationService
from src.story_engine.modes.modes import get_modes

# ──────────────────────────────────────────────────────────────────────────────
# EXPERIMENTOS · test one-shot
# ──────────────────────────────────────────────────────────────────────────────

CONFIG_JSON = os.path.join(os.path.dirname(__file__), "storygen_options.json")
MODEL = "gpt-4o-mini"
STRATEGY = "random"
TEMPERATURE = 0.7
# Para modo 3/4: "aoi_directo" (default) o "gramatica"
GENERATION_METHOD = "gramatica"


def main():
    options = json.loads(open(CONFIG_JSON, encoding="utf-8").read())["storygen_options"]
    config = options[0]
    print(f"Config: {config['id']} — {config['title']}")
    print(f"Trama: {config['plot']}")
    print(f"Model: {MODEL} | Strategy: {STRATEGY} | Temp: {TEMPERATURE} | generation_method: {GENERATION_METHOD}\n")

    req = StoryRequest(
        plot=config["plot"],
        story_title=config.get("title") or config["id"],
        genre=config.get("genre"),
        arc=config.get("arc"),
        characters=list(config.get("characters") or []),
        mode=str(config.get("mode") or "3"),
        model=MODEL,
        interleaving_aois=list(config.get("interleaving_aois") or []),
        generation_method=GENERATION_METHOD,
        temperature=TEMPERATURE,
        max_tokens=config.get("max_tokens"),
        selection_policies=["mean"],
        source="evaluadores",
    )

    service = StoryGenerationService()
    result = service.generate_interleaving_comparison(
        None,
        uuid.uuid4(),
        req,
        modes=get_modes(),
        judge_model="gemini-2.5-flash",
        strategies=[STRATEGY],
    )

    candidates = result.get("candidates") or []
    if not candidates:
        print("No se obtuvieron candidatos.")
        return

    c = candidates[0]
    dims = c.get("dimensions") or {}
    print("=" * 60)
    print(c.get("story", ""))
    print("=" * 60)
    print(
        f"novelty={dims.get('novelty')}  sensicality={dims.get('sensicality')}  pragmaticality={dims.get('pragmaticality')}  avg={c.get('average_score')}"
    )
    print(f"\nJustificación:\n{c.get('justification', '')}")


if __name__ == "__main__":
    main()

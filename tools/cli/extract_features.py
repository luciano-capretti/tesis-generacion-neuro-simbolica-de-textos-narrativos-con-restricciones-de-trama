"""
Phase 2: Extracción de features narrativas de los cuentos seleccionados.

Para cada cuento en data/selected_stories.json:
  1. Llama al LLM con un prompt de extracción de features generales
     (género, personajes, escenario, temas, tono, estilo narrativo, resumen).
  2. Llama al LLM con el prompt existente para identificar los AOIs presentes.
  3. Combina ambos resultados en un StoryFeatures JSON.
  4. Guarda en data/features/{story_id}.json.

Uso:
    python scripts/extract_features.py [--provider openai|gemini|local] [--model MODEL]
    python scripts/extract_features.py --force   # volver a extraer aunque exista el JSON
"""

import argparse
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from dotenv import load_dotenv

load_dotenv()

from src.core.db.session import SessionLocal
from src.core.schemas.jsonb import FeaturesPayload
from src.domains.stories.repositories.corpus_features_repository import (
    CorpusFeaturesRepository,
)
from src.llm.factory import resolve_client
from src.story_engine.analysis.feature_extraction import extract_features_for_story

# ──────────────────────────────────────────────────────────────────────────────
# CLI · extracción de features (corpus)
# ──────────────────────────────────────────────────────────────────────────────

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "data")
SELECTED_STORIES_FILE = os.path.join(DATA_DIR, "selected_stories.json")
FEATURES_DIR = os.path.join(DATA_DIR, "features")
REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def parse_args():
    parser = argparse.ArgumentParser(description="Extract narrative features from selected stories using an LLM.")
    parser.add_argument(
        "--provider",
        default=os.getenv("DEFAULT_PROVIDER", "openai"),
        choices=["openai", "gemini", "local"],
        help="LLM provider to use (default: value of DEFAULT_PROVIDER env var or 'openai')",
    )
    parser.add_argument(
        "--model",
        default=None,
        help="Model name (default: gpt-4o-mini for openai, gemini-2.5-flash for gemini)",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=5.0,
        help="Seconds to wait between API calls to respect rate limits (default: 5)",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-extract even when data/features/<story_id>.json already exists",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    model_defaults = {
        "openai": "gpt-4o-mini",
        "gemini": "gemini-2.5-flash",
        "local": "local-model",
    }
    model = args.model or model_defaults.get(args.provider, "gpt-4o-mini")

    print(f"Provider: {args.provider} | Model: {model} | Delay between calls: {args.delay}s")
    client = resolve_client(args.provider, model)

    with open(SELECTED_STORIES_FILE, encoding="utf-8") as f:
        stories = json.load(f)

    os.makedirs(FEATURES_DIR, exist_ok=True)

    corpus_repo = CorpusFeaturesRepository()
    db_sessions_ok = 0
    db_sessions_failed = 0

    skipped = 0
    processed = 0
    for story_id, story in stories.items():
        out_path = os.path.join(FEATURES_DIR, f"{story_id}.json")
        if os.path.isfile(out_path) and not args.force:
            print(f"\nSKIP: '{story['title']}' — already exists {out_path}")
            skipped += 1
            continue

        print(f"\nProcessing: '{story['title']}' by {story['author']}")
        print("  [1/2] Extracting general features...")
        print("  [2/2] Detecting AOIs...")
        features = extract_features_for_story(story, client, delay=args.delay)

        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(features, f, ensure_ascii=False, indent=2)

        print(f"  Saved features to {out_path}")
        print(f"  AOIs detected: {features['aoi_names']}")
        print(f"  Genre: {features['genre']} | Tone: {features['tone']}")

        # Doble escritura: también a la DB para que sobreviva a Railway.
        rel_path = os.path.relpath(out_path, REPO_ROOT).replace("\\", "/")
        try:
            with SessionLocal() as db:
                corpus_repo.upsert(
                    db,
                    story_id=story_id,
                    payload=FeaturesPayload.model_validate(features),
                    saved_path=rel_path,
                )
                db.commit()
            db_sessions_ok += 1
            print(f"  Upserted corpus_features row for '{story_id}' in DB")
        except Exception as exc:  # noqa: BLE001 — el script tolera fallos de DB en dev
            db_sessions_failed += 1
            print(f"  [warn] No se pudo upsertar en DB ({exc}); el JSON ya está en disco")

        processed += 1

    print(
        f"\nDone. Processed: {processed}, skipped (already had features): {skipped}. "
        f"DB upserts OK: {db_sessions_ok}, failed: {db_sessions_failed}. Dir: {FEATURES_DIR}/"
    )


if __name__ == "__main__":
    main()

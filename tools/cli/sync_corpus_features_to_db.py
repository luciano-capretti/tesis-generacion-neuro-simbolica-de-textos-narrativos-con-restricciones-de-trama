"""Sync de `data/features/*.json` hacia la tabla `corpus_features`.

Cubre el flow "edito el JSON a mano y commiteo" — no corre extracción, sólo
upsertea a DB lo que ya está en disco. Idempotente. Se puede enganchar al
entrypoint del Dockerfile si querés que los fixtures entren automáticamente
en cada deploy.

Uso:
    python scripts/sync_corpus_features_to_db.py [--dry-run]
"""

import argparse
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from dotenv import load_dotenv

load_dotenv()

from pydantic import ValidationError

from src.core.db.session import SessionLocal
from src.core.schemas.jsonb import FeaturesPayload
from src.domains.stories.repositories.corpus_features_repository import (
    CorpusFeaturesRepository,
)

# ──────────────────────────────────────────────────────────────────────────────
# CLI · sync corpus_features a DB
# ──────────────────────────────────────────────────────────────────────────────

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FEATURES_DIR = os.path.join(REPO_ROOT, "data", "features")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Muestra lo que se haría sin tocar la DB.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    if not os.path.isdir(FEATURES_DIR):
        print(f"No existe {FEATURES_DIR}. Nada para sincronizar.")
        return

    files: list[str] = []
    for name in sorted(os.listdir(FEATURES_DIR)):
        full = os.path.join(FEATURES_DIR, name)
        # Omitimos 'app/' (runtime features) y cualquier subdir.
        if os.path.isfile(full) and name.endswith(".json"):
            files.append(full)

    if not files:
        print(f"No hay .json en {FEATURES_DIR}/. Nada para sincronizar.")
        return

    repo = CorpusFeaturesRepository()
    ok = 0
    failed = 0

    if args.dry_run:
        for path in files:
            story_id = os.path.splitext(os.path.basename(path))[0]
            print(f"DRY-RUN upsert corpus_features(story_id='{story_id}') ← {path}")
        print(f"\nDry-run. Archivos detectados: {len(files)}.")
        return

    with SessionLocal() as db:
        for path in files:
            story_id = os.path.splitext(os.path.basename(path))[0]
            try:
                with open(path, encoding="utf-8") as f:
                    payload = json.load(f)
                # Asegurar que el payload tenga `story_id` aunque el JSON en
                # disco sea antiguo — usamos el nombre de archivo como fuente.
                if "story_id" not in payload:
                    payload = {**payload, "story_id": story_id}
                rel = os.path.relpath(path, REPO_ROOT).replace("\\", "/")
                repo.upsert(
                    db,
                    story_id=story_id,
                    payload=FeaturesPayload.model_validate(payload),
                    saved_path=rel,
                )
                ok += 1
                print(f"  upsert OK: {story_id}")
            except ValidationError as exc:
                failed += 1
                first_err = exc.errors()[0] if exc.errors() else {"msg": str(exc)}
                print(f"  [validation] {story_id}: {first_err.get('msg')}")
            except Exception as exc:  # noqa: BLE001 — batch script tolera errores de DB/IO
                failed += 1
                print(f"  [error] {story_id}: {exc}")
        db.commit()

    print(f"\nDone. OK: {ok}, failed: {failed}. Archivos totales: {len(files)}.")


if __name__ == "__main__":
    main()

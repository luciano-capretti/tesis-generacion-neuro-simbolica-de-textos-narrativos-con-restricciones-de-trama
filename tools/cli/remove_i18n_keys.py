"""Borra keys de i18n de `frontend/src/locales/{es,en}.json`.

Recibe la lista de keys por stdin (una por linea, formato dotted-path como
'auth.noAccount'). Preserva indent=2 y non-ASCII (acentos literales).

Uso:
    python tools/cli/audit_i18n_keys.py | grep '^  -' | sed 's/^  - //' \
        | python tools/cli/remove_i18n_keys.py
    # o desde un archivo:
    python tools/cli/remove_i18n_keys.py < keys.txt

Lee stdin tambien acepta `--dry-run` para listar sin tocar archivos.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

# ──────────────────────────────────────────────────────────────────────────────
# CLI · borra keys i18n
# ──────────────────────────────────────────────────────────────────────────────

ROOT = Path(__file__).resolve().parents[2]
LOCALES = [
    ROOT / "frontend" / "src" / "locales" / "es.json",
    ROOT / "frontend" / "src" / "locales" / "en.json",
]


def delete_path(obj: dict, path: list[str]) -> bool:
    """Borra `obj[a][b][c]...` y limpia padres que queden vacios."""
    if not path:
        return False
    if len(path) == 1:
        return obj.pop(path[0], None) is not None
    head, *rest = path
    child = obj.get(head)
    if not isinstance(child, dict):
        return False
    deleted = delete_path(child, rest)
    if deleted and not child:
        obj.pop(head)
    return deleted


def read_keys_from_stdin() -> list[str]:
    keys: list[str] = []
    for line in sys.stdin:
        key = line.strip()
        if not key or key.startswith("#"):
            continue
        keys.append(key)
    return keys


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Solo reporta cuantas keys borraria, sin tocar archivos.",
    )
    args = parser.parse_args()

    keys_to_delete = read_keys_from_stdin()
    if not keys_to_delete:
        print("error: stdin vacio. Pasa una key por linea.", file=sys.stderr)
        return 1

    print(f"# Keys a borrar: {len(keys_to_delete)}")
    if args.dry_run:
        for k in keys_to_delete:
            print(f"  - {k}")
        return 0

    for locale_path in LOCALES:
        data = json.loads(locale_path.read_text(encoding="utf-8"))
        deleted_count = 0
        not_found: list[str] = []
        for dotted in keys_to_delete:
            if delete_path(data, dotted.split(".")):
                deleted_count += 1
            else:
                not_found.append(dotted)
        out = json.dumps(data, ensure_ascii=False, indent=2)
        locale_path.write_text(out + "\n", encoding="utf-8")
        print(
            f"{locale_path.name}: borradas {deleted_count}/{len(keys_to_delete)} keys"
            + (f" ({len(not_found)} no encontradas)" if not_found else "")
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

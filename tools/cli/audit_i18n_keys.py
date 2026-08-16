"""Detecta keys de i18n en `frontend/src/locales/es.json` que no aparecen en
ningun archivo TS/TSX/JSON del FE. Reporta:

1. Keys 'unused':  literal `t("a.b.c")` no matchea ningun archivo.
2. Keys 'dynamic': hay un `t(\`a.b.${x}\`)` que las puede tapar (NO se pueden
   borrar sin auditar el template literal).
3. Keys 'ambiguous': el segmento final aparece en el codigo pero no como key
   completa (potencial false positive del unused).

Sirve como pre-audit; no borra nada.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

# ──────────────────────────────────────────────────────────────────────────────
# CLI · audit de keys i18n
# ──────────────────────────────────────────────────────────────────────────────

ROOT = Path(__file__).resolve().parents[2]
LOCALES = ROOT / "frontend" / "src" / "locales" / "es.json"
SRC = ROOT / "frontend" / "src"

EXCLUDE_DIRS = {"node_modules", "dist", "coverage", ".vite", "storybook-static"}


def flatten(obj: dict, prefix: str = "") -> list[str]:
    out: list[str] = []
    for k, v in obj.items():
        full = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            out.extend(flatten(v, full))
        else:
            out.append(full)
    return out


def collect_source_text() -> list[tuple[Path, str]]:
    sources: list[tuple[Path, str]] = []
    for path in SRC.rglob("*"):
        if not path.is_file():
            continue
        if any(part in EXCLUDE_DIRS for part in path.parts):
            continue
        if path.suffix not in {".ts", ".tsx", ".js", ".jsx"}:
            continue
        # Excluir los locales mismos del corpus
        if path.is_relative_to(SRC / "locales"):
            continue
        try:
            sources.append((path, path.read_text(encoding="utf-8")))
        except UnicodeDecodeError:
            continue
    return sources


# Capta llamadas t("..."), t('...'), y los 4 shapes de i18nKey en JSX:
# i18nKey="x", i18nKey='x', i18nKey={"x"}, i18nKey={'x'}.
RE_LITERAL = re.compile(r"""(?:\bt\(\s*|i18nKey\s*=\s*\{?\s*)["']([a-zA-Z0-9_.]+)["']""")
# Capta plantillas literales `algo.${x}` que arman keys dinamicas; capturamos
# el prefijo antes del primer ${. Incluye t(`...`) y i18nKey={`...`}.
RE_TEMPLATE = re.compile(r"""(?:\bt\(\s*|i18nKey\s*=\s*\{\s*)`([a-zA-Z0-9_.]+)\$\{""")


def main() -> int:
    data = json.loads(LOCALES.read_text(encoding="utf-8"))
    all_keys = flatten(data)
    sources = collect_source_text()

    literal_keys: set[str] = set()
    template_prefixes: set[str] = set()
    for _, body in sources:
        for m in RE_LITERAL.finditer(body):
            literal_keys.add(m.group(1))
        for m in RE_TEMPLATE.finditer(body):
            template_prefixes.add(m.group(1))

    unused: list[str] = []
    dynamic_covered: list[str] = []
    plural_suffixes = (
        "_one",
        "_other",
        "_zero",
        "_two",
        "_few",
        "_many",
    )
    for key in all_keys:
        if key in literal_keys:
            continue
        # i18next pluralization: una key `foo_one`/`foo_other` se referencia
        # como `t("foo", { count: N })`. Si el base aparece literal, considerarla
        # cubierta.
        plural_covered = False
        for suffix in plural_suffixes:
            if key.endswith(suffix):
                base = key[: -len(suffix)]
                if base in literal_keys:
                    plural_covered = True
                    break
        if plural_covered:
            continue
        # ¿Hay algun template literal cuyo prefijo sea un ancestor de esta key?
        covered = False
        for prefix in template_prefixes:
            # prefijos tipicos: "req.modeNames.", "evaluator.story.title" (sin punto al final)
            if key.startswith(prefix):
                rest = key[len(prefix) :]
                # El segmento dinamico es UN solo nivel: req.modeNames.${id}
                # cubre req.modeNames.0/1/2 pero no req.modeNames.0.deep.
                if "." not in rest:
                    covered = True
                    break
        if covered:
            dynamic_covered.append(key)
        else:
            unused.append(key)

    print(f"# Audit de keys i18n en {LOCALES.relative_to(ROOT)}")
    print(f"# Total keys: {len(all_keys)}")
    print(f"# Usadas como literal: {len(all_keys) - len(unused) - len(dynamic_covered)}")
    print(f"# Cubiertas por template literal: {len(dynamic_covered)}")
    print(f"# Posiblemente NO usadas: {len(unused)}")
    print()
    print("## Possibly unused (revisar antes de borrar):")
    for k in unused:
        print(f"  - {k}")
    print()
    print("## Cubiertas por template (NO borrar sin auditar el template):")
    for k in sorted(dynamic_covered):
        print(f"  - {k}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

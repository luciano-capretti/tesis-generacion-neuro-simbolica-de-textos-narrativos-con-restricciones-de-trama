"""
Anonimiza features de corpus con un LLM (Gemini recomendado) antes de generar el cuento
con otro modelo (p. ej. OpenAI), para que no queden título, autor, nombres propios ni
alusiones identificables, manteniendo género, tono, temas, arc y AOIs.

Las features en disco no se modifican.
"""

from __future__ import annotations

import copy
import json
import re
from typing import Any

from src.story_engine.aois.registry import list_of_aoi

# ──────────────────────────────────────────────────────────────────────────────
# ANONIMIZACIÓN · features de corpus (LLM)
# ──────────────────────────────────────────────────────────────────────────────

ALL_AOI_NAMES = frozenset(aoi.name for aoi in list_of_aoi)

ANONYMIZE_CORPUS_FEATURES_PROMPT = """\
Sos un editor experto en anonimización de material literario para investigación.

Vas a recibir un objeto JSON con características narrativas extraídas de un cuento publicado
(título, autor, resumen, characters, escenario, etc.).

Tu tarea: producir un NUEVO objeto JSON con **exactamente** las mismas claves que el esquema
de salida indicado abajo, en español, de modo que:

1. **No** se pueda reconocer la obra ni el autor (ni alusiones directas a ellos).
2. Elimina **todos** los nombres propios de personas, animales con nombre propio distintivo,
   lugares geográficos concretos, instituciones identificables y títulos de otras obras.
   Sustitúyelos por descripciones genéricas ("un hombre joven", "una serpiente venenosa",
   "un río caudaloso en zona rural", etc.) manteniendo el **mismo arc dramático y tensión**.
3. `plot_summary` y `setting` deben conservar la esencia narrativa en 3-4 oraciones (resumen)
   y máximo 2 oraciones (escenario), sin huellas del original identificable.
4. `characters`: lista de strings al estilo "rol: descripción anónima" (sin nombres propios).
5. `themes`, `tone`, `narrative_style`, `genre`: coherentes con el contenido ya anonimizado.
6. `aoi_names`: lista de 1 a 3 strings. Cada elemento **debe** ser uno de estos nombres exactos
   del sistema (copia literal): {aoi_allowed}
   Prioriza los que mejor encajen con la trama anonimizada; si el input ya trae AOIs válidos
   y siguen aplicando, puedes mantenerlos.

**No** incluyas claves extra (ni comentarios, ni markdown). **No** uses bloques ```.

Esquema de salida (solo este JSON):
{{
  "genre": string,
  "setting": string,
  "characters": [string, ...],
  "themes": [string, ...],
  "tone": string,
  "narrative_style": string,
  "plot_summary": string,
  "aoi_names": [string, ...]
}}

JSON de entrada (features extraídas):
{features_json}
"""


def _extract_json_object(text: str) -> dict[str, Any]:
    fence_match = re.search(r"```(?:json)?\s*([\s\S]+?)```", text, re.DOTALL)
    if fence_match:
        text = fence_match.group(1).strip()
    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass
    idx = text.find("{")
    if idx != -1:
        depth = 0
        for i, ch in enumerate(text[idx:], start=idx):
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    parsed = json.loads(text[idx : i + 1])
                    if isinstance(parsed, dict):
                        return parsed
                    break
    raise ValueError(f"No se pudo extraer un objeto JSON de la respuesta:\n{text[:800]}")


def _filter_aoi_names(names: Any) -> list[str]:
    if not isinstance(names, list):
        return []
    out = [str(n) for n in names if isinstance(n, str) and n in ALL_AOI_NAMES]
    return out[:3] if out else []


def _merge_llm_anonymization(source: dict[str, Any], parsed: dict[str, Any]) -> dict[str, Any]:
    """
    Combina salida del LLM con story_id del corpus. No reinyecta texto identificable del
    source si falta una clave: exige respuesta completa del modelo.
    """
    narrative_keys = (
        "genre",
        "setting",
        "characters",
        "themes",
        "tone",
        "narrative_style",
        "plot_summary",
        "aoi_names",
    )
    for k in narrative_keys:
        if k not in parsed or parsed[k] is None:
            raise ValueError(f"La anonimización debe incluir la clave '{k}'")

    out = copy.deepcopy(source)
    for k in narrative_keys:
        out[k] = parsed[k]

    out["title"] = ""
    out["author"] = ""

    aois = _filter_aoi_names(out.get("aoi_names"))
    if not aois:
        raise ValueError("aoi_names vacío o sin AOI válidos del sistema")
    out["aoi_names"] = aois

    for k in ("characters", "themes"):
        v = out.get(k)
        if not isinstance(v, list) or len(v) == 0:
            raise ValueError(f"La clave '{k}' debe ser una lista no vacía")

    out["characters"] = [str(x) for x in out["characters"] if x is not None]
    out["themes"] = [str(x) for x in out["themes"] if x is not None]

    for k in ("genre", "setting", "tone", "narrative_style", "plot_summary"):
        v = out.get(k)
        if not isinstance(v, str) or not str(v).strip():
            raise ValueError(f"La clave '{k}' debe ser un string no vacío")

    if len(str(out["plot_summary"]).strip()) < 30:
        raise ValueError("plot_summary demasiado corto tras anonimización")

    return out


def anonymize_corpus_features_with_llm(
    features: dict[str, Any],
    client: Any,
    *,
    temperature: float = 0.15,
    max_tokens: int | None = 4096,
    max_attempts: int = 3,
) -> dict[str, Any]:
    """
    Llama al cliente LLM (usar Gemini) para reescribir las features de forma anónima.

    `client` debe implementar `.generate(prompt, system_prompt=None, temperature=..., max_tokens=...)`.
    """
    aoi_allowed = ", ".join(sorted(ALL_AOI_NAMES))
    payload = json.dumps(features, ensure_ascii=False, indent=2)
    prompt = ANONYMIZE_CORPUS_FEATURES_PROMPT.format(
        aoi_allowed=aoi_allowed,
        features_json=payload,
    )

    last_err: Exception | None = None
    for _attempt in range(max_attempts):
        try:
            raw = client.generate(
                prompt,
                system_prompt=None,
                temperature=temperature,
                max_tokens=max_tokens,
            )
            parsed = _extract_json_object(raw)
            return _merge_llm_anonymization(features, parsed)
        except (ValueError, json.JSONDecodeError, TypeError) as e:
            last_err = e
            continue
        except Exception as e:
            last_err = e
            raise

    assert last_err is not None
    raise RuntimeError(f"Anonimización con LLM falló tras {max_attempts} intentos: {last_err}") from last_err


def strip_internal_redaction_keys(anon: dict[str, Any]) -> None:
    """Quita claves internas si existieran."""
    for k in list(anon.keys()):
        if k.startswith("_"):
            anon.pop(k, None)

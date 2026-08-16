"""LaaJ — LLM as a Judge para cuentos breves en español.

Evalúa un cuento en 5 dimensiones (entero 1-10) usando la misma rúbrica
que aplica el evaluador humano en el flujo público. Esto permite
correlacionar humano↔LaaJ sin tener que mapear entre rúbricas.

Decisiones (Paso 4 — 2026-05-15):
- System prompt separado del user (best practice OpenAI/Anthropic).
- Rúbrica explícita con anclas (1, 4, 7, 10) por dimensión.
- `<scratchpad>` opcional antes del JSON para mejorar consistencia
  (Anthropic style); se descarta al parsear.
- Dominio **entero 1-10** alineado con la rúbrica humana.
- Sin few-shot por ahora; se reabre la decisión si los tests de
  reproducibilidad fallan (>±1 punto entre runs).
- Voz vos/sos.

Ver `docs/prompts/prompt-engineering.md` para el plan y las decisiones.
"""

import json
import logging
import re
from typing import Any

# ──────────────────────────────────────────────────────────────────────────────
# LaaJ · dimensiones de la rúbrica + prompt del juez
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)


DIMENSIONS: tuple[str, ...] = (
    "sensicality",
    "novelty",
    "pragmaticality",
    "desarrollo_personajes",
    "cierre_resolucion",
)

# Type aliases para legibilidad: el tipo del LaaJ aparece en varios lugares
# (firma pública del judge, persistencia en JSONB, consumidores en
# `selection_policies`, etc.). Tener un alias hace que el "shape" del
# resultado sea autodocumentado.
DimensionScores = dict[str, int | None]
RationaleEntry = dict[str, str]
Rationales = dict[str, RationaleEntry]


# Domain bounds del puntaje. Único punto de verdad — viven en
# `src/core/db/enums.py` para que el CheckConstraint de
# `judge_dimension_scores` los importe sin acoplar core a domains.
# Re-exportamos acá con los nombres legacy (`SCORE_MIN/MAX`) para que el
# código de dominio LaaJ los siga consumiendo desde su lugar lógico.
from src.core.db.enums import JUDGE_SCORE_MAX as SCORE_MAX  # noqa: E402 — re-export tras el bloque de tipos del módulo
from src.core.db.enums import JUDGE_SCORE_MIN as SCORE_MIN  # noqa: E402 — re-export tras el bloque de tipos del módulo

__all__ = [
    "DIMENSIONS",
    "DimensionScores",
    "JUDGE_SYSTEM_PROMPT",
    "JUDGE_USER_PROMPT",
    "JudgeParseError",
    "RationaleEntry",
    "Rationales",
    "SCORE_MAX",
    "SCORE_MIN",
    "build_judge_user_prompt",
    "evaluate_generated_story_dimensions",
]


class JudgeParseError(ValueError):
    """No se pudo extraer un JSON válido de la respuesta del LaaJ.

    Hereda de `ValueError` para no romper callers existentes que ya atrapan
    `except ValueError`, pero permite al servicio distinguir parse errors
    (recuperables — el modelo devolvió texto malformado) de otros fallos.
    """


JUDGE_SYSTEM_PROMPT = (
    "Sos un crítico literario experto que evalúa cuentos breves en "
    "español usando una rúbrica de 5 dimensiones. Devolvés siempre un "
    "JSON válido con puntajes ENTEROS del 1 al 10 (sin decimales, sin 0). "
    "Sos riguroso y consistente: aplicás la rúbrica al pie de la letra y "
    "evitás inflar puntajes."
)


JUDGE_USER_PROMPT = """\
Evaluá el siguiente cuento usando estas 5 dimensiones. Para cada una,
asigná un ENTERO del 1 al 10 según las anclas y justificá brevemente.

<rubric>
SENSICALITY (Sentido / coherencia semántica autónoma)
  ¿El cuento se entiende por sí solo, sin contradicciones ni saltos lógicos?
  - 1: oraciones rotas o sinsentido; pasajes ininteligibles.
  - 4: la mayoría se entiende, hay frases o metáforas confusas.
  - 7: claro y coherente en general, con algún tropiezo menor.
  - 10: cada oración se sostiene por sí sola, prosa cristalina.

NOVELTY (Originalidad)
  ¿Propone imágenes, ideas o giros frescos, evitando los clichés?
  - 1: cliché total, sin ideas propias.
  - 4: previsible, alguna imagen menor original.
  - 7: ideas o imágenes claramente originales bien integradas.
  - 10: sorpresa genuina y bien resuelta, sin caer en lo arbitrario.

PRAGMATICALITY (Naturalidad / coherencia contextual)
  ¿Fluye natural? ¿Las partes encajan entre sí y con la trama?
  - 1: incoherencias entre partes, transiciones rotas, saltos de tono.
  - 4: flujo desigual, transiciones forzadas en partes.
  - 7: flujo natural en general, alguna parte algo apurada.
  - 10: cada parte encaja con su contexto, transiciones invisibles.

DESARROLLO_PERSONAJES (Profundidad y arco)
  ¿Los personajes tienen profundidad, motivaciones claras y un arco propio?
  - 1: personajes planos, sin motivación visible.
  - 4: motivaciones básicas, sin profundidad.
  - 7: motivaciones claras y algún arco visible.
  - 10: profundidad real, motivaciones complejas, arco completo.

CIERRE_RESOLUCION (Final satisfactorio)
  ¿El final cierra las tensiones planteadas y se siente satisfactorio?
  - 1: sin cierre, queda colgando o se corta abrupto.
  - 4: cierre formal pero deja tensiones principales sin resolver.
  - 7: cierra las tensiones principales, satisfactorio.
  - 10: cierre estructural y emocional, resuelve todo con elegancia.
</rubric>

<process>
1. Antes de puntuar, escribí tu razonamiento dimensión por dimensión
   dentro de <scratchpad>...</scratchpad>. Pensá en voz alta:
   identificá ejemplos concretos del texto, comparálos con las anclas y
   recién ahí elegí un entero.
2. Después del scratchpad devolvé EL JSON FINAL (y nada más después).
3. NO uses decimales. NO uses 0. NO uses valores fuera de 1-10.
</process>

<output_format>
Estructura exacta del JSON final (los puntajes son enteros 1-10):
{{
  "sensicality": X,
  "novelty": X,
  "pragmaticality": X,
  "desarrollo_personajes": X,
  "cierre_resolucion": X,
  "rationales": {{
    "sensicality": {{
      "explanation": "1-2 oraciones citando ejemplos del texto",
      "missing_for_excellence": "qué le falta para llegar a 10"
    }},
    "novelty": {{ "explanation": "...", "missing_for_excellence": "..." }},
    "pragmaticality": {{ "explanation": "...", "missing_for_excellence": "..." }},
    "desarrollo_personajes": {{ "explanation": "...", "missing_for_excellence": "..." }},
    "cierre_resolucion": {{ "explanation": "...", "missing_for_excellence": "..." }}
  }},
  "justification": "resumen general en 2-3 oraciones que justifique los 5 puntajes"
}}
</output_format>

<story>
{story_text}
</story>
"""


# Detecta y descarta cualquier bloque <scratchpad>...</scratchpad> antes
# del JSON final. El modelo lo usa para razonar; nosotros sólo guardamos
# el JSON. Multiline: puede haber saltos de línea adentro.
_SCRATCHPAD_RE = re.compile(r"<scratchpad>.*?</scratchpad>", re.DOTALL | re.IGNORECASE)


def _strip_scratchpad(text: str) -> str:
    return _SCRATCHPAD_RE.sub("", text or "").strip()


def _extract_json(text: str) -> dict[str, Any]:
    """Extrae un objeto JSON de la respuesta del LLM. Tolera markdown
    fences y texto basura antes/después. Descarta scratchpad primero."""
    text = _strip_scratchpad(text)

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
                    try:
                        parsed = json.loads(text[idx : i + 1])
                    except json.JSONDecodeError as decode_err:
                        logger.warning(
                            "JSON brace-match falló al parsear: %s | snippet=%r",
                            decode_err,
                            text[idx : i + 1][:200],
                        )
                        break
                    if isinstance(parsed, dict):
                        return parsed
                    break

    raise JudgeParseError(f"Could not extract valid JSON from LLM response:\n{text[:500]}")


def build_judge_user_prompt(story_text: str) -> str:
    """Renderiza el user prompt del judge con el cuento incrustado.

    Función pública para que callers (servicio, tests) no dependan del
    detalle del template ni del nombre del placeholder. Si en el futuro el
    template cambia (otro engine, partials, etc.) basta con tocar acá."""
    return JUDGE_USER_PROMPT.format(story_text=story_text)


def _to_score(value: Any, *, dim: str | None = None) -> int | None:
    """Normaliza a entero `SCORE_MIN`–`SCORE_MAX`.

    - Acepta números o strings castables a número (defensivo: el LLM a
      veces devuelve `"7"`).
    - Redondea decimales (`7.5` → `8`).
    - Recorta a rango y *loguea un warning* cuando se sale (`0`, `11`,
      `-1`): es señal de que el modelo se desalinea con la rúbrica y vale
      la pena observarlo en producción.
    - Devuelve `None` si el valor no es numérico (no debería pasar si el
      JSON respeta el schema).
    """
    try:
        score = float(value)
    except (TypeError, ValueError):
        return None
    rounded = int(round(score))
    if rounded < SCORE_MIN or rounded > SCORE_MAX:
        logger.warning(
            "Judge score fuera de rango [%s..%s] en dim=%s: raw=%r → clamped=%d",
            SCORE_MIN,
            SCORE_MAX,
            dim or "?",
            value,
            max(SCORE_MIN, min(SCORE_MAX, rounded)),
        )
    return max(SCORE_MIN, min(SCORE_MAX, rounded))


def _normalize_dimensions(eval_raw: dict[str, Any]) -> DimensionScores:
    return {dim: _to_score(eval_raw.get(dim), dim=dim) for dim in DIMENSIONS}


def _normalize_rationales(eval_raw: dict[str, Any]) -> Rationales:
    """Devuelve `{dim: {explanation, missing_for_excellence}}` siempre con las
    5 dimensiones presentes; campos faltantes quedan en string vacío para que
    el front no tenga que ramificar."""
    raw = eval_raw.get("rationales") if isinstance(eval_raw, dict) else None
    raw_dict: dict[str, Any] = raw if isinstance(raw, dict) else {}
    return {dim: _build_rationale_entry(raw_dict.get(dim)) for dim in DIMENSIONS}


def _build_rationale_entry(entry: Any) -> RationaleEntry:
    src = entry if isinstance(entry, dict) else {}
    return {
        "explanation": str(src.get("explanation") or "").strip(),
        "missing_for_excellence": str(src.get("missing_for_excellence") or "").strip(),
    }


def _justification_fallback(rationales: Rationales) -> str:
    """Si el LLM no devolvió `justification` global, sintetizamos uno a partir
    de las explicaciones por dimensión para no romper consumidores legacy."""
    parts = [f"{dim}: {data['explanation']}" for dim, data in rationales.items() if data["explanation"]]
    return "\n".join(parts)


def _average_dimensions(dimensions: DimensionScores) -> float | None:
    """Promedio de los 5 scores enteros. Devuelve `float` porque promediar
    enteros distintos genera decimales (ej. 8.4); `None` si todas las dims
    son `None` (ningún score válido)."""
    values = [v for v in dimensions.values() if v is not None]
    if not values:
        return None
    return round(sum(values) / len(values), 2)


def evaluate_generated_story_dimensions(
    story_text: str,
    client: Any,
    metadata: dict[str, Any] | None = None,
    *,
    temperature: float = 0.2,
    include_raw_response: bool = False,
) -> dict[str, Any]:
    """Evalúa un cuento en las 5 dimensiones de la rúbrica.

    Devuelve un dict con `dimensions` (5 enteros 1-10), `rationales`
    (5 entries con explanation + missing_for_excellence), `average_score`
    (float, decimales OK porque es un agregado), y `justification` global.
    """
    raw_response = client.generate(
        build_judge_user_prompt(story_text),
        system_prompt=JUDGE_SYSTEM_PROMPT,
        temperature=temperature,
    )
    parsed = _extract_json(raw_response)
    dimensions = _normalize_dimensions(parsed)
    rationales = _normalize_rationales(parsed)
    justification = str(parsed.get("justification") or "").strip() or _justification_fallback(rationales)

    result: dict[str, Any] = {
        "dimensions": dimensions,
        "rationales": rationales,
        "average_score": _average_dimensions(dimensions),
        "justification": justification,
    }

    if metadata:
        result["metadata"] = metadata
    if include_raw_response:
        result["raw_response"] = raw_response
    return result

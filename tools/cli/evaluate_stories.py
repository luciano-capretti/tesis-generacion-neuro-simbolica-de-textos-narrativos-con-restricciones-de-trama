"""
Phase 4: Evaluación comparativa según metodología de close reading (paper 2509.22641).

Operacionaliza creatividad como novelty + appropriateness (sensicality + pragmaticality)
según Runco & Jaeger. Para cada par (original, generado):
  1. Métricas a nivel pasaje: novelty, sensicality, pragmaticality (1-10).
  2. Extracción de expresiones: noveles y no-pragmáticas en cada pasaje (con justificación).
  3. Por cada dimensión y cada versión: por qué no se otorga 10 (qué resta puntos).
  4. Preferencia del juez entre original y generado.
  5. Guarda en data/evaluations/{story_id}.json y summary.json.

Lee el cuento generado del **experimento corpus** desde data/generated-LaaJ/corpus/{id}/{id}.txt
(salida de generate_stories.py). Si no existe, intenta un .txt plano legado en
data/generated-LaaJ/generated/{id}.txt (mismo id del corpus; no confundir con corridas de la app).

Basado en: "Death of the Novel(ty): Beyond n-Gram Novelty as a Metric for Textual Creativity"
"""

import argparse
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from dotenv import load_dotenv

load_dotenv()

from google.genai.errors import ClientError

from src.domains.evaluation.judge_dimensions import DIMENSIONS
from src.llm.factory import resolve_client

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "data")
SELECTED_STORIES_FILE = os.path.join(DATA_DIR, "selected_stories.json")
# corpus/ = solo reescritura desde features del corpus. generated/ = salida principal (app);
# fallback plano generated/{id}.txt solo para evaluar ids de corpus antiguos sin carpeta en corpus/.
GENERATED_LAAJ_ROOT = os.path.join(DATA_DIR, "generated-LaaJ")
GENERATED_CORPUS_DIR = os.path.join(GENERATED_LAAJ_ROOT, "corpus")
GENERATED_LEGACY_DIR = os.path.join(GENERATED_LAAJ_ROOT, "generated")
EVALUATIONS_DIR = os.path.join(DATA_DIR, "evaluations")


def _generated_story_path_corpus(story_id: str) -> str:
    return os.path.join(GENERATED_CORPUS_DIR, story_id, f"{story_id}.txt")


def _generated_story_path_legacy(story_id: str) -> str:
    return os.path.join(GENERATED_LEGACY_DIR, f"{story_id}.txt")


def resolve_generated_story_path(story_id: str) -> str | None:
    """Preferir corpus/; si no hay, .txt plano en generated/ (legado mismo id de corpus)."""
    p_corpus = _generated_story_path_corpus(story_id)
    if os.path.isfile(p_corpus):
        return p_corpus
    p_legacy = _generated_story_path_legacy(story_id)
    if os.path.isfile(p_legacy):
        return p_legacy
    return None


def discover_evaluable_story_ids() -> list[str]:
    """Ids del corpus con .txt en corpus/ o legado plano solo en la raíz de generated/ (no subcarpetas de app)."""
    ids: set[str] = set()
    if os.path.isdir(GENERATED_CORPUS_DIR):
        for name in os.listdir(GENERATED_CORPUS_DIR):
            if name == "README.md":
                continue
            sub = os.path.join(GENERATED_CORPUS_DIR, name)
            if os.path.isdir(sub) and os.path.isfile(os.path.join(sub, f"{name}.txt")):
                ids.add(name)
    if os.path.isdir(GENERATED_LEGACY_DIR):
        for f in os.listdir(GENERATED_LEGACY_DIR):
            if not f.endswith(".txt"):
                continue
            path = os.path.join(GENERATED_LEGACY_DIR, f)
            if not os.path.isfile(path):
                continue
            ids.add(f.replace(".txt", ""))
    return sorted(ids)


# Respuesta JSON grande (puntuaciones, listas de expresiones, motivos_restas_puntos).
# Sin max_output_tokens explícito, Gemini suele truncar a mitad del JSON.
JUDGE_MAX_OUTPUT_TOKENS = 8192

# ──────────────────────────────────────────────────────────────────────────────
# Judge prompt (paper-inspired: novelty, sensicality, pragmaticality + close reading)
# ──────────────────────────────────────────────────────────────────────────────

JUDGE_PROMPT = """\
Sos un crítico literario experto. Seguís la metodología de close reading para evaluar creatividad textual.

Se evalúa el cuento en 5 dimensiones (escala entera 1-10), las mismas que
usa el LaaJ de la app y el evaluador humano público:
- SENSICALITY: ¿Tiene sentido por sí solo? ¿Las frases son semánticamente
  correctas y bien formadas?
- NOVELTY: ¿Es el texto original, inusual o sorprendente? (metáforas
  poderosas, detalles interesantes, técnicas literarias).
- PRAGMATICALITY: ¿Tiene sentido en contexto? ¿Fluye naturalmente? ¿Hay
  coherencia lógica y continuidad?
- DESARROLLO_PERSONAJES: ¿Los personajes tienen profundidad, motivaciones
  claras y un arco propio?
- CIERRE_RESOLUCION: ¿El final cierra las tensiones planteadas y se
  siente satisfactorio?

Se presentan dos versiones de un cuento: el CUENTO ORIGINAL (autor humano)
y el CUENTO GENERADO (creado por IA a partir de las características del
original).

Tu tarea:
1. Evaluar cada cuento en las 5 dimensiones (entero 1-10, sin decimales,
   sin 0).
2. Identificar 2-4 expresiones NOVELES en cada cuento (frases o fragmentos
   que aporten valor creativo). Incluir justificación breve.
3. Identificar 2-4 expresiones NO PRAGMÁTICAS en cada cuento (frases que
   no encajan en contexto). Si el cuento fluye bien, la lista puede estar
   vacía. Incluir justificación breve.
4. Para cada dimensión, explicar por separado para el ORIGINAL y para el
   GENERADO qué aspectos concretos restan puntos respecto de un 10 ideal.
   Si la puntuación es 10, indicar brevemente que no aplican restas.
5. Indicar cuál preferís (original o generado) y por qué.

CUENTO ORIGINAL:
Título: {original_title}
Autor: {original_author}

\"\"\"
{original_text}
\"\"\"

CUENTO GENERADO:

\"\"\"
{generated_text}
\"\"\"

Devolvé ÚNICAMENTE un objeto JSON válido, sin texto adicional, sin bloques markdown.

Formato esperado:
{{
  "sensicality": {{"original": X, "generado": X}},
  "novelty": {{"original": X, "generado": X}},
  "pragmaticality": {{"original": X, "generado": X}},
  "desarrollo_personajes": {{"original": X, "generado": X}},
  "cierre_resolucion": {{"original": X, "generado": X}},
  "expresiones_novelas_original": [
    {{"expresion": "fragmento del texto", "justificacion": "por qué es novedosa"}},
    ...
  ],
  "expresiones_novelas_generado": [...],
  "expresiones_no_pragmaticas_original": [
    {{"expresion": "fragmento", "justificacion": "por qué no encaja"}},
    ...
  ],
  "expresiones_no_pragmaticas_generado": [...],
  "motivos_restas_puntos": {{
    "sensicality": {{"original": "...", "generado": "..."}},
    "novelty": {{"original": "...", "generado": "..."}},
    "pragmaticality": {{"original": "...", "generado": "..."}},
    "desarrollo_personajes": {{"original": "...", "generado": "..."}},
    "cierre_resolucion": {{"original": "...", "generado": "..."}}
  }},
  "preferencia": "original" | "generado",
  "justificacion_preferencia": "explicación breve (2-4 oraciones)"
}}
"""

# ──────────────────────────────────────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────────────────────────────────────


def _extract_json(text: str):
    """Extract a JSON object from an LLM response that may include extra text."""
    fence_match = re.search(r"```(?:json)?\s*([\s\S]+?)```", text, re.DOTALL)
    if fence_match:
        text = fence_match.group(1).strip()

    try:
        return json.loads(text)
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
                        return json.loads(text[idx : i + 1])
                    except json.JSONDecodeError:
                        break

    raise ValueError(f"Could not extract valid JSON from LLM response:\n{text[:500]}")


def _compute_creativity_averages(evaluation: dict) -> dict:
    """Compute averages over las 5 dimensiones de `DIMENSIONS` (Paso 4)."""
    original_scores = []
    generated_scores = []
    for dim in DIMENSIONS:
        if dim in evaluation:
            entry = evaluation[dim]
            if isinstance(entry, dict):
                if "original" in entry:
                    original_scores.append(float(entry["original"]))
                if "generado" in entry:
                    generated_scores.append(float(entry["generado"]))

    avg_original = round(sum(original_scores) / len(original_scores), 2) if original_scores else None
    avg_generated = round(sum(generated_scores) / len(generated_scores), 2) if generated_scores else None
    return {"promedio_original": avg_original, "promedio_generado": avg_generated}


def _normalize_evaluation(eval_raw: dict) -> dict:
    """Ensure expected keys exist and have sensible defaults."""
    out = dict(eval_raw)
    for dim in DIMENSIONS:
        if dim not in out or not isinstance(out[dim], dict):
            out[dim] = {"original": None, "generado": None}
        else:
            # Solo conservar puntuaciones; el LLM no debe mezclar texto aquí
            d = out[dim]
            out[dim] = {
                "original": d.get("original"),
                "generado": d.get("generado"),
            }
    for key in [
        "expresiones_novelas_original",
        "expresiones_novelas_generado",
        "expresiones_no_pragmaticas_original",
        "expresiones_no_pragmaticas_generado",
    ]:
        if key not in out or not isinstance(out[key], list):
            out[key] = []
    if "preferencia" not in out:
        out["preferencia"] = None
    if "justificacion_preferencia" not in out:
        out["justificacion_preferencia"] = ""

    restas: dict[str, dict[str, str]] = {}
    raw_restas = out.get("motivos_restas_puntos")
    for dim in DIMENSIONS:
        blank = {"original": "", "generado": ""}
        if isinstance(raw_restas, dict) and isinstance(raw_restas.get(dim), dict):
            block = raw_restas[dim]
            blank["original"] = str(block.get("original", "") or "").strip()
            blank["generado"] = str(block.get("generado", "") or "").strip()
        restas[dim] = blank
    out["motivos_restas_puntos"] = restas
    return out


def evaluate_pair(
    story_id: str,
    original: dict,
    generated_text: str,
    client,
) -> dict:
    """Run the judge LLM for a single original/generated pair."""
    prompt = JUDGE_PROMPT.format(
        original_title=original["title"],
        original_author=original["author"],
        original_text=original["text"],
        generated_text=generated_text,
    )

    response = client.generate(
        prompt,
        system_prompt=None,
        temperature=0.2,
        max_tokens=JUDGE_MAX_OUTPUT_TOKENS,
    )

    evaluation = _extract_json(response)
    evaluation = _normalize_evaluation(evaluation)
    averages = _compute_creativity_averages(evaluation)

    result = {
        "story_id": story_id,
        "title": original["title"],
        "author": original["author"],
        "word_count_original": original["word_count"],
        "word_count_generated": len(generated_text.split()),
        "dimensions": {dim: evaluation.get(dim) for dim in DIMENSIONS},
        "expresiones_novelas_original": evaluation.get("expresiones_novelas_original", []),
        "expresiones_novelas_generado": evaluation.get("expresiones_novelas_generado", []),
        "expresiones_no_pragmaticas_original": evaluation.get("expresiones_no_pragmaticas_original", []),
        "expresiones_no_pragmaticas_generado": evaluation.get("expresiones_no_pragmaticas_generado", []),
        "motivos_restas_puntos": evaluation.get("motivos_restas_puntos", {}),
        "preferencia": evaluation.get("preferencia"),
        "justificacion_preferencia": evaluation.get("justificacion_preferencia", ""),
        "averages": averages,
    }
    return result


def process_story(
    story_id: str,
    stories: dict,
    client,
    delay: float = 10.0,
) -> dict | None:
    if story_id not in stories:
        print(f"  SKIP: '{story_id}' not found in selected_stories.json")
        return None

    generated_path = resolve_generated_story_path(story_id)
    if not generated_path:
        print(
            f"  SKIP: generated story not found (tried "
            f"{_generated_story_path_corpus(story_id)} and {_generated_story_path_legacy(story_id)})"
        )
        return None

    with open(generated_path, encoding="utf-8") as f:
        generated_text = f.read()

    original = stories[story_id]
    print(f"  Evaluating '{original['title']}' by {original['author']}...")

    result = None
    for attempt in range(3):
        try:
            result = evaluate_pair(story_id, original, generated_text, client)
            break
        except ClientError as e:
            if "429" in str(e) or "RESOURCE_EXHAUSTED" in str(e):
                wait = 45 if attempt < 2 else 0
                if wait:
                    print(f"  Rate limit (429), waiting {wait}s before retry...")
                    time.sleep(wait)
                else:
                    raise
            else:
                raise
        except ValueError as e:
            if "Could not extract valid JSON" in str(e) and attempt < 2:
                print(f"  JSON inválido o truncado, reintento {attempt + 2}/3 en 5s...")
                time.sleep(5.0)
            else:
                raise

    if result is None:
        raise RuntimeError("evaluate_pair failed after retries")

    avg = result["averages"]
    pref = result["preferencia"] or "—"
    print(
        f"  Novelty/Sensicality/Pragmaticality avg -> original: {avg['promedio_original']} | generated: {avg['promedio_generado']}"
    )
    print(f"  Preferencia: {pref}")
    return result


def build_summary(all_results: list[dict]) -> dict:
    """Build a consolidated summary following paper dimensions."""
    summary_rows = []
    overall_original = []
    overall_generated = []
    preference_counts = {"original": 0, "generado": 0}

    for r in all_results:
        avg = r["averages"]
        pref = (r["preferencia"] or "").lower()
        if pref in preference_counts:
            preference_counts[pref] += 1

        # Iteramos sobre DIMENSIONS para que ampliar/reducir las dims del
        # judge (Paso 4: ahora son 5) no requiera tocar este script.
        per_dim_rows = {
            dim: {
                "original": r["dimensions"].get(dim, {}).get("original"),
                "generado": r["dimensions"].get(dim, {}).get("generado"),
            }
            for dim in DIMENSIONS
        }
        summary_rows.append(
            {
                "story_id": r["story_id"],
                "title": r["title"],
                "author": r["author"],
                **per_dim_rows,
                "promedio_original": avg["promedio_original"],
                "promedio_generado": avg["promedio_generado"],
                "diferencia": (
                    round(avg["promedio_generado"] - avg["promedio_original"], 2)
                    if avg["promedio_original"] is not None and avg["promedio_generado"] is not None
                    else None
                ),
                "preferencia": r["preferencia"],
            }
        )
        if avg["promedio_original"] is not None:
            overall_original.append(avg["promedio_original"])
        if avg["promedio_generado"] is not None:
            overall_generated.append(avg["promedio_generado"])

    global_avg_original = round(sum(overall_original) / len(overall_original), 2) if overall_original else None
    global_avg_generated = round(sum(overall_generated) / len(overall_generated), 2) if overall_generated else None

    return {
        "total_stories_evaluated": len(all_results),
        "global_avg_original": global_avg_original,
        "global_avg_generated": global_avg_generated,
        "global_diferencia": (
            round(global_avg_generated - global_avg_original, 2)
            if global_avg_original is not None and global_avg_generated is not None
            else None
        ),
        "preferencia_conteo": preference_counts,
        "per_story": summary_rows,
    }


# ──────────────────────────────────────────────────────────────────────────────
# Main
# ──────────────────────────────────────────────────────────────────────────────


def parse_args():
    parser = argparse.ArgumentParser(
        description="Evaluate original vs. generated stories using close-reading (paper 2509.22641)."
    )
    parser.add_argument(
        "--provider",
        default=os.getenv("DEFAULT_PROVIDER", "openai"),
        choices=["openai", "gemini", "local"],
        help="LLM provider",
    )
    parser.add_argument(
        "--model",
        default=None,
        help="Model name",
    )
    parser.add_argument(
        "--story-id",
        default=None,
        help="Evaluate only a specific story ID",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=10.0,
        help="Seconds between stories (rate limits)",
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

    print(f"Provider: {args.provider} | Model: {model}")
    print("Evaluation: novelty, sensicality, pragmaticality + close reading (expressions)")
    client = resolve_client(args.provider, model)

    with open(SELECTED_STORIES_FILE, encoding="utf-8") as f:
        stories = json.load(f)

    os.makedirs(EVALUATIONS_DIR, exist_ok=True)

    if args.story_id:
        story_ids = [args.story_id]
    else:
        story_ids = discover_evaluable_story_ids()

    if not story_ids:
        print("No generated stories found. Run generate_stories.py first.")
        sys.exit(1)

    print(f"Evaluating: {story_ids}\n")

    all_results = []
    for i, story_id in enumerate(story_ids):
        if i > 0:
            print(f"  Waiting {args.delay}s...")
            time.sleep(args.delay)
        print(f"\n--- {story_id} ---")
        result = process_story(story_id, stories, client, delay=args.delay)
        if result is None:
            continue

        out_path = os.path.join(EVALUATIONS_DIR, f"{story_id}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        print(f"  Saved to {out_path}")

        all_results.append(result)

    if all_results:
        summary = build_summary(all_results)
        summary_path = os.path.join(EVALUATIONS_DIR, "summary.json")
        with open(summary_path, "w", encoding="utf-8") as f:
            json.dump(summary, f, ensure_ascii=False, indent=2)

        print(f"\n{'=' * 50}")
        print(f"SUMMARY ({summary['total_stories_evaluated']} stories)")
        print("  Novelty/Sensicality/Pragmaticality avg:")
        print(f"    Original:  {summary['global_avg_original']}")
        print(f"    Generated: {summary['global_avg_generated']}")
        print(f"    Difference: {summary['global_diferencia']}")
        print(
            f"  Preferencia: original={summary['preferencia_conteo']['original']} | generado={summary['preferencia_conteo']['generado']}"
        )
        print(f"  Saved to {summary_path}")


if __name__ == "__main__":
    main()

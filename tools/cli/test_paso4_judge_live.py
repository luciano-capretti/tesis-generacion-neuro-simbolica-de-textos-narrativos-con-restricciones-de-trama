"""Smoke live: corre el LaaJ nuevo (Paso 4, 5 dimensiones) sobre el último
cuento Modo 0 generado, usando el judge model real (Gemini). Confirma que
el LLM entiende el prompt nuevo y devuelve los 5 scores enteros 1-10
con sus rationales.

Corre dentro del container:
    docker compose exec -e PYTHONPATH=/app web python /app/scripts/test_paso4_judge_live.py
"""

from __future__ import annotations

import sys

from src.core.db.session import SessionLocal
from src.domains.evaluation.judge_dimensions import (
    DIMENSIONS,
    evaluate_generated_story_dimensions,
)
from src.llm import get_client
from src.llm.models import DEFAULT_JUDGE_MODEL

# ──────────────────────────────────────────────────────────────────────────────
# CLI · smoke LaaJ live (Paso 4)
# ──────────────────────────────────────────────────────────────────────────────


def main() -> int:
    db = SessionLocal()
    try:
        row = db.execute(
            # Último cuento Modo 0 con story_text no vacío.
            __import__("sqlalchemy").text(
                """
                SELECT story_text, run_id
                FROM story_generations
                WHERE mode_id = '0' AND story_text IS NOT NULL AND length(story_text) > 100
                ORDER BY created_at DESC
                LIMIT 1
                """
            )
        ).first()
    finally:
        db.close()

    if row is None:
        print("No hay cuentos modo 0 para evaluar")
        return 1

    story_text, run_id = row
    print(f"Evaluando run_id={run_id}, words={len(story_text.split())}")
    print(f"Judge model: {DEFAULT_JUDGE_MODEL}")
    print("-" * 70)

    judge_client = get_client(DEFAULT_JUDGE_MODEL)
    result = evaluate_generated_story_dimensions(
        story_text,
        judge_client,
        metadata={"smoke_test": True, "run_id": run_id},
        include_raw_response=True,
    )

    print("\n=== DIMENSIONES ===")
    for dim in DIMENSIONS:
        score = result["dimensions"].get(dim)
        ok = "OK" if isinstance(score, int) and 1 <= score <= 10 else "FAIL"
        print(f"  [{ok}] {dim:25s} = {score}")

    print(f"\naverage_score = {result['average_score']}")

    print("\n=== RATIONALES ===")
    for dim in DIMENSIONS:
        r = result["rationales"].get(dim, {})
        exp = r.get("explanation", "")
        miss = r.get("missing_for_excellence", "")
        ok = "OK" if exp and miss else "PARTIAL"
        print(f"  [{ok}] {dim}")
        print(f"    explanation: {exp[:120]}")
        print(f"    missing:     {miss[:120]}")

    print(f"\n=== JUSTIFICATION ===\n{result['justification']}")

    # Validaciones finales
    failures: list[str] = []
    for dim in DIMENSIONS:
        score = result["dimensions"].get(dim)
        if not isinstance(score, int):
            failures.append(f"{dim} no es int (got {type(score).__name__})")
        elif not 1 <= score <= 10:
            failures.append(f"{dim} fuera de rango 1-10 (got {score})")
    if not result["justification"]:
        failures.append("justification vacio")

    print("\n" + "=" * 70)
    if failures:
        print("FAIL:")
        for f in failures:
            print(f"  - {f}")
        print("\n--- raw response ---")
        print(result.get("raw_response", "")[:3000])
        return 1
    print("ALL CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())

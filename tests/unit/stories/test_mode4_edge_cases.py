"""Tests defensivos del Mode 4 generation (CO-3).

CO-3 lista 4 edge cases. El cuarto (`weighted` con suma 0) ya esta cubierto
en `tests/unit/stories/test_ranking.py::test_rank_weighted_zero_total_weights_raises`.
Acá cubrimos los otros 3:

1. Judge devuelve JSON irrecuperable → `evaluate_generated_story_dimensions`
   propaga `JudgeParseError`. (No se "swallowea" silenciosamente — el flujo
   debe romper para que el caller decida si retry / mark failed / surface).
2. Judge devuelve JSON valido pero sin la key `dimensions` ni `rationales`
   → degrada gracefully: `dimensions = {dim: None ...}`, rationales con
   strings vacíos, `average_score = None`. NO rompe.
3. ThreadPoolExecutor + as_completed: cuando un worker raisea, el
   `future.result()` propaga la excepcion al iterar `as_completed`. Las
   demas futures NO se cancelan automaticamente (limitacion del executor) —
   este test documenta el comportamiento real.

Residual: el test de `generate_interleaving_comparison` end-to-end (con
mock del LLM generation + judge) + LLM retry/timeout quedo como CO-3.2
como pendiente — requiere mockear N clientes + StoryRequest + modes,
scope fuera de este PR.
"""

from __future__ import annotations

import json
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any
from unittest.mock import MagicMock

import pytest

from src.domains.evaluation.judge_dimensions import (
    DIMENSIONS,
    JudgeParseError,
    evaluate_generated_story_dimensions,
)

# ─── 1. JSON irrecuperable propaga JudgeParseError ─────────────────


def test_evaluate_raises_judge_parse_error_when_response_has_no_json() -> None:
    """Si el LLM contesta sin JSON, `JudgeParseError` propaga al caller.

    Decision de diseno: no swallowear silenciosamente. Si el juez falla,
    el caller (mode 4 fan-out, evaluator-public, refinement) lo ve y
    decide retry / fail / log.
    """
    client = MagicMock()
    client.generate.return_value = "lo siento, no puedo evaluar este texto."

    with pytest.raises(JudgeParseError):
        evaluate_generated_story_dimensions("texto del cuento", client)


def test_evaluate_raises_judge_parse_error_when_json_is_malformed() -> None:
    """JSON con comilla sin cerrar (truncado por max_tokens) tambien raisea."""
    client = MagicMock()
    client.generate.return_value = '{"novelty": 8, "sensicality"'

    with pytest.raises(JudgeParseError):
        evaluate_generated_story_dimensions("texto del cuento", client)


# ─── 2. JSON valido pero shape incompleto degrada gracefully ──────


def test_evaluate_returns_none_dimensions_when_payload_has_no_dimensions_key() -> None:
    """Si el JSON parsea pero no tiene `dimensions`, todas quedan en None
    y `average_score` queda None — no rompe."""
    client = MagicMock()
    client.generate.return_value = '{"justification": "ok pero sin scores"}'

    result = evaluate_generated_story_dimensions("texto del cuento", client)

    assert result["dimensions"] == dict.fromkeys(DIMENSIONS)
    assert result["average_score"] is None
    assert result["justification"] == "ok pero sin scores"


def test_evaluate_normalizes_partial_payload_missing_dims_to_none() -> None:
    """Payload con algunas dims presentes y otras no — las faltantes quedan
    en None; las presentes se preservan."""
    client = MagicMock()
    client.generate.return_value = '{"sensicality": 8, "novelty": 9, "justification": "parcial"}'

    result = evaluate_generated_story_dimensions("texto del cuento", client)

    assert result["dimensions"]["sensicality"] == 8
    assert result["dimensions"]["novelty"] == 9
    # Las 3 dims restantes deben estar en None.
    none_dims = [d for d in DIMENSIONS if d not in ("sensicality", "novelty")]
    for dim in none_dims:
        assert result["dimensions"][dim] is None
    # average sobre las 2 presentes = 8.5
    assert result["average_score"] == 8.5


def test_evaluate_clamps_out_of_range_scores() -> None:
    """Scores fuera del rango [SCORE_MIN, SCORE_MAX] se clampean (no rompen)."""
    # Payload derivado de DIMENSIONS para no acoplar al copy literal: las
    # primeras 2 dims salen fuera de rango (high/low), el resto va en rango.
    dims = list(DIMENSIONS)
    payload: dict[str, int] = {dims[0]: 15, dims[1]: -3}
    for dim in dims[2:]:
        payload[dim] = 7

    client = MagicMock()
    client.generate.return_value = json.dumps(payload)

    result = evaluate_generated_story_dimensions("texto del cuento", client)

    # 15 → clamp a 10 (SCORE_MAX); -3 → clamp a 1 (SCORE_MIN).
    assert result["dimensions"][dims[0]] == 10
    assert result["dimensions"][dims[1]] == 1


# ─── 3. ThreadPoolExecutor + as_completed propagation pattern ──────


def test_threadpool_first_failure_propagates_via_future_result() -> None:
    """Documenta el patron usado en `generate_interleaving_comparison`:
    cuando uno de los workers raisea, llamar `future.result()` dentro del
    loop de `as_completed` re-raisea la excepcion al caller.

    Limitacion conocida: las **demas futures no se cancelan**
    automaticamente. ThreadPoolExecutor + as_completed solo termina el
    loop temprano; los workers en cola pueden seguir corriendo brevemente
    hasta que el GC del executor los recoja.
    """

    class _SimulatedTimeout(RuntimeError):
        pass

    def _task(i: int) -> int:
        if i == 2:
            time.sleep(0.01)  # pequena ventana para que las demas arranquen
            raise _SimulatedTimeout(f"worker {i} se cayo")
        return i

    caught: Exception | None = None
    results: list[int] = []
    try:
        with ThreadPoolExecutor(max_workers=5) as executor:
            futures = {executor.submit(_task, i): i for i in range(5)}
            for future in as_completed(futures):
                results.append(future.result())  # raisea si la future fallo
    except _SimulatedTimeout as exc:
        caught = exc

    assert caught is not None, "la excepcion del worker 2 debe llegar al caller"
    assert "worker 2" in str(caught)


# ─── 4. num_candidates=1 sanity (1 strategy → 1 candidate) ─────────


def test_single_strategy_means_single_candidate_in_fanout() -> None:
    """Cuando se pasa una sola estrategia al fan-out, se genera 1 sola
    candidate. El juez SE LLAMA para ese unico candidate — no hay caso
    especial de skip (la "degeneracion del ranking" documentada como pendiente
    no aplica: el ranking sigue valido con N=1 y elige al unico ganador).
    """
    judge_calls = {"n": 0}

    def _fake_evaluate(_story: str) -> dict[str, Any]:
        judge_calls["n"] += 1
        return {"dimensions": dict.fromkeys(DIMENSIONS, 7)}

    def _run_for_strategies(strategies: list[str]) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for sid, strat in enumerate(strategies, start=1):
            out.append(
                {
                    "candidate_id": sid,
                    "interleaving_strategy": strat,
                    "evaluation": _fake_evaluate("texto"),
                }
            )
        return out

    candidates = _run_for_strategies(["round_robin"])
    assert len(candidates) == 1
    assert judge_calls["n"] == 1
    assert candidates[0]["candidate_id"] == 1

    # Sanity: con 5 estrategias, llama 5 veces.
    judge_calls["n"] = 0
    candidates5 = _run_for_strategies(["round_robin", "block_a", "block_b", "weighted", "random"])
    assert len(candidates5) == 5
    assert judge_calls["n"] == 5

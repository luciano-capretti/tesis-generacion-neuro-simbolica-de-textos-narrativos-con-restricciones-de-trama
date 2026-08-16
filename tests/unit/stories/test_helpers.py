"""Tests para helpers del package stories/services/story.

Carry-over del code review de PR-DB3: cubrir los 4 shapes que
`extract_token_info` debe tolerar.
"""

from __future__ import annotations

import pytest

from src.domains.stories.services.story.helpers import extract_token_info

# ──────────────────────────────────────────────────────────────────────────────
# TEST · story helpers
# ──────────────────────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "response,expected",
    [
        # Caso 1: single-candidate via llm_completion (modes 0..3 + /requerimiento).
        (
            {
                "llm_completion": {
                    "prompt_tokens": 100,
                    "completion_tokens": 200,
                    "total_tokens": 300,
                    "finish_reason": "stop",
                },
            },
            {
                "prompt_tokens": 100,
                "completion_tokens": 200,
                "total_tokens": 300,
                "finish_reason": "stop",
            },
        ),
        # Caso 2: multi-candidate via llm_generation.usage (mode 4 + pairs).
        (
            {
                "llm_generation": {
                    "usage": {
                        "prompt_tokens": 1500,
                        "completion_tokens": 800,
                        "total_tokens": 2300,
                    },
                    "finish_reason": "stop",
                },
            },
            {
                "prompt_tokens": 1500,
                "completion_tokens": 800,
                "total_tokens": 2300,
                "finish_reason": "stop",
            },
        ),
        # Caso 3: ningun shape presente — todos los campos NULL.
        (
            {"story": "x", "mode": "0"},
            {
                "prompt_tokens": None,
                "completion_tokens": None,
                "total_tokens": None,
                "finish_reason": None,
            },
        ),
        # Caso 4: valores no-numericos en prompt_tokens → ese field NULL, otros OK.
        (
            {
                "llm_completion": {
                    "prompt_tokens": "not-a-number",
                    "completion_tokens": 50,
                    "total_tokens": 50,
                    "finish_reason": "length",
                },
            },
            {
                "prompt_tokens": None,
                "completion_tokens": 50,
                "total_tokens": 50,
                "finish_reason": "length",
            },
        ),
        # Caso 5: ambos shapes presentes → llm_completion gana
        # (por el orden de fallback `completion or usage or {}`).
        (
            {
                "llm_completion": {
                    "prompt_tokens": 10,
                    "completion_tokens": 20,
                    "total_tokens": 30,
                    "finish_reason": "stop",
                },
                "llm_generation": {
                    "usage": {"prompt_tokens": 999, "completion_tokens": 888, "total_tokens": 1887},
                    "finish_reason": "length",
                },
            },
            {
                "prompt_tokens": 10,
                "completion_tokens": 20,
                "total_tokens": 30,
                "finish_reason": "stop",
            },
        ),
    ],
    ids=["llm_completion", "llm_generation_usage", "no_shape", "non_numeric", "both_present_completion_wins"],
)
def test_extract_token_info_handles_all_shapes(response: dict, expected: dict) -> None:
    result = extract_token_info(response)
    assert dict(result) == expected

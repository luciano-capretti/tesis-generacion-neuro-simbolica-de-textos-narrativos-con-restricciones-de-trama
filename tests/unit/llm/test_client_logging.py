"""Logging del facade ClientLLM (cierra el PR chore/structured-llm-logging).

Verifica:
    - INFO: UNA sola línea por llamada con el resultado (ok · tokens · finish · latencia),
      SIN el prompt ni la respuesta literal.
    - DEBUG: además el dump del prompt literal (con el contenido).
    - Error: una línea [Provider] model · error y la excepción se re-levanta.

Se instancia ClientLLM con provider 'local' (no requiere api_key ni red) y se
reemplaza provider_impl por un fake, para no hablar con ningún LLM real.
"""

from __future__ import annotations

import logging

import pytest

from src.llm.base import ChatMessage, LLMCompletion
from src.llm.client import ClientLLM

# ──────────────────────────────────────────────────────────────────────────────
# TEST · client logging
# ──────────────────────────────────────────────────────────────────────────────


class _FakeProvider:
    def __init__(self, *, result: LLMCompletion | None = None, exc: Exception | None = None) -> None:
        self._result = result
        self._exc = exc
        self.calls: list[list[ChatMessage]] = []

    def generate(
        self,
        messages: list[ChatMessage],
        *,
        temperature: float,
        max_tokens: int | None,
        stream: bool,
    ) -> LLMCompletion:
        self.calls.append(messages)
        if self._exc is not None:
            raise self._exc
        assert self._result is not None
        return self._result


def _client_with(provider_impl: _FakeProvider) -> ClientLLM:
    client = ClientLLM(provider="local", model="test-model")
    client.provider_impl = provider_impl  # type: ignore[assignment]
    return client


def test_ok_is_a_single_line_without_prompt_at_info(caplog: pytest.LogCaptureFixture) -> None:
    res: LLMCompletion = {"text": "hola", "finish_reason": "STOP", "total_tokens": 42}
    client = _client_with(_FakeProvider(result=res))

    with caplog.at_level(logging.INFO, logger="src.llm.client"):
        out = client.generate("contenido del prompt", system_prompt="instruccion de sistema")

    assert out == "hola"
    # Exactamente una línea de log en INFO (sin el prompt, sin la respuesta literal).
    records = [r for r in caplog.records if r.name == "src.llm.client"]
    assert len(records) == 1, [r.getMessage() for r in records]
    msg = records[0].getMessage()
    assert "ok" in msg and "42 tok" in msg and "finish=STOP" in msg and "test-model" in msg
    assert "contenido del prompt" not in msg
    assert "prompt literal" not in msg


def test_debug_adds_prompt_literal(caplog: pytest.LogCaptureFixture) -> None:
    res: LLMCompletion = {"text": "x", "finish_reason": None, "total_tokens": None}
    client = _client_with(_FakeProvider(result=res))

    with caplog.at_level(logging.DEBUG, logger="src.llm.client"):
        client.generate("contenido secreto del cuento", system_prompt=None)

    joined = "\n".join(r.getMessage() for r in caplog.records)
    assert "prompt literal" in joined
    assert "contenido secreto del cuento" in joined
    # tokens/finish None se renderizan como "?".
    assert "? tok" in joined and "finish=?" in joined


def test_error_logged_and_reraised(caplog: pytest.LogCaptureFixture) -> None:
    client = _client_with(_FakeProvider(exc=RuntimeError("boom")))

    with caplog.at_level(logging.INFO, logger="src.llm.client"), pytest.raises(RuntimeError, match="boom"):
        client.generate("p")

    joined = "\n".join(r.getMessage() for r in caplog.records)
    assert "error" in joined and "RuntimeError" in joined and "test-model" in joined
    assert "ok" not in joined


def test_generate_completion_also_logs_single_ok_line(caplog: pytest.LogCaptureFixture) -> None:
    res: LLMCompletion = {"text": "ok", "finish_reason": "STOP", "total_tokens": 7}
    client = _client_with(_FakeProvider(result=res))

    with caplog.at_level(logging.INFO, logger="src.llm.client"):
        out = client.generate_completion("prompt", system_prompt=None)

    assert out["text"] == "ok"
    records = [r for r in caplog.records if r.name == "src.llm.client"]
    assert len(records) == 1
    assert "ok" in records[0].getMessage() and "7 tok" in records[0].getMessage()

"""Regresión: timeouts del SDK del provider se mapean a LLMTimeoutError (504).

Garantiza que un cuelgue de upstream (OpenAI saturado, red lenta) no quede
zombie en el job sino que se propague como DomainError consumible por el
handler central → 504 al cliente.
"""

from __future__ import annotations

from unittest.mock import MagicMock

import httpx
import openai
import pytest

from src.core.errors import LLMTimeoutError
from src.llm.gemini_client import GeminiProvider
from src.llm.openai_client import OpenAIProvider

# ──────────────────────────────────────────────────────────────────────────────
# TEST · timeout mapping
# ──────────────────────────────────────────────────────────────────────────────


def test_openai_provider_maps_apitimeouterror_to_llmtimeouterror() -> None:
    client = MagicMock()
    client.chat.completions.create.side_effect = openai.APITimeoutError(
        request=httpx.Request("POST", "https://api.openai.com/v1/chat/completions"),
    )
    provider = OpenAIProvider(client, "gpt-4o")

    with pytest.raises(LLMTimeoutError) as exc_info:
        provider.generate(
            [{"role": "user", "content": "hola"}],
            temperature=0.7,
            max_tokens=100,
            stream=False,
        )

    assert exc_info.value.status_code == 504


def test_gemini_provider_maps_httpx_timeout_to_llmtimeouterror() -> None:
    client = MagicMock()
    client.models.generate_content.side_effect = httpx.ReadTimeout("upstream took too long")
    provider = GeminiProvider(client, "gemini-3.1-pro")

    with pytest.raises(LLMTimeoutError) as exc_info:
        provider.generate(
            [{"role": "user", "content": "hola"}],
            temperature=0.7,
            max_tokens=100,
            stream=False,
        )

    assert exc_info.value.status_code == 504

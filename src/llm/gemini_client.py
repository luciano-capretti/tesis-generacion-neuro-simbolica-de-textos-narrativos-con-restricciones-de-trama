from typing import Any

import httpx
from google import genai
from google.genai.types import GenerateContentConfigDict

from src.core.errors import LLMTimeoutError

from .base import BaseLLMProvider, ChatMessage, LLMCompletion, serialize_raw_response

# ──────────────────────────────────────────────────────────────────────────────
# LLM PROVIDER · Gemini
# ──────────────────────────────────────────────────────────────────────────────


def _gemini_finish_reason_name(val: Any) -> str | None:
    if val is None:
        return None
    if hasattr(val, "name"):
        return str(val.name)
    return str(val)


class GeminiProvider(BaseLLMProvider):
    def __init__(self, client: genai.Client, model_id: str):
        self.client = client
        self.model_id = model_id

    def generate(
        self,
        messages: list[ChatMessage],
        *,
        temperature: float,
        max_tokens: int | None,
        stream: bool,
    ) -> LLMCompletion:
        prompt = messages[-1]["content"]
        system_instruction = next((m["content"] for m in messages if m["role"] == "system"), None)

        # `genai` SDK requiere `GenerateContentConfigDict` (TypedDict) o el
        # objeto pydantic equivalente. Usamos el TypedDict para que mypy
        # strict valide las keys.
        config: GenerateContentConfigDict = {"temperature": temperature}
        if max_tokens is not None:
            config["max_output_tokens"] = max_tokens

        if system_instruction:
            config["system_instruction"] = system_instruction

        try:
            if stream:
                stream_response = self.client.models.generate_content_stream(
                    model=self.model_id,
                    contents=prompt,
                    config=config,
                )
                text = "".join(chunk.text or "" for chunk in stream_response)
                return {
                    "text": text,
                    "finish_reason": None,
                    "prompt_tokens": None,
                    "completion_tokens": None,
                    "total_tokens": None,
                    "raw": None,
                }

            response = self.client.models.generate_content(
                model=self.model_id,
                contents=prompt,
                config=config,
            )
        except httpx.TimeoutException as exc:
            # genai usa httpx por debajo; el timeout configurado en HttpOptions
            # se propaga como httpx.TimeoutException. Lo mapeamos al DomainError
            # común para que el handler central responda 504.
            raise LLMTimeoutError() from exc

        text = response.text or ""
        finish_reason: str | None = None
        cands = getattr(response, "candidates", None)
        if cands:
            finish_reason = _gemini_finish_reason_name(getattr(cands[0], "finish_reason", None))

        pt: int | None = None
        ct: int | None = None
        tt: int | None = None
        um = getattr(response, "usage_metadata", None)
        if um is not None:
            pt = getattr(um, "prompt_token_count", None)
            ct = getattr(um, "candidates_token_count", None) or getattr(um, "candidates_tokens", None)
            tt = getattr(um, "total_token_count", None)

        return {
            "text": text,
            "finish_reason": finish_reason,
            "prompt_tokens": pt,
            "completion_tokens": ct,
            "total_tokens": tt,
            "raw": serialize_raw_response(response),
        }

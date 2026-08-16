from typing import Any

import openai
from openai import OpenAI

from src.core.errors import LLMTimeoutError

from .base import BaseLLMProvider, ChatMessage, LLMCompletion, serialize_raw_response

# ──────────────────────────────────────────────────────────────────────────────
# LLM PROVIDER · OpenAI
# ──────────────────────────────────────────────────────────────────────────────


class OpenAIProvider(BaseLLMProvider):
    def __init__(self, client: OpenAI, model: str):
        self.client = client
        self.model = model

    def generate(
        self,
        messages: list[ChatMessage],
        *,
        temperature: float,
        max_tokens: int | None,
        stream: bool,
    ) -> LLMCompletion:
        # gpt-5* (y reasoning models o*) cambian la API: usan
        # `max_completion_tokens` en vez de `max_tokens`, y solo aceptan
        # temperature=1 (default). Para no romper gpt-4*, hacemos branch.
        is_new_api = self.model.startswith(("gpt-5", "o1", "o3", "o4"))

        kwargs: dict[str, Any] = {
            "model": self.model,
            "messages": messages,
            "stream": stream,
        }
        if not is_new_api:
            kwargs["temperature"] = temperature
        if max_tokens is not None:
            kwargs["max_completion_tokens" if is_new_api else "max_tokens"] = max_tokens

        try:
            response = self.client.chat.completions.create(**kwargs)
            if stream:
                # Iteración dentro del try: si un chunk llega tarde mid-stream,
                # el SDK levanta APITimeoutError acá, no en `.create()`.
                text = "".join(chunk.choices[0].delta.content or "" for chunk in response)
                return {
                    "text": text,
                    "finish_reason": None,
                    "prompt_tokens": None,
                    "completion_tokens": None,
                    "total_tokens": None,
                    "raw": None,
                }
        except openai.APITimeoutError as exc:
            # Mapear a DomainError del dominio para que el handler central
            # responda 504 con mensaje user-facing.
            raise LLMTimeoutError() from exc

        choice = response.choices[0]
        message = choice.message
        content = message.content
        finish_reason = getattr(choice, "finish_reason", None)
        raw = serialize_raw_response(response)

        pt: int | None = None
        ct: int | None = None
        tt: int | None = None
        usage = getattr(response, "usage", None)
        if usage is not None:
            pt = getattr(usage, "prompt_tokens", None)
            ct = getattr(usage, "completion_tokens", None)
            tt = getattr(usage, "total_tokens", None)

        if content:
            return {
                "text": content,
                "finish_reason": finish_reason,
                "prompt_tokens": pt,
                "completion_tokens": ct,
                "total_tokens": tt,
                "raw": raw,
            }

        refusal = getattr(message, "refusal", None)
        if refusal:
            return {
                "text": f"[REFUSAL: {refusal}]",
                "finish_reason": finish_reason or "content_filter",
                "prompt_tokens": pt,
                "completion_tokens": ct,
                "total_tokens": tt,
                "raw": raw,
            }

        fr = finish_reason or "unknown"
        return {
            "text": f"[NO_TEXT finish_reason={fr}]",
            "finish_reason": finish_reason,
            "prompt_tokens": pt,
            "completion_tokens": ct,
            "total_tokens": tt,
            "raw": raw,
        }

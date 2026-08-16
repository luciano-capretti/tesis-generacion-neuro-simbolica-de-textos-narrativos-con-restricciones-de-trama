from typing import Any, Literal, TypedDict

# ──────────────────────────────────────────────────────────────────────────────
# LLM · tipos base + helpers de completion
# ──────────────────────────────────────────────────────────────────────────────

ProviderName = Literal["openai", "gemini", "local"]

SUPPORTED_PROVIDERS: frozenset[ProviderName] = frozenset({"openai", "gemini", "local"})


class ChatMessage(TypedDict):
    role: Literal["system", "user", "assistant"]
    content: str


def build_messages(prompt: str, system_prompt: str | None) -> list[ChatMessage]:
    messages: list[ChatMessage] = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})
    return messages


class LLMCompletion(TypedDict, total=False):
    """Salida canónica del proveedor (no sólo texto)."""

    text: str
    finish_reason: str | None
    prompt_tokens: int | None
    completion_tokens: int | None
    total_tokens: int | None
    # Dump JSON-safe del objeto de respuesta del SDK (OpenAI/Gemini). Opcional:
    # `None` en streaming o si la serialización falla. Lo consume la tabla
    # satélite `story_generation_prompts`; los demás callers lo ignoran.
    raw: dict[str, Any] | None


class BaseLLMProvider:
    def generate(
        self,
        messages: list[ChatMessage],
        *,
        temperature: float,
        max_tokens: int | None,
        stream: bool,
    ) -> LLMCompletion:
        raise NotImplementedError


def serialize_raw_response(response: Any) -> dict[str, Any] | None:
    """Dump JSON-safe del objeto de respuesta del SDK (pydantic v2 tanto en
    OpenAI como en google-genai). Best-effort: cualquier fallo de serialización
    devuelve `None` para que un artefacto de auditoría nunca rompa la generación."""
    if response is None:
        return None
    try:
        dump = response.model_dump(mode="json")
    except Exception:  # noqa: BLE001 — el raw es opcional; no debe propagar errores
        return None
    return dump if isinstance(dump, dict) else None


def heuristic_truncated(finish_reason: str | None, text: str) -> bool:
    """Heuristica superficial: modelo corto por max_tokens vs cierre deficiente."""
    fr = str(finish_reason or "").upper()
    if fr and ("LENGTH" in fr or ("MAX" in fr and "TOKEN" in fr) or "MAX_OUTPUT" in fr):
        return True
    t = (text or "").rstrip()
    if not t:
        return False
    if t.endswith(('"', "'", "»")):
        t = t.rstrip("\"'»").rstrip()
    return not t.endswith((".", "!", "?", "…", '"'))


def completion_to_wire_dict(meta: dict[str, Any]) -> dict[str, Any]:
    """Para persistir dentro de story_generations.llm_response_json."""
    fin = meta.get("finish_reason")
    text = meta.get("text") or ""
    usage: dict[str, Any] | None = None
    if (
        meta.get("prompt_tokens") is not None
        or meta.get("completion_tokens") is not None
        or meta.get("total_tokens") is not None
    ):
        usage = {
            "prompt_tokens": meta.get("prompt_tokens"),
            "completion_tokens": meta.get("completion_tokens"),
            "total_tokens": meta.get("total_tokens"),
        }
    return {
        "finish_reason": fin,
        "truncated_heuristic": heuristic_truncated(fin, text),
        "usage": usage,
        "completion_word_count_estimate": len(text.split()) if text else 0,
    }

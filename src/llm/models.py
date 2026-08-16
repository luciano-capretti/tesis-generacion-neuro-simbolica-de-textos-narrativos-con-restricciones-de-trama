from typing import TYPE_CHECKING, TypedDict

from src.core.config import settings

# importar la factory de manera perezosa (lazy) dentro de get_client para evitar importaciones circulares en tiempo de ejecución
if TYPE_CHECKING:
    from src.llm.client import ClientLLM

# ──────────────────────────────────────────────────────────────────────────────
# LLM · registro de modelos + provider
# ──────────────────────────────────────────────────────────────────────────────


class ModelEntry(TypedDict, total=False):
    model: str
    provider: str
    base_url: str | None
    api_key: str | None


MODELS: list[ModelEntry] = [
    {"model": "gpt-5.4-mini", "provider": "openai"},
    {"model": "gpt-5.5", "provider": "openai"},
    {"model": "gemini-3.1-pro-preview", "provider": "gemini"},
    {"model": "gemini-3.5-flash", "provider": "gemini"},
    {"model": "gemini-3-flash-preview", "provider": "gemini"},
    {"model": "gemini-3.1-flash-lite-preview", "provider": "gemini"},
    {"model": "gemini-2.5-pro", "provider": "gemini"},
    {"model": "gemini-2.5-flash", "provider": "gemini"},
    # Legacy: se mantienen disponibles para poder comparar generaciones
    # nuevas (gpt-5.x / gemini-3.x) contra las que existen en la base
    # generadas con la familia anterior.
    {"model": "gpt-4o-mini", "provider": "openai"},
    {"model": "gpt-4o", "provider": "openai"},
    {"model": "gpt-3.5-turbo", "provider": "openai"},
    # Ejemplo de modelo local usando LM Studio (OpenAI-compatible).
    {
        "model": "lmstudio-local",
        "provider": "local",
        "base_url": settings.lmstudio_base_url,
    },
]


DEFAULT_GENERATION_MODEL = "gpt-5.4-mini"
DEFAULT_JUDGE_MODEL = "gemini-3-flash-preview"


def get_models() -> list[str]:
    return [x["model"] for x in MODELS]


def _find_model_entry(model: str) -> ModelEntry:
    for entry in MODELS:
        if entry["model"] == model:
            return entry
    raise RuntimeError(f"Modelo no habilitado: {model}")


def get_client(modelo: str) -> "ClientLLM":
    entry = _find_model_entry(modelo)
    from src.llm.factory import get_client_for_entry

    return get_client_for_entry(entry)

"""Factory para crear clientes LLM.

Esta fábrica centraliza la creación de clientes LLM.
Cada cliente se configura según la entrada del modelo
"""

from typing import TYPE_CHECKING, cast

from src.core.config import settings

from .base import ProviderName
from .client import ClientLLM
from .models import MODELS

if TYPE_CHECKING:
    # `ModelEntry` solo se usa en anotaciones. Al estar bajo TYPE_CHECKING
    # evita potenciales ciclos si algun submodulo de .models llega a
    # importar factory en su top-level.
    from .models import ModelEntry

# ──────────────────────────────────────────────────────────────────────────────
# LLM FACTORY · resolución de clientes
# ──────────────────────────────────────────────────────────────────────────────


def resolve_client(
    provider: str,
    model: str,
    *,
    base_url: str | None = None,
    api_key: str | None = None,
) -> ClientLLM:
    normalized_raw = provider.lower()
    if normalized_raw not in ("openai", "gemini", "local"):
        raise ValueError(f"Proveedor no soportado: {provider}")
    normalized = cast(ProviderName, normalized_raw)

    key = api_key
    if not key:
        if normalized == "openai":
            key = settings.openai_api_key
        elif normalized == "gemini":
            key = settings.gemini_api_key
        elif normalized == "local":
            key = settings.local_api_key

    return ClientLLM(provider=normalized, model=model, api_key=key, base_url=base_url)


def get_client_for_entry(entry: "ModelEntry") -> ClientLLM:
    return resolve_client(
        entry["provider"],
        entry["model"],
        base_url=entry.get("base_url"),
        api_key=entry.get("api_key"),
    )


def build_client_by_provider(provider: str | None) -> ClientLLM:
    """Construye un `ClientLLM` a partir del nombre del proveedor.

    Busca el primer entry en `MODELS` cuyo campo `provider` coincida con el
    nombre dado. Si `provider` es None, usa `settings.default_provider`.
    Soporta aliases (`google` -> `gemini`).

    Vivia en `axis_of_interest/utils.py` y dependia de `infrastructure/`; se
    movio aca en R3.4 para romper el acoplamiento inverso del dominio puro
    hacia la capa de infraestructura.
    """
    chosen = (provider or settings.default_provider or "").lower()

    for entry in MODELS:
        if entry.get("provider", "").lower() == chosen:
            return get_client_for_entry(entry)

    alias_map = {"google": "gemini", "g": "gemini"}
    mapped = alias_map.get(chosen)
    if mapped:
        for entry in MODELS:
            if entry.get("provider", "").lower() == mapped:
                return get_client_for_entry(entry)

    raise ValueError(f"Proveedor no soportado o no configurado: {provider}")

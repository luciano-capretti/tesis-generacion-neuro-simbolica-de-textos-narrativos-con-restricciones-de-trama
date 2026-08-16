"""Tests del provider resolution en src/llm/.

Cubre:
- `get_client(model_name)` resuelve a OpenAI / Gemini / Local por modelo conocido.
- Modelo desconocido -> RuntimeError descriptivo.
- `build_client_by_provider(provider)` resuelve por provider explicito.
- Alias `google` -> `gemini`.
- Provider None -> `settings.default_provider`.
- Provider desconocido -> ValueError descriptivo.
"""

from __future__ import annotations

import pytest

from src.llm import get_client
from src.llm.client import ClientLLM
from src.llm.factory import build_client_by_provider, resolve_client

# ─── get_client por modelo ────────────────────────────────────────


def test_get_client_resolves_openai_model() -> None:
    client = get_client("gpt-5.4-mini")
    assert isinstance(client, ClientLLM)
    assert client.provider == "openai"
    assert client.model == "gpt-5.4-mini"


def test_get_client_resolves_gemini_model() -> None:
    client = get_client("gemini-3-flash-preview")
    assert isinstance(client, ClientLLM)
    assert client.provider == "gemini"


def test_get_client_resolves_local_model() -> None:
    client = get_client("lmstudio-local")
    assert isinstance(client, ClientLLM)
    assert client.provider == "local"


def test_get_client_unknown_model_raises_runtime_error() -> None:
    with pytest.raises(RuntimeError, match="Modelo no habilitado"):
        get_client("modelo-que-no-existe")


# ─── build_client_by_provider ─────────────────────────────────────


def test_build_client_by_provider_resolves_openai() -> None:
    client = build_client_by_provider("openai")
    assert client.provider == "openai"


def test_build_client_by_provider_alias_google_resolves_to_gemini() -> None:
    client = build_client_by_provider("google")
    assert client.provider == "gemini"


def test_build_client_by_provider_none_uses_default(monkeypatch: pytest.MonkeyPatch) -> None:
    """Si provider=None se usa `settings.default_provider`."""
    from src.core import config as core_config

    monkeypatch.setattr(core_config.settings, "default_provider", "openai")
    client = build_client_by_provider(None)
    assert client.provider == "openai"


def test_build_client_by_provider_unknown_raises_value_error() -> None:
    with pytest.raises(ValueError, match="Proveedor no soportado"):
        build_client_by_provider("magicllm")


# ─── resolve_client validaciones ──────────────────────────────────


def test_resolve_client_rejects_unknown_provider() -> None:
    with pytest.raises(ValueError, match="Proveedor no soportado"):
        resolve_client("magicllm", "some-model")


def test_resolve_client_accepts_custom_base_url() -> None:
    client = resolve_client("local", "lmstudio-local", base_url="http://custom:1234/v1")
    assert client.provider == "local"

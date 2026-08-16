"""Tests del endpoint GET /api/config (flags de UI dependientes del entorno)."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest

from src.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient

# ──────────────────────────────────────────────────────────────────────────────
# TEST · UI config endpoint
# ──────────────────────────────────────────────────────────────────────────────


async def test_config_reports_dark_mode_flag(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # El SPA usa este flag para forzar light y ocultar el toggle en producción.
    monkeypatch.setattr(settings, "dark_mode_enabled", True)
    assert (await client.get("/api/config")).json() == {"dark_mode_enabled": True}

    monkeypatch.setattr(settings, "dark_mode_enabled", False)
    assert (await client.get("/api/config")).json() == {"dark_mode_enabled": False}

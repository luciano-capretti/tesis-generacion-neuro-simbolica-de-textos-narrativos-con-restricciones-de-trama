"""Tests del helper `get_client_ip` (rate_limit).

Cubre: leftmost de X-Forwarded-For, fallback a la IP remota cuando no hay XFF o el
XFF es basura, y None cuando nada parsea como IP.
"""

from __future__ import annotations

from starlette.requests import Request

from src.api.rate_limit import get_client_ip

# ──────────────────────────────────────────────────────────────────────────────
# TEST · get_client_ip
# ──────────────────────────────────────────────────────────────────────────────


def _req(headers: dict[str, str] | None = None, client: tuple[str, int] | None = ("9.9.9.9", 1234)) -> Request:
    scope = {
        "type": "http",
        "headers": [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()],
        "client": client,
    }
    return Request(scope)


def test_uses_leftmost_forwarded_for() -> None:
    assert get_client_ip(_req({"x-forwarded-for": "1.2.3.4, 10.0.0.1, proxy"})) == "1.2.3.4"


def test_falls_back_to_remote_address_without_xff() -> None:
    assert get_client_ip(_req(client=("9.9.9.9", 1234))) == "9.9.9.9"


def test_garbage_xff_falls_back_to_remote_address() -> None:
    assert get_client_ip(_req({"x-forwarded-for": "not-an-ip"}, client=("9.9.9.9", 1234))) == "9.9.9.9"


def test_no_client_uses_slowapi_localhost_fallback() -> None:
    # Sin XFF y sin `client` en el scope, slowapi devuelve "127.0.0.1" (IP válida).
    assert get_client_ip(_req(client=None)) == "127.0.0.1"

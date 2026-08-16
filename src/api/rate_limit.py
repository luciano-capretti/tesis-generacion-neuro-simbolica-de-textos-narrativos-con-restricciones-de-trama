"""Rate limiter por endpoint para el flow publico.

Implementado como FastAPI dependency (no decorador SlowAPI) porque la
dependency corre ANTES de la validacion Pydantic del body: si un cliente
manda un body invalido, igual queda contado contra el rate-limit (sin
esto, un script de spam con body roto pasaria por debajo del 429).

Key: prefiere `x-client-fingerprint` (header opcional del cliente, ver
`frontend/src/lib/api.ts`); si no esta, cae a IP remota.

Storage: in-memory por proceso. Suficiente para 1 worker uvicorn (caso
actual del estudio). Con > 1 worker, cada proceso tiene su propia cuota
-> warning en startup (ver `app_factory._warn_if_multiworker`). Si se
escala, pasar `MemoryStorage` a Redis aca.

Uso desde routers:

    from src.api.rate_limit import rate_limit_dependency

    @router.post(
        "/pairs",
        dependencies=[Depends(rate_limit_dependency(["5/minute", "50/day"]))],
    )
    def create_pair(...): ...
"""

from __future__ import annotations

import ipaddress
import time
from collections.abc import Callable, Iterable

from fastapi import HTTPException, Request
from limits import parse as parse_limit
from limits.storage import MemoryStorage
from limits.strategies import FixedWindowRateLimiter
from slowapi.util import get_remote_address

# ──────────────────────────────────────────────────────────────────────────────
# RATE LIMITER · flow público
# ──────────────────────────────────────────────────────────────────────────────


def get_client_ip(request: Request) -> str | None:
    """IP real del cliente, saneada.

    Detrás de un proxy (Railway) la IP real viene en `X-Forwarded-For` como lista
    `client, proxy1, proxy2`; probamos primero el leftmost y, si no parsea, caemos a
    la IP remota directa. Devuelve `None` si nada parsea como IP (no rompe el INSERT
    en una columna INET)."""
    candidates: list[str] = []
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        candidates.append(forwarded.split(",")[0].strip())
    candidates.append(get_remote_address(request))
    for candidate in candidates:
        if not candidate:
            continue
        try:
            return str(ipaddress.ip_address(candidate))
        except ValueError:
            continue
    return None


def _client_key(request: Request) -> str:
    fp = request.headers.get("x-client-fingerprint")
    if isinstance(fp, str) and fp.strip():
        return f"fp:{fp.strip()[:64]}"
    return f"ip:{get_remote_address(request)}"


_dep_storage = MemoryStorage()
_dep_strategy = FixedWindowRateLimiter(_dep_storage)


def rate_limit_dependency(rates: Iterable[str], *, scope: str | None = None) -> Callable[[Request], None]:
    """Devuelve una dependency de FastAPI que chequea TODOS los `rates` (AND)
    contra la misma key (fingerprint o IP). Lanza `HTTPException(429)` si
    alguno supera, con `Retry-After` calculado al reset del primer limite
    excedido.

    `scope` (opcional) se incluye en la key del bucket. Sin scope, la key del
    limiter deriva solo de `(rate_string, fingerprint)`: dos endpoints que pasan
    el MISMO string (p. ej. eval y survey con "10/minute") caen en el MISMO
    bucket y se restan entre si. Pasar un `scope` distinto por endpoint los
    separa aunque compartan el rate string.
    """
    parsed = [parse_limit(r) for r in rates]

    def _dep(request: Request) -> None:
        key = _client_key(request)
        ids = (scope, key) if scope else (key,)
        for item in parsed:
            if not _dep_strategy.hit(item, *ids):
                stats = _dep_strategy.get_window_stats(item, *ids)
                retry = max(1, int(stats.reset_time - time.time()))
                raise HTTPException(
                    status_code=429,
                    detail=f"Demasiados pedidos. Reintenta en ~{retry}s.",
                    headers={"Retry-After": str(retry)},
                )

    return _dep


__all__: list[str] = ["get_client_ip", "rate_limit_dependency"]

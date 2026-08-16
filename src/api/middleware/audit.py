"""Auditoría de requests HTTP (body sanitizado)."""

from __future__ import annotations

import json
import logging
import time
from typing import Any

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from src.core.config import settings
from src.core.db.session import SessionLocal
from src.core.security.session_token import hash_session_token
from src.domains.admin.audit_repository import AuditRepository

# ──────────────────────────────────────────────────────────────────────────────
# AUDIT MIDDLEWARE
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)

SENSITIVE_KEYS = frozenset({"password", "current_password", "new_password", "token", "access_token"})
MAX_BODY_BYTES = 512_000

# Paths que NO auditamos: son ping endpoints que los orquestadores
# (Docker healthcheck, Railway, k8s liveness) golpean cada pocos
# segundos y ensucian el api_request_audit log con ruido.
SKIP_AUDIT_PATHS = frozenset({"/api/health", "/api/healthz", "/api/ping"})


def _sanitize(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {k: ("***" if k.lower() in SENSITIVE_KEYS else _sanitize(v)) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_sanitize(x) for x in obj]
    return obj


class AuditMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Any) -> Response:
        if not request.url.path.startswith("/api"):
            return await call_next(request)
        # Los healthchecks del orquestador pegan cada 30s; los saltamos
        # del audit log para no saturar api_request_audit.
        if request.url.path in SKIP_AUDIT_PATHS:
            return await call_next(request)

        t0 = time.perf_counter()
        body_json: dict[str, Any] | None = None
        raw: bytes = b""
        if request.method in ("POST", "PUT", "PATCH"):
            try:
                raw = await request.body()
                if raw and len(raw) <= MAX_BODY_BYTES:
                    ct = (request.headers.get("content-type") or "").lower()
                    if "application/json" in ct:
                        parsed = json.loads(raw.decode("utf-8"))
                        if isinstance(parsed, dict):
                            body_json = _sanitize(parsed)  # type: ignore[assignment] — _sanitize devuelve el dict saneado
            except (json.JSONDecodeError, UnicodeDecodeError):
                body_json = {"_parse_error": True}

        async def receive() -> dict[str, Any]:
            return {"type": "http.request", "body": raw, "more_body": False}

        scope = dict(request.scope)
        new_request = Request(scope, receive)

        response = await call_next(new_request)
        duration_ms = int((time.perf_counter() - t0) * 1000)

        user_id = None
        try:
            cookie = request.cookies.get(settings.session_cookie_name)
            if cookie:
                from src.domains.auth.repositories.session_repository import (
                    SessionRepository,
                )

                db = SessionLocal()
                try:
                    _, user = SessionRepository().get_valid_with_user(db, hash_session_token(cookie))
                    if user is not None:
                        user_id = user.id
                finally:
                    db.close()
        except Exception:
            # Catch-all intencional: el audit no debe romper el flow del request.
            # Cualquier fallo (DB caída, cookie corrupta, hash inválido) se loggea
            # como debug y el request sigue su curso normal sin user_id.
            logger.debug("audit user lookup failed", exc_info=True)

        query_dict = dict(request.query_params) if request.query_params else None
        client = request.client.host if request.client else None

        db = SessionLocal()
        try:
            AuditRepository().add_api_request(
                db,
                user_id=user_id,
                method=request.method,
                path=request.url.path,
                query_json=query_dict,
                body_json=body_json,
                status_code=response.status_code,
                duration_ms=duration_ms,
                client_ip=client,
                request_id=request.headers.get("x-request-id"),
            )
            db.commit()
        except Exception:
            # Catch-all intencional: si el audit-trail falla no debe romper la
            # respuesta al cliente. El warning queda en logs con stack trace.
            logger.warning("api_request_audit insert failed", exc_info=True)
            db.rollback()
        finally:
            db.close()

        return response

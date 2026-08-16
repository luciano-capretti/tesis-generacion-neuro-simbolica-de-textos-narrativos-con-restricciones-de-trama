"""Endpoint de healthcheck para Railway / Docker.

Devuelve estado de DB y metadatos de build (versión, commit). Se expone sin
autenticación — es el endpoint que consume el orquestador para determinar si
el servicio está listo.
"""

from __future__ import annotations

import logging
import os
from typing import Any

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from src.core.db.session import get_db

# ──────────────────────────────────────────────────────────────────────────────
# HEALTHCHECK
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["health"])


def _build_metadata() -> dict[str, str]:
    """Lee metadatos de build desde el entorno. Railway expone `RAILWAY_GIT_COMMIT_SHA`."""
    sha = (
        os.environ.get("APP_COMMIT_SHA")
        or os.environ.get("RAILWAY_GIT_COMMIT_SHA")
        or os.environ.get("GIT_COMMIT")
        or "unknown"
    )
    version = os.environ.get("APP_VERSION", "dev")
    return {"version": version, "commit": sha[:12]}


@router.get("/health")
def health(response: Response, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Healthcheck. DB check con `SELECT 1`.

    Devuelve 200 si DB responde; 503 si falla. Railway/Docker leen el status
    code — no el body — así que la degradación se ve al instante.
    """
    meta = _build_metadata()
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "db": "ok", **meta}
    except Exception as exc:  # noqa: BLE001 — queremos capturar cualquier fallo de DB
        logger.exception("healthcheck: DB unreachable")
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {"status": "degraded", "db": "error", "error": str(exc), **meta}

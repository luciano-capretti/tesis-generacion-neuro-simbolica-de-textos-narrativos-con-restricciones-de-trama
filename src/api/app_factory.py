"""Construcción de la aplicación FastAPI (routers, middleware, estáticos)."""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.responses import Response
from starlette.types import Scope

from src.api.middleware.audit import AuditMiddleware
from src.api.routers import (
    admin,
    auth,
    evaluator_public,
    health,
    human_eval,
    me,
    public,
    spa,
    story,
)
from src.core.db.session import SessionLocal
from src.core.errors import DomainError
from src.core.logging import setup_logging
from src.domains.admin.admin_bootstrap import bootstrap_admins_from_env

REPO_ROOT = Path(__file__).resolve().parents[2]
WEB_DIR = REPO_ROOT / "frontend" / "dist"

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────────────────────────────────────
# APP FACTORY · estáticos, middleware, routers, lifespan
# ──────────────────────────────────────────────────────────────────────────────


class ImmutableStaticFiles(StaticFiles):
    """StaticFiles para `/assets`: cachea `immutable` y a largo plazo.

    Los chunks de Vite llevan hash de contenido en el nombre, así que un nombre
    dado nunca cambia de contenido. Cachearlos un año + `immutable` evita
    refetch y es seguro: un deploy genera nombres nuevos, no pisa los viejos.
    El `index.html` (que referencia esos hashes) sí va `no-cache`, ver `spa.py`.
    """

    async def get_response(self, path: str, scope: Scope) -> Response:
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


def _resolve_allowed_hosts() -> list[str]:
    """ALLOWED_HOSTS desde env. Fail-fast en production si quedo en wildcard.

    En dev el default '*' es practico. En prod (`ENVIRONMENT=production`) un
    wildcard silencioso significa que TrustedHost no protege: explotamos al
    arrancar para que se note en el deploy y no en un incidente.
    """
    raw = os.getenv("ALLOWED_HOSTS", "*")
    hosts = [h.strip() for h in raw.split(",") if h.strip()]
    env = (os.getenv("ENVIRONMENT") or "development").strip().lower()
    if env == "production" and (not hosts or "*" in hosts):
        raise RuntimeError(
            "ALLOWED_HOSTS no esta configurado o contiene '*' en production. "
            "Defini la lista real de dominios (coma-separada) en la env."
        )
    return hosts


def _warn_if_multiworker() -> None:
    """Avisa si el server corre con > 1 worker (rate-limit in-memory por proceso).

    Con `uvicorn --workers N` la cuota del rate-limit (`_dep_storage` de
    `rate_limit.py`) se multiplica por N porque cada worker tiene su propia
    memoria. Para el estudio con 1 worker es OK; si maniana se escala,
    migrar a Redis. Lee `WEB_CONCURRENCY` (uvicorn standard) y `UVICORN_WORKERS`.
    """
    raw = os.getenv("WEB_CONCURRENCY") or os.getenv("UVICORN_WORKERS")
    try:
        workers = int(raw) if raw else 1
    except ValueError:
        workers = 1
    if workers > 1:
        logger.warning(
            "Rate-limit in-memory: con %d workers cada proceso tiene su propia "
            "cuota -> el atacante obtiene %dx el limite. Migrar a Redis si esto "
            "no es deseado.",
            workers,
            workers,
        )


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    # Bootstrap de admins: idempotente, falla silenciosamente si algo raro
    # pasa (queremos que la app levante igual aunque la env esté mal).
    try:
        db = SessionLocal()
        try:
            bootstrap_admins_from_env(db)
        finally:
            db.close()
    except Exception:  # noqa: BLE001 — bootstrap best-effort; la app debe levantar igual
        logger.exception(
            "admin_bootstrap: skipped (DB unavailable o env mal armada); "
            "la app levanta igual y los admins no nuevos siguen como estaban"
        )
    yield


def create_app() -> FastAPI:
    # Configura el root logger (formato canónico + nivel por entorno/LOG_LEVEL)
    # antes de instanciar la app, para que todo log salga prolijo y leveleado.
    setup_logging()

    app = FastAPI(title="Taller de cuentos", lifespan=_lifespan)

    @app.exception_handler(DomainError)
    async def domain_error_handler(_request: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

    # TrustedHostMiddleware: bloquea requests con Host header arbitrario.
    # En dev default '*'; en production se requiere lista explicita (fail-fast).
    allowed_hosts = _resolve_allowed_hosts()
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)
    app.add_middleware(AuditMiddleware)

    _warn_if_multiworker()

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(me.router)
    app.include_router(public.router)
    app.include_router(evaluator_public.router)
    app.include_router(story.router)
    app.include_router(human_eval.router)
    app.include_router(admin.router)

    _assets_dir = WEB_DIR / "assets"
    if _assets_dir.is_dir():
        app.mount("/assets", ImmutableStaticFiles(directory=_assets_dir), name="assets")

    _static_dir = WEB_DIR / "static"
    if _static_dir.is_dir():
        app.mount("/static", StaticFiles(directory=_static_dir), name="static")

    app.include_router(spa.router)

    return app


api = create_app()

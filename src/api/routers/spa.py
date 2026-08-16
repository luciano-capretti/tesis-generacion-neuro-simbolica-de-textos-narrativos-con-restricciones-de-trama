"""Rutas del SPA estático (Vite dist)."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

# ──────────────────────────────────────────────────────────────────────────────
# ROUTER · SPA estático (Vite dist)
# ──────────────────────────────────────────────────────────────────────────────

REPO_ROOT = Path(__file__).resolve().parents[3]
WEB_DIR = REPO_ROOT / "frontend" / "dist"

router = APIRouter(include_in_schema=False)


def _index_response(index_path: Path) -> FileResponse:
    # `no-cache` = el browser revalida SIEMPRE el index.html con el server antes
    # de usarlo (el etag/last-modified igual permiten 304 si no cambió). Sin esto
    # el browser lo cachea por heurística y, tras un deploy, sigue pidiendo los
    # chunks viejos (hashes que ya no existen → 404 "stale chunk"). El index.html
    # es el único punto que NO debe cachearse: referencia los hashes de los chunks.
    return FileResponse(index_path, headers={"Cache-Control": "no-cache"})


@router.get("/")
def serve_index() -> FileResponse:
    index_path = WEB_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="index.html no encontrado")
    return _index_response(index_path)


@router.get("/{full_path:path}")
def spa_catch_all(full_path: str) -> FileResponse:
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not found")
    index_path = WEB_DIR / "index.html"
    if not index_path.is_file():
        raise HTTPException(status_code=404, detail="index.html no encontrado")
    web_root = WEB_DIR.resolve()
    candidate = (WEB_DIR / full_path).resolve()
    try:
        candidate.relative_to(web_root)
    except ValueError:
        return _index_response(index_path)
    if candidate.is_file():
        return FileResponse(candidate)
    return _index_response(index_path)

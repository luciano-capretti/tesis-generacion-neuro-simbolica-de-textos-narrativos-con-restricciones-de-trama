"""Entrypoint de la app.

Uvicorn arranca con `src.main:create_app --factory` (ver Dockerfile).
La factory vive en `src.api.app_factory.create_app`; este módulo
solo re-exporta para tener un punto de entrada estable.
"""

from src.api.app_factory import create_app

__all__ = ["create_app"]

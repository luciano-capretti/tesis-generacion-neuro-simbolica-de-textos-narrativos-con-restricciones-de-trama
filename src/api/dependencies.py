from __future__ import annotations

from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from src.core.config import settings
from src.core.db.models import User
from src.core.db.session import get_db
from src.domains.auth.services.auth_service import AuthService

# ──────────────────────────────────────────────────────────────────────────────
# DEPENDENCIES · auth / admin
# ──────────────────────────────────────────────────────────────────────────────


def get_auth_service() -> AuthService:
    return AuthService()


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
    auth: AuthService = Depends(get_auth_service),
) -> User:
    token = request.cookies.get(settings.session_cookie_name)
    user = auth.get_current_user(db, token=token)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Iniciá sesión para continuar",
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_admin_user(user: CurrentUser) -> User:
    if not user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Se requieren permisos de administrador",
        )
    return user


AdminUser = Annotated[User, Depends(get_admin_user)]

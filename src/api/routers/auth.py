from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from src.api.dependencies import CurrentUser, get_auth_service
from src.api.global_schemas import OkResponse
from src.core.config import settings
from src.core.db.session import get_db
from src.core.errors import RegistrationClosedError
from src.domains.auth.schemas import (
    ChangePasswordRequest,
    LoginRequest,
    RegisterRequest,
    RegistrationStatusResponse,
)
from src.domains.auth.services.auth_service import AuthService

# ──────────────────────────────────────────────────────────────────────────────
# ROUTER · /api/auth
# ──────────────────────────────────────────────────────────────────────────────

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Convención de tipado de respuestas (spec fe-drop-api-legacy): el response_model
# se infiere de la annotation de retorno del handler (`-> XxxResponse`). No se
# repite `response_model=` en el decorador salvo que difiera del tipo de retorno.


@router.get("/registration")
def registration_status() -> RegistrationStatusResponse:
    # Flag público para que el SPA sepa si ofrecer el alta self-service: cuando
    # está cerrado, el frontend no muestra la pantalla /registro (el POST igual
    # responde 403). Misma fuente de verdad que el gate del endpoint.
    return RegistrationStatusResponse(open=settings.registration_open)


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(
    body: RegisterRequest,
    db: Session = Depends(get_db),
    auth: AuthService = Depends(get_auth_service),
) -> OkResponse:
    # En producción el alta no es self-service (ver settings.registration_open):
    # las cuentas se crean por bootstrap (env var) o por tools/cli/manage_users.py,
    # que llaman al servicio directo y no pasan por este gate.
    if not settings.registration_open:
        raise RegistrationClosedError()
    auth.register(
        db,
        email=str(body.email),
        password=body.password,
        display_name=body.display_name,
    )
    return OkResponse(ok=True)


@router.post("/login")
def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    auth: AuthService = Depends(get_auth_service),
) -> OkResponse:
    token = auth.login(
        db,
        email=str(body.email),
        password=body.password,
        user_agent=request.headers.get("user-agent"),
        ip_address=request.client.host if request.client else None,
    )
    max_age = settings.session_days * 24 * 60 * 60
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=max_age,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )
    return OkResponse(ok=True)


@router.post("/change-password")
def change_password(
    body: ChangePasswordRequest,
    user: CurrentUser,
    response: Response,
    db: Session = Depends(get_db),
    auth: AuthService = Depends(get_auth_service),
) -> OkResponse:
    auth.change_password(
        db,
        user=user,
        current_password=body.current_password,
        new_password=body.new_password,
    )
    # La sesión quedó revocada; borrar la cookie actual fuerza el re-login.
    response.delete_cookie(key=settings.session_cookie_name, path="/")
    return OkResponse(ok=True)


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    auth: AuthService = Depends(get_auth_service),
) -> OkResponse:
    token = request.cookies.get(settings.session_cookie_name)
    auth.logout(db, token=token)
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
    )
    return OkResponse(ok=True)

from __future__ import annotations

from fastapi import APIRouter

from src.api.dependencies import CurrentUser
from src.domains.auth.schemas import UserMeResponse

# ──────────────────────────────────────────────────────────────────────────────
# ROUTER · /api/me
# ──────────────────────────────────────────────────────────────────────────────

router = APIRouter(tags=["auth"])


@router.get("/api/me")
def api_me(user: CurrentUser) -> UserMeResponse:
    return UserMeResponse(
        id=str(user.id),
        email=user.email,
        display_name=user.display_name,
        is_admin=user.is_admin,
    )

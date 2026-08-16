from pydantic import BaseModel, EmailStr, Field

# ──────────────────────────────────────────────────────────────────────────────
# SCHEMAS · auth
# ──────────────────────────────────────────────────────────────────────────────


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    display_name: str | None = Field(default=None, max_length=200)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=200)


class UserMeResponse(BaseModel):
    id: str
    email: str
    display_name: str | None
    is_admin: bool = False


class RegistrationStatusResponse(BaseModel):
    open: bool

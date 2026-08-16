from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.core.config import settings
from src.core.db.models import User
from src.core.errors import (
    InvalidCredentialsError,
    PasswordUnchangedError,
    UserAlreadyExistsError,
)
from src.core.security.passwords import hash_password, verify_password
from src.core.security.session_token import hash_session_token, new_session_token
from src.domains.admin.audit_repository import AuditRepository
from src.domains.auth.repositories.session_repository import SessionRepository
from src.domains.auth.repositories.user_repository import UserRepository

# ──────────────────────────────────────────────────────────────────────────────
# SERVICE · auth (registro, login, sesiones, cambio de contraseña)
# ──────────────────────────────────────────────────────────────────────────────


class AuthService:
    def __init__(self) -> None:
        self._users = UserRepository()
        self._sessions = SessionRepository()
        self._audit = AuditRepository()

    def register(
        self,
        db: Session,
        *,
        email: str,
        password: str,
        display_name: str | None,
    ) -> None:
        email_norm = email.strip().lower()
        # Pre-check para UX: devolvemos 409 antes de gastar un hash argon2.
        if self._users.get_by_email(db, email_norm):
            raise UserAlreadyExistsError()
        pwd_hash = hash_password(password)
        try:
            user = self._users.create(db, email=email_norm, password_hash=pwd_hash, display_name=display_name)
            self._audit.add_activity(
                db,
                user_id=user.id,
                event_type="REGISTER",
                metadata_json={"email": email_norm},
            )
            db.commit()
        except IntegrityError:
            # Race entre dos requests concurrentes con el mismo email. El unique
            # index de `users.email` garantiza que sólo uno gana; el que pierde
            # se mapea a 409 en vez de 500.
            db.rollback()
            raise UserAlreadyExistsError() from None

    def login(
        self,
        db: Session,
        *,
        email: str,
        password: str,
        user_agent: str | None,
        ip_address: str | None,
    ) -> str:
        email_norm = email.strip().lower()
        user = self._users.get_by_email(db, email_norm)
        if user is None or not verify_password(password, user.password_hash):
            raise InvalidCredentialsError()
        if not user.is_active:
            raise InvalidCredentialsError("Cuenta desactivada")
        token = new_session_token()
        th = hash_session_token(token)
        expires = datetime.now(UTC) + timedelta(days=settings.session_days)
        self._sessions.create(
            db,
            user_id=user.id,
            token_hash=th,
            expires_at=expires,
            user_agent=user_agent,
            ip_address=ip_address,
        )
        self._audit.add_activity(db, user_id=user.id, event_type="LOGIN", metadata_json=None)
        db.commit()
        return token

    def change_password(
        self,
        db: Session,
        *,
        user: User,
        current_password: str,
        new_password: str,
    ) -> None:
        if not verify_password(current_password, user.password_hash):
            raise InvalidCredentialsError()
        if current_password == new_password:
            raise PasswordUnchangedError()
        user.password_hash = hash_password(new_password)
        # Revoca todas las sesiones: la contraseña vieja (y sus cookies) dejan de
        # valer. El caller borra la cookie actual; el usuario re-loguea.
        self._sessions.delete_all_for_user(db, user.id)
        self._audit.add_activity(db, user_id=user.id, event_type="PASSWORD_CHANGE", metadata_json=None)
        db.commit()

    def logout(self, db: Session, *, token: str | None) -> None:
        if not token:
            return
        th = hash_session_token(token)
        sess, user = self._sessions.get_valid_with_user(db, th)
        if user is not None:
            self._audit.add_activity(db, user_id=user.id, event_type="LOGOUT", metadata_json=None)
        self._sessions.delete_by_token_hash(db, th)
        db.commit()

    def get_current_user(self, db: Session, *, token: str | None) -> User | None:
        if not token:
            return None
        th = hash_session_token(token)
        sess, user = self._sessions.get_valid_with_user(db, th)
        if sess is None or user is None:
            return None
        self._sessions.touch(db, sess)
        db.commit()
        return user

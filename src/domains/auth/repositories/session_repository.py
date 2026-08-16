from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.core.db.models import SessionToken, User

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · sesiones web
# ──────────────────────────────────────────────────────────────────────────────


class SessionRepository:
    def create(
        self,
        db: Session,
        *,
        user_id: uuid.UUID,
        token_hash: str,
        expires_at: datetime,
        user_agent: str | None,
        ip_address: str | None,
    ) -> SessionToken:
        row = SessionToken(
            user_id=user_id,
            token_hash=token_hash,
            expires_at=expires_at,
            user_agent=user_agent,
            ip_address=ip_address,
        )
        db.add(row)
        db.flush()
        return row

    def get_valid_with_user(self, db: Session, token_hash: str) -> tuple[SessionToken | None, User | None]:
        now = datetime.now(UTC)
        stmt = (
            select(SessionToken, User)
            .join(User, User.id == SessionToken.user_id)
            .where(SessionToken.token_hash == token_hash)
            .where(SessionToken.expires_at > now)
        )
        row = db.execute(stmt).one_or_none()
        if row is None:
            return None, None
        return row[0], row[1]

    def delete_by_token_hash(self, db: Session, token_hash: str) -> None:
        db.execute(delete(SessionToken).where(SessionToken.token_hash == token_hash))

    def delete_all_for_user(self, db: Session, user_id: uuid.UUID) -> None:
        """Revoca todas las sesiones del usuario (fuerza re-login en todos lados).

        Se usa al cambiar/resetear la contraseña: cualquier sesión emitida con la
        contraseña vieja deja de ser válida.
        """
        db.execute(delete(SessionToken).where(SessionToken.user_id == user_id))

    def touch(self, db: Session, session_row: SessionToken) -> None:
        session_row.last_seen_at = datetime.now(UTC)
        db.add(session_row)

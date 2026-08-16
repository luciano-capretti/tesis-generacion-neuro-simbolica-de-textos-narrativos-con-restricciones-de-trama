from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.db.models import User

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · usuarios (auth)
# ──────────────────────────────────────────────────────────────────────────────


class UserRepository:
    def get_by_email(self, db: Session, email: str) -> User | None:
        return db.scalars(select(User).where(User.email == email, User.deleted_at.is_(None))).one_or_none()

    def get_by_id(self, db: Session, user_id: uuid.UUID) -> User | None:
        user = db.get(User, user_id)
        if user is None or user.deleted_at is not None:
            return None
        return user

    def create(
        self,
        db: Session,
        *,
        email: str,
        password_hash: str,
        display_name: str | None,
    ) -> User:
        user = User(email=email, password_hash=password_hash, display_name=display_name)
        db.add(user)
        db.flush()
        return user

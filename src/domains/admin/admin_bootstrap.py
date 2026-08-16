"""Bootstrap de admins desde env var.

Se invoca una vez al arrancar la app (lifespan hook). Idempotente: itera la
lista de emails en `BOOTSTRAP_ADMIN_EMAILS` (coma-separada) y promueve a
admin a cada uno que sea user vivo y aún no-admin. Los que ya son admin se
saltan en silencio.

Para el email que aún no existe como usuario hay dos comportamientos según
config: si `BOOTSTRAP_ADMIN_PASSWORD` está seteada, se **crea** la cuenta con
esa contraseña inicial y se la marca admin (caso "primer deploy con DB vacía",
donde el registro está cerrado y no hay forma de autoregistrarse); si no está
seteada, se loguea un warning y se sigue (comportamiento histórico).

No hay guarda "sólo si hay 0 admins" porque queremos permitir agregar
admins via env en batch (ej: tutores + compañeros de tesis). El invariante
"siempre ≥ 1 admin vivo" lo enforza el endpoint PATCH, no este bootstrap.
"""

from __future__ import annotations

import logging
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from src.core.config import settings
from src.core.db.models import User
from src.core.security.passwords import hash_password

# ──────────────────────────────────────────────────────────────────────────────
# BOOTSTRAP · admins desde env var
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)


def bootstrap_admins_from_env(db: Session) -> list[uuid.UUID]:
    """Crea/promueve a admin a los emails de BOOTSTRAP_ADMIN_EMAILS.

    Devuelve la lista de user_ids recién creados o promovidos (vacía si nada
    cambió).
    """
    emails = settings.bootstrap_admins
    if not emails:
        logger.info("admin_bootstrap: BOOTSTRAP_ADMIN_EMAILS vacío, nada que hacer")
        return []

    changed: list[uuid.UUID] = []
    for email in emails:
        user = db.execute(
            select(User).where(
                func.lower(User.email) == email,
                User.deleted_at.is_(None),
            )
        ).scalar_one_or_none()
        if user is None:
            password = settings.bootstrap_admin_password
            if not password:
                logger.warning(
                    "admin_bootstrap: email %s no matchea ningún usuario vivo y "
                    "no hay BOOTSTRAP_ADMIN_PASSWORD para crearlo, skip",
                    email,
                )
                continue
            user = User(email=email, password_hash=hash_password(password), is_admin=True)
            db.add(user)
            db.flush()
            changed.append(user.id)
            logger.info(
                "admin_bootstrap: cuenta %s creada con contraseña inicial y promovida a admin",
                email,
            )
            continue
        if user.is_admin:
            continue
        user.is_admin = True
        changed.append(user.id)
        logger.info("admin_bootstrap: promovido %s a admin", email)

    if changed:
        db.commit()
        logger.info("admin_bootstrap: %d usuarios creados/promovidos", len(changed))
    return changed

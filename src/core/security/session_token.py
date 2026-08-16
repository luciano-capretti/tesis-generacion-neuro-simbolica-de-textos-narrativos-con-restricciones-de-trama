import hashlib
import hmac
import secrets

from src.core.config import settings

# ──────────────────────────────────────────────────────────────────────────────
# SESSION TOKEN · generación + hash (HMAC con pepper)
# ──────────────────────────────────────────────────────────────────────────────


def new_session_token() -> str:
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    pepper = settings.session_pepper.encode()
    return hmac.new(pepper, token.encode("utf-8"), hashlib.sha256).hexdigest()

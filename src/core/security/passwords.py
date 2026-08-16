from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

# ──────────────────────────────────────────────────────────────────────────────
# PASSWORDS · hashing + verificación (argon2)
# ──────────────────────────────────────────────────────────────────────────────

_hasher = PasswordHasher()


def hash_password(plain: str) -> str:
    return _hasher.hash(plain)


def verify_password(plain: str, password_hash: str) -> bool:
    try:
        _hasher.verify(password_hash, plain)
        if _hasher.check_needs_rehash(password_hash):
            return True  # el caller puede rehashear
        return True
    except VerifyMismatchError:
        return False

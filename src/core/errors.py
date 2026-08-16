"""Jerarquía de excepciones del dominio.

Todas las excepciones que representan estados de negocio (no fallos
técnicos como `IOError` o `IntegrityError`) heredan de `DomainError`.
Cada subclase declara su `status_code` y un `message` default; el
handler central en `src/api/app_factory.py` mapea `DomainError` a
`JSONResponse(status_code=exc.status_code, detail=exc.message)`.

**Convención**: `default_message` se expone tal cual al cliente HTTP.
Nunca incluir PII, paths internos, traces ni datos de otros usuarios.
Si necesitás contexto debug, logueá aparte vía `logger.exception(...)`
y dejá el `default_message` genérico.

Patrón de uso:

    from src.core.errors import LastAdminError

    if not other_admin_ids:
        raise LastAdminError()
        # o con mensaje custom:
        raise LastAdminError("Mensaje custom")
"""

from __future__ import annotations

# ──────────────────────────────────────────────────────────────────────────────
# EXCEPCIONES DE DOMINIO
# ──────────────────────────────────────────────────────────────────────────────


class DomainError(Exception):
    """Base de errores del dominio de la app.

    Cada subclase fija `status_code` y un `default_message`. Si se llama
    sin argumentos usa el default; si pasa un string lo usa como
    `message`. Atributos `status_code` + `message` los consume el
    handler de FastAPI.
    """

    status_code: int = 400
    default_message: str = "Error de dominio."

    def __init__(self, message: str | None = None) -> None:
        self.message = message if message is not None else self.default_message
        super().__init__(self.message)


# ── Errores genéricos ─────────────────────────────────────────────────────────


class NotFoundError(DomainError):
    """El recurso solicitado no existe."""

    status_code = 404
    default_message = "Recurso no encontrado."


class ConflictError(DomainError):
    """Conflicto de estado: el recurso existe pero no en el estado esperado."""

    status_code = 409
    default_message = "Conflicto de estado."


# ── LLM ───────────────────────────────────────────────────────────────────────


class LLMQuotaExceededError(DomainError):
    """El provider LLM devolvió 429 / rate-limit / quota exceeded.

    Diferenciar de errores transitorios de red: este indica que el caller
    debe esperar o cambiar de modelo, no reintentar inmediato.
    """

    status_code = 429
    default_message = "El proveedor LLM rechazó el pedido por cuota / rate-limit."


class LLMAuthError(DomainError):
    """La API key del provider LLM es inválida o expiró.

    No reintentable. Requiere intervención humana (rotar el secret).
    """

    status_code = 502
    default_message = "El proveedor LLM rechazó la API key."


class LLMTimeoutError(DomainError):
    """El provider LLM no respondió dentro de `LLM_TIMEOUT_SECONDS`.

    Mapea a 504 (Gateway Timeout) en el endpoint. Reintentable: el cuello
    es upstream (OpenAI/Gemini saturado), no estado interno; el caller
    puede reintentar después de unos segundos.
    """

    status_code = 504
    # Genérico a propósito: el flow público del evaluator no permite cambiar
    # de modelo (juez hardcoded, generador del preset), así que sugerirlo
    # sería engañoso.
    default_message = "El modelo tardó demasiado en responder. Esperá unos segundos y reintentá."


# ── Auth / Admin ──────────────────────────────────────────────────────────────


class UserAlreadyExistsError(DomainError):
    status_code = 409
    default_message = "El email ya está registrado."


class InvalidCredentialsError(DomainError):
    status_code = 401
    default_message = "Email o contraseña incorrectos."


class RegistrationClosedError(DomainError):
    """El registro público de cuentas está deshabilitado.

    En producción el alta no es self-service: las cuentas se crean por env var
    de bootstrap o por el script `tools/cli/manage_users.py`. Ver
    `settings.registration_open`.
    """

    status_code = 403
    default_message = "El registro de cuentas está deshabilitado."


class PasswordUnchangedError(DomainError):
    """La nueva contraseña es igual a la actual en un cambio de contraseña."""

    status_code = 409
    default_message = "La nueva contraseña debe ser distinta de la actual."


class SessionInvalidError(DomainError):
    status_code = 401
    default_message = "Sesión inválida o expirada."


class LastAdminError(DomainError):
    """Intento de revocar al único admin vivo del sistema.

    Invariante: siempre debe quedar ≥ 1 admin vivo. El endpoint
    `PATCH /api/admin/users/{id}` con `is_admin=false` lanza esta
    excepción.
    """

    status_code = 400
    default_message = "No podés revocar al último administrador del sistema."


class SuperAdminProtectedError(DomainError):
    """Intento de revocar a un super-administrador.

    Los emails en `SUPER_ADMIN_EMAILS` son inmutables vía API. Para
    "renunciar" hay que sacar el email de la env y reiniciar.
    """

    status_code = 403
    default_message = "No podés modificar el rol de un super-administrador."

"""Configuración global del backend.

Punto único de lectura de variables de entorno. Cualquier `os.getenv(...)`
en código de dominio o servicios es una regresión: leer siempre vía
`from src.core.config import settings`.

En producción (`ENVIRONMENT=production`) aplica validaciones estrictas y
falla al arrancar si la configuración no es segura para HTTPS / sesiones.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# ──────────────────────────────────────────────────────────────────────────────
# SETTINGS · configuración global del backend
# ──────────────────────────────────────────────────────────────────────────────

# Peppers conocidos como inseguros; el validador rechaza estos en producción.
_DEFAULT_PEPPERS = frozenset(
    {
        "change-me-in-production",
        "cambiame-en-produccion",
        "",
    }
)
_MIN_PEPPER_LEN = 32


class Settings(BaseSettings):
    """Configuración tipada del backend.

    Los campos se mapean a env vars por nombre (case-insensitive). Donde una
    variable tiene alias históricos (ej: `GEMINI_API_KEY` vs `GOOGLE_API_KEY`)
    se usa `AliasChoices` para aceptar cualquiera.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── App / entorno ─────────────────────────────────────────────────────────
    environment: Literal["development", "production"] = "development"
    allowed_hosts: str = "*"
    web_concurrency: int | None = Field(
        default=None,
        validation_alias=AliasChoices("WEB_CONCURRENCY", "UVICORN_WORKERS"),
    )
    app_commit_sha: str | None = Field(
        default=None,
        validation_alias=AliasChoices("APP_COMMIT_SHA", "RAILWAY_GIT_COMMIT_SHA", "GIT_COMMIT"),
    )
    app_version: str = "dev"
    # Nivel de logging. None = default por entorno (dev=INFO, prod=WARNING).
    # Setear LOG_LEVEL=DEBUG revela el prompt literal de los clientes LLM.
    log_level: str | None = Field(default=None, validation_alias=AliasChoices("LOG_LEVEL"))
    # Colores ANSI en los logs de consola. None = on en development, off en production.
    log_color: bool | None = Field(default=None, validation_alias=AliasChoices("LOG_COLOR"))

    # ── Base de datos ─────────────────────────────────────────────────────────
    database_url: str = "postgresql+psycopg://tesis:tesis@localhost:5432/tesis"

    # ── Sesión web ────────────────────────────────────────────────────────────
    session_cookie_name: str = "tesis_session"
    session_days: int = 30
    cookie_secure: bool = False
    session_pepper: str = "change-me-in-production"

    # Gate del registro público (`POST /api/auth/register`). `None` = default
    # por entorno: abierto en development, cerrado en production. Setear
    # explícito (true/false) para forzar. Ver property `registration_open`.
    public_registration_enabled: bool | None = None

    # ¿Se ofrece el modo oscuro en la UI? `None` = default por entorno:
    # disponible en development, deshabilitado (solo light) en production.
    # Setear explícito para forzar. Ver property `dark_mode_available`.
    dark_mode_enabled: bool | None = None

    # ── LLM: OpenAI ───────────────────────────────────────────────────────────
    openai_api_key: str | None = None
    openai_base_url: str | None = None

    # ── LLM: Gemini (Google) ──────────────────────────────────────────────────
    # Acepta GEMINI_API_KEY o GOOGLE_API_KEY (alias historico del SDK).
    gemini_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices("GEMINI_API_KEY", "GOOGLE_API_KEY"),
    )

    # ── LLM: LMStudio / local ─────────────────────────────────────────────────
    # Dos pares de env vars equivalentes (legado). El que tenga valor gana.
    lmstudio_api_key: str | None = None
    lmstudio_base_url: str | None = None
    local_llm_api_key: str | None = None
    local_llm_base_url: str | None = None

    # ── LLM: defaults ─────────────────────────────────────────────────────────
    default_provider: str = "openai"
    judge_model: str | None = None
    # Timeout aplicado a llamadas LLM (OpenAI/Gemini/local). Sin esto, el SDK
    # se cuelga indefinido si el upstream no responde y el job queda zombie.
    llm_timeout_seconds: int = Field(default=90, ge=1, le=600)

    # ── Admin ─────────────────────────────────────────────────────────────────
    # Listas coma-separadas; las properties devuelven sets/listas normalizadas.
    super_admin_emails: str = ""
    bootstrap_admin_emails: str = ""
    # Contraseña inicial para crear (no sólo promover) las cuentas de
    # `BOOTSTRAP_ADMIN_EMAILS` que aún no existan. Pensado para el primer
    # deploy con DB vacía: permite tener la cuenta admin sin autoregistro.
    # Se cambia desde la app tras el primer login; luego conviene quitarla.
    bootstrap_admin_password: str | None = None

    # ── Evaluator-public ──────────────────────────────────────────────────────
    evaluator_dev_mode: bool = False
    # Pool 50/50 del generador del evaluador público. El lado OpenAI resuelve
    # por entorno (None = gpt-5.5 en producción, gpt-5.4-mini en dev para no
    # quemar cuota probando); la env lo overridea si hace falta otro modelo.
    evaluator_public_model_openai: str | None = None
    evaluator_public_model_gemini: str = "gemini-3.5-flash"
    # Limite unico para todo el evaluador publico: 5/minuto y 20/dia. Cada flujo
    # (pairs, eval, survey) tiene su propio bucket por scope (ver rate_limit.py).
    evaluator_pairs_rate_limit: str = "5/minute"
    evaluator_pairs_daily_cap: str = "20/day"
    evaluator_eval_rate_limit: str = "5/minute"
    evaluator_eval_daily_cap: str = "20/day"
    evaluator_survey_rate_limit: str = "5/minute"
    evaluator_survey_daily_cap: str = "20/day"
    # TTL de la reserva de preset en la landing (balanceador). Vencida = deja de
    # contar para el balanceo y libera el slot (Caso B1). Limpieza lazy.
    evaluator_reservation_ttl_minutes: int = Field(default=15, ge=1, le=120)

    # ── Properties derivadas ──────────────────────────────────────────────────

    @property
    def evaluator_public_model_pool(self) -> list[str]:
        """Modelos entre los que se sortea 50/50 el generador del par público."""
        openai_model = self.evaluator_public_model_openai or ("gpt-5.5" if self.is_production else "gpt-5.4-mini")
        return [openai_model, self.evaluator_public_model_gemini]

    @property
    def super_admins(self) -> frozenset[str]:
        """Emails de super-admin normalizados (lower). No revocables."""
        return frozenset(_split_emails(self.super_admin_emails))

    @property
    def bootstrap_admins(self) -> list[str]:
        """Emails a promover a admin al arrancar (lower, sin duplicados)."""
        seen: dict[str, None] = {}
        for email in _split_emails(self.bootstrap_admin_emails):
            seen.setdefault(email, None)
        return list(seen.keys())

    @property
    def local_base_url(self) -> str | None:
        """Base URL del provider local (LMStudio o LOCAL_LLM, el que esté seteado)."""
        return self.lmstudio_base_url or self.local_llm_base_url

    @property
    def local_api_key(self) -> str | None:
        """API key del provider local (LMStudio o LOCAL_LLM, el que esté seteado)."""
        return self.lmstudio_api_key or self.local_llm_api_key

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def registration_open(self) -> bool:
        """¿El endpoint público de registro acepta altas?

        Si `PUBLIC_REGISTRATION_ENABLED` está seteada, manda ese valor. Si no,
        el default es por entorno: abierto en development (cómodo para dev y
        tests), cerrado en production (las cuentas se crean por env var de
        bootstrap o por el script `tools/cli/manage_users.py`).
        """
        if self.public_registration_enabled is not None:
            return self.public_registration_enabled
        return not self.is_production

    @property
    def dark_mode_available(self) -> bool:
        """¿La UI ofrece el modo oscuro?

        Si `DARK_MODE_ENABLED` está seteada, manda ese valor. Si no, el default
        es por entorno: disponible en development, deshabilitado en production
        (la app se sirve solo en light). El frontend lo consulta para forzar
        light y ocultar el toggle.
        """
        if self.dark_mode_enabled is not None:
            return self.dark_mode_enabled
        return not self.is_production

    @property
    def allowed_hosts_list(self) -> list[str]:
        """ALLOWED_HOSTS parseado a lista. `*` significa cualquier host."""
        raw = (self.allowed_hosts or "").strip()
        if not raw or raw == "*":
            return ["*"]
        return [h.strip() for h in raw.split(",") if h.strip()]

    # ── Validaciones de hardening en producción ───────────────────────────────

    @model_validator(mode="after")
    def _validate_production_hardening(self) -> Settings:
        if not self.is_production:
            return self
        errors: list[str] = []
        if not self.cookie_secure:
            errors.append(
                "COOKIE_SECURE debe ser `true` cuando ENVIRONMENT=production "
                "(las cookies de sesión no pueden viajar por HTTP)."
            )
        if self.session_pepper in _DEFAULT_PEPPERS:
            errors.append(
                "SESSION_PEPPER tiene el valor default. Generá un valor aleatorio "
                'con `python -c "import secrets; print(secrets.token_urlsafe(48))"` '
                "y setealo como secret en Railway."
            )
        elif len(self.session_pepper) < _MIN_PEPPER_LEN:
            errors.append(
                f"SESSION_PEPPER debe tener al menos {_MIN_PEPPER_LEN} caracteres (actual: {len(self.session_pepper)})."
            )
        if errors:
            raise ValueError("Configuración insegura para producción:\n  - " + "\n  - ".join(errors))
        return self


def _split_emails(raw: str) -> list[str]:
    """Parte una lista coma-separada en emails normalizados (lower, trim, no vacíos)."""
    return [e.strip().lower() for e in (raw or "").split(",") if e.strip()]


@lru_cache
def get_settings() -> Settings:
    """Devuelve la instancia cacheada de Settings (singleton de proceso)."""
    return Settings()


# Singleton importable: `from src.core.config import settings`.
settings = get_settings()

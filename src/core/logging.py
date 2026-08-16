"""Configuración del logger del backend.

`setup_logging()` se invoca al construir la app (`create_app()` en
`src/api/app_factory.py`). Configura el root logger con:
- nivel por entorno (`LOG_LEVEL` env, o dev=INFO / prod=WARNING);
- formato `[fecha][hora] [NIVEL] modulo: mensaje`, con colores ANSI en dev
  (`_ColorFormatter`) y plano en prod / `LOG_COLOR=false`;
- los loggers de uvicorn unificados bajo el root (access logs coloreados por
  método HTTP).

Patrón de uso por módulo (ya en uso en todo el repo):

    import logging
    logger = logging.getLogger(__name__)

    logger.info("admin promovido", extra={"user_id": user.id})
"""

from __future__ import annotations

import logging
import re
import sys

from src.core.config import settings

# ──────────────────────────────────────────────────────────────────────────────
# LOGGING · setup + formatter de consola
# ──────────────────────────────────────────────────────────────────────────────

# `_DATE_FORMAT` mete un `][` literal a propósito para que el timestamp salga
# como [fecha][hora] = [2026-05-25][04:48:30] (al envolverlo entre [ ]).
_DATE_FORMAT = "%Y-%m-%d][%H:%M:%S"
# Formato canónico (plano, para prod / sin color): [fecha][hora] [NIVEL] logger: msg.
# OJO: `_ColorFormatter.format` replica este MISMO orden de campos a mano (para
# poder colorearlos). Si cambiás el layout acá, actualizá también el formatter.
_LOG_FORMAT = "[%(asctime)s] [%(levelname)s] %(name)s: %(message)s"

# ── Colores ANSI (consola dev). En prod / sin color se usa el formato plano. ───
# Paleta base en un solo lugar (evita repetir los códigos crudos en los 3 mapas).
_RESET = "\033[0m"
_DIM = "\033[2m"
_GREEN = "\033[32m"
_YELLOW = "\033[33m"
_RED = "\033[31m"
_CYAN = "\033[36m"
_BLUE = "\033[34m"
_GRAY = "\033[90m"
_MAGENTA = "\033[35m"
_RED_BG = "\033[1;41m"

_LEVEL_COLORS = {
    logging.DEBUG: _CYAN,
    logging.INFO: _GREEN,
    logging.WARNING: _YELLOW,
    logging.ERROR: _RED,
    logging.CRITICAL: _RED_BG,
}

# Color por método HTTP para las líneas de acceso (uvicorn.access).
_METHOD_COLORS = {
    "GET": _GREEN,
    "POST": _BLUE,
    "PUT": _YELLOW,
    "PATCH": _YELLOW,
    "DELETE": _RED,
    "OPTIONS": _GRAY,
    "HEAD": _GRAY,
}
_METHOD_DEFAULT_COLOR = _MAGENTA  # métodos raros

# Parsea el mensaje crudo de uvicorn.access: '127.0.0.1:51556 - "GET /x HTTP/1.1" 200'.
_ACCESS_RE = re.compile(r'^\S+ - "(?P<method>[A-Z]+) (?P<path>.*?) HTTP/[\d.]+" (?P<status>\d{3})')


def _status_color(status: int) -> str:
    if status >= 500:
        return _RED
    if status >= 400:
        return _YELLOW
    if status >= 300:
        return _CYAN
    return _GREEN  # 2xx


class _ColorFormatter(logging.Formatter):
    """Timestamp [fecha][hora] atenuado, nivel coloreado, módulo atenuado.

    Caso especial uvicorn.access: línea coloreada por método HTTP + status, sin IP.
    Ej app:    [2026-05-25][04:48:30] [INFO] src.llm.client: [OpenAI] gpt-... · ok · ...
    Ej acceso: [2026-05-25][04:48:30] [GET]   200  /api/health
    """

    def format(self, record: logging.LogRecord) -> str:
        ts_tag = f"{_DIM}[{self.formatTime(record, _DATE_FORMAT)}]{_RESET}"

        if record.name == "uvicorn.access":
            m = _ACCESS_RE.match(record.getMessage())
            if m is not None:
                method = m.group("method")
                status = int(m.group("status"))
                mcolor = _METHOD_COLORS.get(method, _METHOD_DEFAULT_COLOR)
                method_tag = f"[{method}]".ljust(9)
                return (
                    f"{ts_tag} {mcolor}{method_tag}{_RESET} {_status_color(status)}{status}{_RESET}  {m.group('path')}"
                )

        color = _LEVEL_COLORS.get(record.levelno, "")
        level_tag = f"[{record.levelname}]".ljust(10)
        head = f"{ts_tag} {color}{level_tag}{_RESET} {_DIM}{record.name}:{_RESET} "
        body = record.getMessage()
        if record.exc_info:
            body = f"{body}\n{self.formatException(record.exc_info)}"
        return head + body


def setup_logging(level: int | str | None = None) -> None:
    """Configura el logger raíz con formato y nivel del entorno.

    Idempotente: si ya hay handlers configurados (ej: uvicorn los puso),
    los reemplaza por uno solo apuntando a stdout con el formato canónico.
    En production sube el default a WARNING; en development queda en INFO.

    Args:
        level: Nivel explícito (`logging.INFO`, `"DEBUG"`, etc.). Si es
            `None`, usa `settings.log_level` (env `LOG_LEVEL`); si ese también
            es `None`, INFO en development y WARNING en production.
    """
    resolved_level = _resolve_level(level if level is not None else settings.log_level)

    root = logging.getLogger()
    root.setLevel(resolved_level)

    # Reemplazamos handlers para que la configuración sea predecible.
    for handler in list(root.handlers):
        root.removeHandler(handler)

    use_color = settings.log_color if settings.log_color is not None else not settings.is_production
    formatter: logging.Formatter = (
        _ColorFormatter() if use_color else logging.Formatter(fmt=_LOG_FORMAT, datefmt=_DATE_FORMAT)
    )

    stream_handler = logging.StreamHandler(stream=sys.stdout)
    stream_handler.setFormatter(formatter)
    stream_handler.setLevel(resolved_level)
    root.addHandler(stream_handler)

    # Unificamos los loggers de uvicorn bajo el root: les sacamos sus handlers
    # propios y los dejamos propagar, así pasan por nuestro formatter (los
    # access logs salen coloreados por método HTTP en vez del formato suelto).
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        ulog = logging.getLogger(name)
        ulog.handlers.clear()
        ulog.propagate = True

    # Piso explícito para libs ruidosas. Sin esto heredarían del root: con
    # LOG_LEVEL=DEBUG (el camino para ver el prompt literal de nuestro cliente)
    # httpx/httpcore pasarían a DEBUG y loguearían headers/cuerpos, ahogando esa
    # línea y pudiendo re-exponer el prompt/cuento. Los dejamos en INFO. SQLAlchemy
    # va a WARNING para no escupir el eco de SQL (lo hacía el alembic.ini que
    # reemplazamos por setup_logging en env.py).
    for noisy in ("httpx", "httpcore", "openai", "google_genai"):
        logging.getLogger(noisy).setLevel(logging.INFO)
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)


def _resolve_level(level: int | str | None) -> int:
    if level is None:
        return logging.WARNING if settings.is_production else logging.INFO
    if isinstance(level, str):
        # `logging.getLevelName` esta tipada como `Any` en stdlib stubs
        # (overload string<->int). Cast explicito para mypy strict.
        resolved = logging.getLevelName(level.upper())
        if isinstance(resolved, int):
            return resolved
        # Level desconocido (typo en LOG_LEVEL, e.g. "DEUBG"): no romper
        # el arranque, pero hacer ruido para que el operador lo vea en
        # la primera linea del log.
        logging.getLogger(__name__).warning(
            "LOG_LEVEL '%s' no reconocido por logging.getLevelName; usando INFO",
            level,
        )
        return logging.INFO
    return level

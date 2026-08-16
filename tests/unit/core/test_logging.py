"""Tests de src/core/logging.py (cierra el PR chore/structured-llm-logging).

Cubre:
    - `_resolve_level`: nombre de nivel, int passthrough, inválido→INFO, None→default por entorno.
    - `setup_logging`: usa `settings.log_level` cuando no se pasa nivel; nivel explícito
      pisa el de settings; es idempotente (no acumula handlers).
"""

from __future__ import annotations

import logging
import re
from collections.abc import Iterator

import pytest

from src.core.config import settings
from src.core.logging import _ColorFormatter, _resolve_level, setup_logging

# ──────────────────────────────────────────────────────────────────────────────
# TEST · logging
# ──────────────────────────────────────────────────────────────────────────────


@pytest.fixture
def restore_root_logger() -> Iterator[None]:
    """Guarda y restaura el estado del root logger (setup_logging lo muta)."""
    root = logging.getLogger()
    saved_handlers = root.handlers[:]
    saved_level = root.level
    yield
    root.handlers[:] = saved_handlers
    root.setLevel(saved_level)


def test_resolve_level_named_string() -> None:
    assert _resolve_level("DEBUG") == logging.DEBUG
    assert _resolve_level("warning") == logging.WARNING


def test_resolve_level_int_passthrough() -> None:
    assert _resolve_level(logging.ERROR) == logging.ERROR


def test_resolve_level_invalid_falls_back_to_info() -> None:
    assert _resolve_level("NOPE") == logging.INFO


def test_resolve_level_none_dev_is_info(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "environment", "development")
    assert _resolve_level(None) == logging.INFO


def test_resolve_level_none_prod_is_warning(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "environment", "production")
    assert _resolve_level(None) == logging.WARNING


def test_setup_logging_uses_log_level_from_settings(monkeypatch: pytest.MonkeyPatch, restore_root_logger: None) -> None:
    monkeypatch.setattr(settings, "log_level", "DEBUG")
    setup_logging()
    assert logging.getLogger().level == logging.DEBUG


def test_setup_logging_explicit_level_overrides_settings(
    monkeypatch: pytest.MonkeyPatch, restore_root_logger: None
) -> None:
    monkeypatch.setattr(settings, "log_level", "DEBUG")
    setup_logging(logging.WARNING)
    assert logging.getLogger().level == logging.WARNING


def test_setup_logging_is_idempotent(restore_root_logger: None) -> None:
    setup_logging(logging.INFO)
    setup_logging(logging.INFO)
    # Reemplaza handlers en vez de acumular: queda exactamente uno.
    assert len(logging.getLogger().handlers) == 1


def test_color_formatter_brackets_timestamp_and_colors_level() -> None:
    record = logging.LogRecord("x", logging.INFO, __file__, 1, "[OpenAI] m · ok", None, None)
    out = _ColorFormatter().format(record)
    assert out.startswith("\033[2m[")  # timestamp atenuado y entre []
    assert "[INFO]" in out
    assert "\033[32m" in out  # verde para INFO
    assert "[OpenAI] m · ok" in out


def test_setup_logging_honors_color_flag(monkeypatch: pytest.MonkeyPatch, restore_root_logger: None) -> None:
    monkeypatch.setattr(settings, "log_color", True)
    setup_logging(logging.INFO)
    assert isinstance(logging.getLogger().handlers[0].formatter, _ColorFormatter)

    monkeypatch.setattr(settings, "log_color", False)
    setup_logging(logging.INFO)
    assert not isinstance(logging.getLogger().handlers[0].formatter, _ColorFormatter)


def test_color_formatter_timestamp_split_date_and_time() -> None:
    record = logging.LogRecord("x", logging.INFO, __file__, 1, "hola", None, None)
    out = _ColorFormatter().format(record)
    # Timestamp como [fecha][hora]: [2026-05-25][04:48:30].
    assert re.search(r"\[\d{4}-\d{2}-\d{2}\]\[\d{2}:\d{2}:\d{2}\]", out)


def test_setup_logging_unifies_uvicorn_loggers(restore_root_logger: None) -> None:
    # Estado de partida adverso: handler propio + propagate False (como lo deja uvicorn).
    access = logging.getLogger("uvicorn.access")
    access.addHandler(logging.NullHandler())
    access.propagate = False
    try:
        setup_logging(logging.INFO)
        # setup_logging debe sacarles los handlers y dejarlos propagar al root.
        for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
            lg = logging.getLogger(name)
            assert lg.handlers == [], name
            assert lg.propagate is True, name
    finally:
        access.handlers.clear()
        access.propagate = True


def test_setup_logging_pins_noisy_libs(restore_root_logger: None) -> None:
    setup_logging("DEBUG")  # peor caso: root en DEBUG
    # Los loggers ruidosos no deben caer a DEBUG aunque el root lo esté.
    for name in ("httpx", "httpcore", "openai", "google_genai"):
        assert logging.getLogger(name).level == logging.INFO, name
    assert logging.getLogger("sqlalchemy.engine").level == logging.WARNING


def test_color_formatter_access_line_colored_by_method_without_ip() -> None:
    record = logging.LogRecord(
        "uvicorn.access",
        logging.INFO,
        __file__,
        1,
        '%s - "%s %s HTTP/%s" %d',
        ("127.0.0.1:55022", "POST", "/api/public/pairs", "1.1", 200),
        None,
    )
    out = _ColorFormatter().format(record)
    assert "[POST]" in out
    assert "/api/public/pairs" in out and "200" in out
    assert "\033[34m" in out  # azul para POST
    assert "127.0.0.1" not in out  # la IP del cliente se oculta
    assert "[INFO]" not in out  # las líneas de acceso no muestran el nivel

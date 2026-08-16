"""Tests de `AdminSystemRepository` (tokens + fallos + latencia) y sus endpoints."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any

from src.core.config import settings
from src.domains.admin.repositories.system_repository import AdminSystemRepository

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session


def _gen(
    sgf,  # type: ignore[no-untyped-def]
    db,  # type: ignore[no-untyped-def]
    *,
    model: str = "gpt-5.5",
    prompt: int | None = 100,
    completion: int | None = 200,
    finish: str | None = "stop",
    llm_json: dict[str, Any] | None = None,
    created_at: datetime | None = None,
):  # type: ignore[no-untyped-def]
    g = sgf(generation_model=model, source="evaluator_public")
    g.prompt_tokens = prompt
    g.completion_tokens = completion
    g.total_tokens = (prompt or 0) + (completion or 0)
    g.finish_reason = finish
    if llm_json is not None:
        g.llm_response_json = llm_json
    if created_at is not None:
        g.created_at = created_at
    db.flush()
    return g


# ─── tokens ─────────────────────────────────────────────────────────────


def test_tokens_totals_and_by_model(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    _gen(story_generation_factory, db_session, model="gpt-5.5", prompt=100, completion=200)
    _gen(story_generation_factory, db_session, model="gpt-5.5", prompt=100, completion=200)
    _gen(story_generation_factory, db_session, model="gpt-5.4-mini", prompt=50, completion=50)

    out = AdminSystemRepository().tokens(db_session, days=30)
    assert out["totals"] == {"prompt": 250, "completion": 450, "total": 700}
    assert sum(d["total"] for d in out["daily"]) == 700
    assert len(out["daily"]) == 30
    by_model = {r["model"]: r for r in out["by_model"]}
    assert by_model["gpt-5.5"]["total"] == 600
    assert by_model["gpt-5.5"]["generations"] == 2
    assert by_model["gpt-5.4-mini"]["total"] == 100


def test_tokens_by_model_and_totals_respect_window(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    # Una generación de hoy + una de hace 60 días: con days=30 la vieja debe
    # quedar fuera de la serie diaria, del by_model y de los totales (el "Total"
    # del header tiene que cuadrar con el gráfico de 30 días).
    _gen(story_generation_factory, db_session, model="gpt-5.5", prompt=100, completion=200)
    _gen(
        story_generation_factory,
        db_session,
        model="gpt-5.5",
        prompt=999,
        completion=999,
        created_at=datetime.now(UTC) - timedelta(days=60),
    )

    out = AdminSystemRepository().tokens(db_session, days=30)
    assert out["totals"]["total"] == 300  # solo la de hoy
    assert sum(d["total"] for d in out["daily"]) == 300
    by_model = {r["model"]: r for r in out["by_model"]}
    assert by_model["gpt-5.5"]["total"] == 300
    assert by_model["gpt-5.5"]["generations"] == 1


# ─── failures ─────────────────────────────────────────────────────────────


def test_failures_rate_and_unknown(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    _gen(story_generation_factory, db_session, finish="stop")
    _gen(story_generation_factory, db_session, finish="stop")
    _gen(story_generation_factory, db_session, finish="length")  # fallo
    _gen(story_generation_factory, db_session, finish=None)  # desconocido

    out = AdminSystemRepository().failures(db_session)
    assert out["total"] == 4
    assert out["stop"] == 2
    assert out["failed"] == 1
    assert out["unknown"] == 1
    assert out["rate"] == 0.25


def test_failures_finish_reason_case_insensitive(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    # Gemini reporta el finish_reason en mayúscula ("STOP"/"MAX_TOKENS") porque
    # `_gemini_finish_reason_name` devuelve el `.name` del enum del SDK; OpenAI
    # lo reporta en minúscula. La métrica normaliza con lower() para no contar
    # generaciones OK de Gemini como fallos (era 100% falso positivo).
    _gen(story_generation_factory, db_session, model="gemini-3.5-flash", finish="STOP")
    _gen(story_generation_factory, db_session, model="gemini-3.5-flash", finish="STOP")
    _gen(story_generation_factory, db_session, model="gemini-3.5-flash", finish="MAX_TOKENS")  # fallo real

    out = AdminSystemRepository().failures(db_session)
    by_model = {r["model"]: r for r in out["by_model"]}
    gem = by_model["gemini-3.5-flash"]
    assert gem["total"] == 3
    assert gem["stop"] == 2  # los "STOP" cuentan como éxito
    assert gem["failed"] == 1  # solo el corte real por longitud
    assert gem["rate"] == 1 / 3


# ─── latency ───────────────────────────────────────────────────────────────


def test_latency_percentiles_from_jsonb_with_guard(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    for ms in (100, 200, 300):
        _gen(story_generation_factory, db_session, model="gpt-5.5", llm_json={"latency_generation_ms": ms})
    # No numérico → excluido por el guard de regex.
    _gen(story_generation_factory, db_session, model="gpt-5.5", llm_json={"latency_generation_ms": "abc"})
    # Sin la clave → excluido.
    _gen(story_generation_factory, db_session, model="gpt-5.5", llm_json={"raw": "x"})

    out = AdminSystemRepository().latency(db_session)
    assert out["overall"]["n"] == 3
    assert out["overall"]["p50_ms"] == 200.0
    by_model = {r["model"]: r for r in out["by_model"]}
    assert by_model["gpt-5.5"]["n"] == 3
    assert by_model["gpt-5.5"]["p50_ms"] == 200.0


def test_latency_empty_when_no_data(db_session: Session) -> None:
    out = AdminSystemRepository().latency(db_session)
    assert out["overall"] is None
    assert out["by_model"] == []


# ─── HTTP (auth + shape) ────────────────────────────────────────────────


async def _login_as(client: AsyncClient, email: str, password: str) -> str:
    resp = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.cookies[settings.session_cookie_name]


async def test_system_endpoints_require_admin(client: AsyncClient) -> None:
    for path in ("/api/admin/system/tokens", "/api/admin/system/failures", "/api/admin/system/latency"):
        assert (await client.get(path)).status_code in (401, 403)


async def test_system_endpoints_shape_for_admin(client: AsyncClient, db_session: Session, admin_factory) -> None:
    admin = admin_factory(email="sys-admin@example.com", password="Lucho2026")
    db_session.commit()
    token = await _login_as(client, admin.email, "Lucho2026")
    cookies = {settings.session_cookie_name: token}

    tk = await client.get("/api/admin/system/tokens?days=7", cookies=cookies)
    assert tk.status_code == 200 and "daily" in tk.json() and len(tk.json()["daily"]) == 7
    fa = await client.get("/api/admin/system/failures", cookies=cookies)
    assert fa.status_code == 200 and "rate" in fa.json()
    la = await client.get("/api/admin/system/latency", cookies=cookies)
    assert la.status_code == 200 and "by_model" in la.json()

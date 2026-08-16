"""Tests de `AdminExperimentRepository` (win-rate + dimensiones) y sus endpoints.

Construye pares evaluados directamente con los modelos (no hay pair factory):
2 `StoryGeneration` → `StoryPair` → `PairEvaluation` → `PairDimensionScore` (5
dims × lado), opcionalmente `StoryGenerationPrompt` (método/estrategia).
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from src.core.config import settings
from src.core.db.enums import JudgeDimension, PairSide, PairType
from src.core.db.models import (
    PairDimensionScore,
    PairEvaluation,
    StoryGenerationPrompt,
    StoryPair,
)
from src.domains.admin.repositories.experiment_repository import (
    WIN_MARGIN,
    AdminExperimentRepository,
)
from src.domains.evaluation.judge_dimensions import DIMENSIONS

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.orm import Session


def _uniform(value: int) -> dict[str, int]:
    return dict.fromkeys(DIMENSIONS, value)


def _make_evaluated_pair(
    db,  # type: ignore[no-untyped-def]
    story_generation_factory,  # type: ignore[no-untyped-def]
    *,
    pair_type: str,
    a_mode: str,
    b_mode: str,
    scores_a: dict[str, int],
    scores_b: dict[str, int],
    method_a: str | None = None,
    method_b: str | None = None,
    strategy_a: str | None = None,
    strategy_b: str | None = None,
    model_a: str | None = "gpt-5.4-mini",
    model_b: str | None = "gpt-5.4-mini",
) -> StoryPair:
    gen_a = story_generation_factory(mode_id=a_mode, source="evaluator_public", generation_model=model_a)
    gen_b = story_generation_factory(mode_id=b_mode, source="evaluator_public", generation_model=model_b)
    pair = StoryPair(
        preset_id="test-preset",
        pair_type=PairType(pair_type),
        story_a_id=gen_a.id,
        story_b_id=gen_b.id,
        a_mode=a_mode,
        b_mode=b_mode,
        is_evaluated=True,
    )
    db.add(pair)
    db.flush()
    ev = PairEvaluation(pair_id=pair.id)
    db.add(ev)
    db.flush()
    for dim, sc in scores_a.items():
        db.add(PairDimensionScore(pair_evaluation_id=ev.id, side=PairSide.A, dimension=JudgeDimension(dim), score=sc))
    for dim, sc in scores_b.items():
        db.add(PairDimensionScore(pair_evaluation_id=ev.id, side=PairSide.B, dimension=JudgeDimension(dim), score=sc))
    if method_a is not None or strategy_a is not None:
        db.add(
            StoryGenerationPrompt(
                story_generation_id=gen_a.id, generation_method=method_a, interleaving_strategy=strategy_a
            )
        )
    if method_b is not None or strategy_b is not None:
        db.add(
            StoryGenerationPrompt(
                story_generation_id=gen_b.id, generation_method=method_b, interleaving_strategy=strategy_b
            )
        )
    db.flush()
    return pair


# ─── win_rate ──────────────────────────────────────────────────────────


def test_win_rate_counts_wins_and_ties_with_margin(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    repo = AdminExperimentRepository()
    # 0v3: modo 3 (lado B) gana 2, y 1 empate (diff 0.4 < WIN_MARGIN=0.5).
    _make_evaluated_pair(
        db_session,
        story_generation_factory,
        pair_type="0v3",
        a_mode="0",
        b_mode="3",
        scores_a=_uniform(6),
        scores_b=_uniform(8),  # B(3) gana
    )
    _make_evaluated_pair(
        db_session,
        story_generation_factory,
        pair_type="0v3",
        a_mode="0",
        b_mode="3",
        scores_a=_uniform(5),
        scores_b=_uniform(9),  # B(3) gana
    )
    # avgA=7.0, avgB=7.4 → diff 0.4 < 0.5 → empate (verifica el margen).
    tie_b = {**_uniform(7)}
    tie_b[DIMENSIONS[-1]] = 9  # [7,7,7,7,9] = 37/5 = 7.4
    _make_evaluated_pair(
        db_session,
        story_generation_factory,
        pair_type="0v3",
        a_mode="0",
        b_mode="3",
        scores_a=_uniform(7),
        scores_b=tie_b,
    )

    out = repo.win_rate(db_session)
    assert out["win_margin"] == WIN_MARGIN
    by_pt = {r["pair_type"]: r for r in out["by_pair_type"]}
    assert by_pt["0v3"]["total"] == 3
    assert by_pt["0v3"]["ties"] == 1
    assert by_pt["0v3"]["wins"] == {"0": 0, "3": 2}
    assert by_pt["0v3"]["modes"] == ["0", "3"]


def test_win_rate_empty_db_is_empty(db_session: Session) -> None:
    out = AdminExperimentRepository().win_rate(db_session)
    assert out["by_pair_type"] == []


# ─── dimension_averages ────────────────────────────────────────────────


def test_dimension_averages_by_mode(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    repo = AdminExperimentRepository()
    # 2 pares 0v3: modo 0 (A) siempre 6, modo 3 (B) siempre 8.
    for _ in range(2):
        _make_evaluated_pair(
            db_session,
            story_generation_factory,
            pair_type="0v3",
            a_mode="0",
            b_mode="3",
            scores_a=_uniform(6),
            scores_b=_uniform(8),
        )
    out = repo.dimension_averages(db_session, by="mode")
    assert out["by"] == "mode"
    assert out["dimensions"] == list(DIMENSIONS)
    rows = {r["key"]: r for r in out["rows"]}
    assert rows["0"]["n"] == 2
    assert rows["3"]["n"] == 2
    assert all(v == 6.0 for v in rows["0"]["dimensions"].values())
    assert all(v == 8.0 for v in rows["3"]["dimensions"].values())


def test_dimension_averages_by_method_excludes_rows_without_satellite(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    repo = AdminExperimentRepository()
    # Par con satélite solo en el lado B (método aoi_directo). El lado A no
    # tiene fila satélite → no debe aparecer en el agrupado por método.
    _make_evaluated_pair(
        db_session,
        story_generation_factory,
        pair_type="0v3",
        a_mode="0",
        b_mode="3",
        scores_a=_uniform(6),
        scores_b=_uniform(8),
        method_b="aoi_directo",
    )
    out = repo.dimension_averages(db_session, by="method")
    keys = {r["key"] for r in out["rows"]}
    assert keys == {"aoi_directo"}
    row = next(r for r in out["rows"] if r["key"] == "aoi_directo")
    assert row["n"] == 1
    assert all(v == 8.0 for v in row["dimensions"].values())


def test_dimension_averages_by_model(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    repo = AdminExperimentRepository()
    # gpt (lado A) siempre 6, gemini (lado B) siempre 8 → comparación de modelos.
    for _ in range(2):
        _make_evaluated_pair(
            db_session,
            story_generation_factory,
            pair_type="0v3",
            a_mode="0",
            b_mode="3",
            scores_a=_uniform(6),
            scores_b=_uniform(8),
            model_a="gpt-5.4-mini",
            model_b="gemini-3.5-flash",
        )
    out = repo.dimension_averages(db_session, by="model")
    assert out["by"] == "model"
    rows = {r["key"]: r for r in out["rows"]}
    assert rows["gpt-5.4-mini"]["n"] == 2
    assert rows["gemini-3.5-flash"]["n"] == 2
    assert all(v == 6.0 for v in rows["gpt-5.4-mini"]["dimensions"].values())
    assert all(v == 8.0 for v in rows["gemini-3.5-flash"]["dimensions"].values())


def test_dimension_averages_by_model_null_is_sin_modelo(
    db_session: Session,
    story_generation_factory,  # type: ignore[no-untyped-def]
) -> None:
    repo = AdminExperimentRepository()
    _make_evaluated_pair(
        db_session,
        story_generation_factory,
        pair_type="0v3",
        a_mode="0",
        b_mode="3",
        scores_a=_uniform(7),
        scores_b=_uniform(7),
        model_a=None,  # sin modelo persistido
        model_b="gemini-3.5-flash",
    )
    out = repo.dimension_averages(db_session, by="model")
    keys = {r["key"] for r in out["rows"]}
    assert keys == {"(sin modelo)", "gemini-3.5-flash"}


# ─── HTTP (auth + shape) ────────────────────────────────────────────────


async def _login_as(client: AsyncClient, email: str, password: str) -> str:
    resp = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.cookies[settings.session_cookie_name]


async def test_experiment_endpoints_require_admin(client: AsyncClient) -> None:
    assert (await client.get("/api/admin/experiment/win-rate")).status_code in (401, 403)
    assert (await client.get("/api/admin/experiment/dimensions")).status_code in (401, 403)


async def test_experiment_endpoints_shape_for_admin(client: AsyncClient, db_session: Session, admin_factory) -> None:
    admin = admin_factory(email="exp-admin@example.com", password="Lucho2026")
    db_session.commit()
    token = await _login_as(client, admin.email, "Lucho2026")
    cookies = {settings.session_cookie_name: token}

    wr = await client.get("/api/admin/experiment/win-rate", cookies=cookies)
    assert wr.status_code == 200, wr.text
    assert "by_pair_type" in wr.json() and "win_margin" in wr.json()

    dims = await client.get("/api/admin/experiment/dimensions?by=mode", cookies=cookies)
    assert dims.status_code == 200, dims.text
    assert dims.json()["by"] == "mode"

    bad = await client.get("/api/admin/experiment/dimensions?by=bogus", cookies=cookies)
    assert bad.status_code == 422, bad.text

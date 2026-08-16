"""Tests del boundary HTTP POST /api/public/pairs/{id}/survey.

La encuesta es un guardado independiente que se cuelga de la `PairEvaluation`
del par (el submit de scores se hace primero). Contrato:
- Solo se persisten respuestas no vacías.
- Todas vacías → 200, 0 filas.
- Re-submit reemplaza (idempotente).
- Par sin evaluación previa → 404.
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.db.models import PairSurvey, StoryPair

VALID_SCORES = {
    "novelty": 7,
    "sensicality": 8,
    "pragmaticality": 6,
    "cierre_resolucion": 9,
    "desarrollo_personajes": 5,
}

# ──────────────────────────────────────────────────────────────────────────────
# TEST · pair survey HTTP
# ──────────────────────────────────────────────────────────────────────────────


def _make_pair(db: Session) -> StoryPair:
    pair = StoryPair(preset_id="test-preset", pair_type="0v3", a_mode="0", b_mode="3")
    db.add(pair)
    db.commit()
    return pair


@pytest.fixture
def fp_headers() -> dict[str, str]:
    """Fingerprint único por test → bucket de rate-limit propio.

    El limiter es in-memory y persiste entre tests del mismo cliente ASGI; sin
    aislar la key, eval+survey acumulan >10/min y caen en 429."""
    return {"x-client-fingerprint": uuid.uuid4().hex}


async def _evaluate(client: AsyncClient, pair_id: uuid.UUID, headers: dict[str, str]) -> None:
    """Crea la PairEvaluation (precondición del survey)."""
    resp = await client.post(
        f"/api/public/pairs/{pair_id}/evaluation",
        json={"scores_a": VALID_SCORES, "scores_b": VALID_SCORES},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text


@pytest.mark.asyncio
async def test_post_survey_persists_only_non_empty(
    client: AsyncClient, db_session: Session, fp_headers: dict[str, str]
) -> None:
    pair = _make_pair(db_session)
    await _evaluate(client, pair.id, fp_headers)

    resp = await client.post(
        f"/api/public/pairs/{pair.id}/survey",
        json={"liked": "los finales", "disliked": "   ", "comments": "buena experiencia"},
        headers=fp_headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json() == {"ok": True}

    rows = db_session.scalars(select(PairSurvey)).all()
    assert len(rows) == 1
    survey = rows[0]
    assert survey.liked == "los finales"
    assert survey.disliked is None  # whitespace → NULL
    assert survey.comments == "buena experiencia"
    assert survey.survey_version == 1


@pytest.mark.asyncio
async def test_post_survey_all_empty_persists_nothing(
    client: AsyncClient, db_session: Session, fp_headers: dict[str, str]
) -> None:
    pair = _make_pair(db_session)
    await _evaluate(client, pair.id, fp_headers)

    resp = await client.post(
        f"/api/public/pairs/{pair.id}/survey",
        json={"liked": "", "disliked": "   "},
        headers=fp_headers,
    )
    assert resp.status_code == 200, resp.text
    assert db_session.scalars(select(PairSurvey)).all() == []


@pytest.mark.asyncio
async def test_post_survey_resubmit_replaces(
    client: AsyncClient, db_session: Session, fp_headers: dict[str, str]
) -> None:
    pair = _make_pair(db_session)
    await _evaluate(client, pair.id, fp_headers)

    await client.post(f"/api/public/pairs/{pair.id}/survey", json={"liked": "primera"}, headers=fp_headers)
    resp = await client.post(
        f"/api/public/pairs/{pair.id}/survey",
        json={"disliked": "segunda", "comments": "tercera"},
        headers=fp_headers,
    )
    assert resp.status_code == 200, resp.text

    db_session.expire_all()
    rows = db_session.scalars(select(PairSurvey)).all()
    assert len(rows) == 1
    survey = rows[0]
    # Reemplazo total: `liked` de la primera tanda quedó en NULL.
    assert survey.liked is None
    assert survey.disliked == "segunda"
    assert survey.comments == "tercera"


@pytest.mark.asyncio
async def test_post_survey_without_evaluation_returns_404(
    client: AsyncClient, db_session: Session, fp_headers: dict[str, str]
) -> None:
    pair = _make_pair(db_session)  # sin evaluar
    resp = await client.post(f"/api/public/pairs/{pair.id}/survey", json={"liked": "hola"}, headers=fp_headers)
    assert resp.status_code == 404, resp.text


@pytest.mark.asyncio
async def test_post_survey_unknown_pair_returns_404(
    client: AsyncClient, db_session: Session, fp_headers: dict[str, str]
) -> None:
    resp = await client.post(f"/api/public/pairs/{uuid.uuid4()}/survey", json={"liked": "hola"}, headers=fp_headers)
    assert resp.status_code == 404, resp.text


@pytest.mark.asyncio
async def test_post_survey_answer_too_long_returns_422(
    client: AsyncClient, db_session: Session, fp_headers: dict[str, str]
) -> None:
    pair = _make_pair(db_session)
    await _evaluate(client, pair.id, fp_headers)
    resp = await client.post(
        f"/api/public/pairs/{pair.id}/survey",
        json={"liked": "x" * 4001},
        headers=fp_headers,
    )
    assert resp.status_code == 422, resp.text

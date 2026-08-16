"""Tests PR-NORM3: aoi_names/themes/characters JSONB -> TEXT[] en
story_features + corpus_features. Verifica round-trip, audit en
payload_json, query GIN `@>` y NULL cuando se omite."""

from __future__ import annotations

import uuid

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from src.core.db.models import StoryFeatures, StoryGeneration
from src.core.schemas.jsonb import FeaturesPayload
from src.domains.stories.repositories.corpus_features_repository import CorpusFeaturesRepository
from src.domains.stories.repositories.story_features_repository import StoryFeaturesRepository

# ──────────────────────────────────────────────────────────────────────────────
# TEST · norm3 features arrays
# ──────────────────────────────────────────────────────────────────────────────


def _make_generation(db_session: Session, user_factory) -> StoryGeneration:
    user = user_factory(email=f"feat-{uuid.uuid4().hex[:8]}@test", password="Lucho2026")
    gen = StoryGeneration(
        user_id=user.id,
        run_id=f"run-{uuid.uuid4().hex[:10]}",
        request_json={},
        llm_response_json={},
        story_text="t",
    )
    db_session.add(gen)
    db_session.flush()
    return gen


def test_story_features_upsert_persists_arrays_as_text(db_session: Session, user_factory) -> None:
    gen = _make_generation(db_session, user_factory)
    payload = FeaturesPayload(
        story_id=gen.run_id,
        title="t",
        aoi_names=["DONOR", "CONFLICT", "REPENTANCE"],
        themes=["amistad", "redencion"],
        characters=["protagonista: Ana", "antagonista: Beto"],
    )
    row = StoryFeaturesRepository().upsert(db_session, story_generation_id=gen.id, run_id=gen.run_id, payload=payload)
    db_session.flush()
    db_session.refresh(row)
    assert row.aoi_names == ["DONOR", "CONFLICT", "REPENTANCE"]  # orden preservado
    assert row.themes == ["amistad", "redencion"]
    assert row.characters == ["protagonista: Ana", "antagonista: Beto"]
    assert all(isinstance(s, str) for s in row.aoi_names or [])


def test_corpus_features_upsert_persists_arrays_as_text(db_session: Session) -> None:
    story_id = f"corpus-{uuid.uuid4().hex[:8]}"
    payload = FeaturesPayload(
        story_id=story_id,
        title="cuento",
        aoi_names=["DONOR"],
        themes=["coraje"],
        characters=["heroe"],
    )
    row = CorpusFeaturesRepository().upsert(db_session, story_id=story_id, payload=payload)
    db_session.flush()
    assert row.aoi_names == ["DONOR"]
    assert row.themes == ["coraje"]
    assert row.characters == ["heroe"]


def test_features_payload_json_audit_trail_intact(db_session: Session, user_factory) -> None:
    """payload_json conserva los 3 arrays (audit trail completo). El split
    a cols escalares NO debe perder info en el JSONB original."""
    gen = _make_generation(db_session, user_factory)
    payload = FeaturesPayload(
        story_id=gen.run_id,
        aoi_names=["DONOR"],
        themes=["amistad"],
        characters=["Ana"],
    )
    row = StoryFeaturesRepository().upsert(db_session, story_generation_id=gen.id, run_id=gen.run_id, payload=payload)
    db_session.flush()
    assert isinstance(row.payload_json, dict)
    assert row.payload_json.get("aoi_names") == ["DONOR"]
    assert row.payload_json.get("themes") == ["amistad"]
    assert row.payload_json.get("characters") == ["Ana"]


def test_gin_contains_query_returns_inserted_row(db_session: Session, user_factory) -> None:
    """`WHERE aoi_names @> ARRAY['DONOR']` recupera la row insertada
    (verifica el operador, no el plan EXPLAIN)."""
    gen = _make_generation(db_session, user_factory)
    payload = FeaturesPayload(story_id=gen.run_id, aoi_names=["DONOR", "CONFLICT"], themes=[], characters=[])
    StoryFeaturesRepository().upsert(db_session, story_generation_id=gen.id, run_id=gen.run_id, payload=payload)
    db_session.flush()
    result = db_session.execute(
        text("SELECT run_id FROM story_features WHERE aoi_names @> ARRAY['DONOR']::TEXT[] AND run_id = :rid"),
        {"rid": gen.run_id},
    ).scalar_one()
    assert result == gen.run_id


def test_empty_array_persists_as_empty_not_null(db_session: Session, user_factory) -> None:
    """`payload.aoi_names = []` debe persistir como `[]`, NO como NULL.

    Semantica documentada (code review PR-NORM3):
    - `NULL` = LLM no devolvio el campo / no se intento extraer.
    - `[]`   = LLM lo intento pero no encontro nada.

    Queries downstream pueden tratarlos igual o distinto explicitamente
    (`WHERE aoi_names IS NOT NULL AND array_length(aoi_names, 1) > 0`).
    """
    gen = _make_generation(db_session, user_factory)
    payload = FeaturesPayload(story_id=gen.run_id, aoi_names=[], themes=[], characters=[])
    row = StoryFeaturesRepository().upsert(db_session, story_generation_id=gen.id, run_id=gen.run_id, payload=payload)
    db_session.flush()
    persisted = db_session.scalars(select(StoryFeatures).where(StoryFeatures.id == row.id)).one()
    assert persisted.aoi_names == []
    assert persisted.themes == []
    assert persisted.characters == []
    assert persisted.aoi_names is not None  # explicito: NO es None


def test_features_arrays_nullable_when_omitted(db_session: Session, user_factory) -> None:
    gen = _make_generation(db_session, user_factory)
    payload = FeaturesPayload(story_id=gen.run_id)  # sin arrays
    row = StoryFeaturesRepository().upsert(db_session, story_generation_id=gen.id, run_id=gen.run_id, payload=payload)
    db_session.flush()
    # Las 3 cols quedan NULL (no [], no array vacio).
    persisted = db_session.scalars(select(StoryFeatures).where(StoryFeatures.id == row.id)).one()
    assert persisted.aoi_names is None
    assert persisted.themes is None
    assert persisted.characters is None

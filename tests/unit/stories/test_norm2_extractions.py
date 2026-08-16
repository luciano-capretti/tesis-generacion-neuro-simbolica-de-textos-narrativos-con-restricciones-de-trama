"""Tests del split de columnas JSONB -> escalares (PR-NORM2).

Cubre que los repos siguen aceptando el shape legacy `body_aux_json`,
`target_anchor_json`, `change_summary_json` y descomponen correctamente en
las columnas escalares; y que los @property reconstruyen el shape legacy
para los readers.
"""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from src.core.db.models import (
    StoryDocument,
    StoryGeneration,
    StoryPair,
)

# ──────────────────────────────────────────────────────────────────────────────
# TEST · norm2 extractions
# ──────────────────────────────────────────────────────────────────────────────


def _make_user_and_doc(db_session: Session, user_factory) -> tuple[uuid.UUID, StoryDocument]:
    user = user_factory(email=f"norm2-{uuid.uuid4().hex[:8]}@test", password="Lucho2026")
    gen = StoryGeneration(
        user_id=user.id,
        run_id=f"run-{uuid.uuid4().hex[:10]}",
        request_json={"k": "v"},
        llm_response_json={"k": "v"},
        story_text="hola",
    )
    db_session.add(gen)
    db_session.flush()
    doc = StoryDocument(
        user_id=user.id,
        source_generation_id=gen.id,
        run_id=gen.run_id,
        title="t",
        body_plain="hola",
        body_editor_json={},
    )
    db_session.add(doc)
    db_session.flush()
    return user.id, doc


def test_story_document_body_aux_split_and_reconstruct(db_session: Session, user_factory) -> None:
    from src.domains.stories.repositories.story_repository import StoryRepository

    _, doc = _make_user_and_doc(db_session, user_factory)
    repo = StoryRepository()
    updated = repo.update_story_document(
        db_session,
        document_id=doc.id,
        user_id=doc.user_id,
        body_aux_json={
            "marks": [{"start": 0, "end": 4, "note": "n1"}],
            "notes": "general note",
        },
    )
    assert updated is not None
    assert updated.body_notes == "general note"
    assert updated.body_marks_json == [{"start": 0, "end": 4, "note": "n1"}]
    # @property reconstruye el shape legacy.
    assert updated.body_aux_json == {
        "marks": [{"start": 0, "end": 4, "note": "n1"}],
        "notes": "general note",
    }


def test_story_revision_change_summary_to_text_array(db_session: Session, user_factory) -> None:
    from src.domains.stories.repositories.story_repository import StoryRepository

    _, doc = _make_user_and_doc(db_session, user_factory)
    repo = StoryRepository()
    rev = repo.append_save_revision(
        db_session,
        document_id=doc.id,
        user_id=doc.user_id,
        change_summary_json={"updated_fields": ["body_plain", "title"]},
    )
    db_session.flush()
    assert rev is not None
    assert isinstance(rev.updated_fields, list)
    assert rev.updated_fields == ["body_plain", "title"]
    assert rev.change_summary_json == {"updated_fields": ["body_plain", "title"]}


def test_llm_suggestion_anchor_extracted_to_int_columns(db_session: Session, user_factory) -> None:
    from src.domains.stories.repositories.story_repository import StoryRepository

    _, doc = _make_user_and_doc(db_session, user_factory)
    repo = StoryRepository()
    sug = repo.create_llm_text_suggestion(
        db_session,
        story_document_id=doc.id,
        target_anchor_json={"start": 7, "end": 23},
        original_text="orig",
        proposed_text="prop",
        model="m",
        rationale="r",
        request_json={},
        response_json={},
    )
    db_session.flush()
    assert sug.anchor_start == 7
    assert sug.anchor_end == 23
    # readers via @property no aplican aqui: el router lee anchor_start/end
    # directamente en _serialize_suggestion_for_revision. Verifico solo cols.


def test_body_aux_empty_dict_collapses_to_none(db_session: Session, user_factory) -> None:
    """`{marks: [], notes: ""}` colapsa a (None, None) por _decompose_aux,
    y el @property reconstructor devuelve None. Documenta la semantica:
    "no hay aux" es lo mismo que dict vacio (code review PR-NORM2)."""
    from src.domains.stories.repositories.story_repository import StoryRepository

    _, doc = _make_user_and_doc(db_session, user_factory)
    repo = StoryRepository()
    updated = repo.update_story_document(
        db_session,
        document_id=doc.id,
        user_id=doc.user_id,
        body_aux_json={"marks": [], "notes": ""},
    )
    assert updated is not None
    assert updated.body_notes is None
    assert updated.body_marks_json is None
    assert updated.body_aux_json is None


def test_story_pair_payload_overrides_split_reconstructs(db_session: Session) -> None:
    """Property reconstruye `payload_overrides` desde `plot_override` +
    `characters_override_json`."""
    pair = StoryPair(
        preset_id="p1",
        pair_type="0v3",
        a_mode="0",
        b_mode="3",
        plot_override="custom plot",
        characters_override_json=[{"name": "Aldo"}],
    )
    db_session.add(pair)
    db_session.flush()
    assert pair.payload_overrides == {
        "plot_override": "custom plot",
        "characters_override": [{"name": "Aldo"}],
    }

    pair2 = StoryPair(
        preset_id="p2",
        pair_type="0v4",
        a_mode="0",
        b_mode="4",
    )
    db_session.add(pair2)
    db_session.flush()
    assert pair2.payload_overrides is None

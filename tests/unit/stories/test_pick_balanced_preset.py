"""Tests de `pick_balanced_preset` — balanceo por uso historico en story_pairs.

Cubre:
- DB vacia: cualquiera de los presets es elegible (no debe romper).
- Conteos desiguales: elige uno entre los menos usados.
- Empate: tie-break random sobre el subset minimo.
- Sin presets cargados: levanta RuntimeError (config bug, no fail-soft).
"""

from __future__ import annotations

import random
from typing import Any
from unittest.mock import patch

import pytest
from sqlalchemy.orm import Session

from src.core.db.enums import PairType, StorySource
from src.core.db.models import StoryGeneration, StoryPair
from src.domains.stories.services.story.presets import pick_balanced_preset

PRESETS_FIXTURE: list[dict[str, Any]] = [
    {"id": "exp_A", "title": "A", "plot": "trama A", "characters": []},
    {"id": "exp_B", "title": "B", "plot": "trama B", "characters": []},
    {"id": "exp_C", "title": "C", "plot": "trama C", "characters": []},
]

# ──────────────────────────────────────────────────────────────────────────────
# TEST · pick balanced preset
# ──────────────────────────────────────────────────────────────────────────────


@pytest.fixture
def fake_presets() -> Any:
    """Mock de _load_presets() para no depender del JSON real del repo."""
    with patch(
        "src.domains.stories.services.story.presets._load_presets",
        return_value={"experiments": PRESETS_FIXTURE},
    ) as m:
        yield m


def _add_pair(db: Session, preset_id: str, n: int = 1) -> None:
    """Persiste `n` pares vacios apuntando a `preset_id` (sin LLM)."""
    import uuid as _uuid

    for _ in range(n):
        gen_a = StoryGeneration(
            run_id=f"r-{_uuid.uuid4().hex[:8]}",
            request_json={},
            llm_response_json={},
            source=StorySource.EVALUATOR_PUBLIC,
        )
        gen_b = StoryGeneration(
            run_id=f"r-{_uuid.uuid4().hex[:8]}",
            request_json={},
            llm_response_json={},
            source=StorySource.EVALUATOR_PUBLIC,
        )
        db.add_all([gen_a, gen_b])
        db.flush()
        pair = StoryPair(
            preset_id=preset_id,
            pair_type=PairType.ZERO_VS_THREE.value,
            story_a_id=gen_a.id,
            story_b_id=gen_b.id,
            a_mode="0",
            b_mode="3",
            is_evaluated=False,
        )
        db.add(pair)
    db.flush()


def test_pick_balanced_preset_empty_db_returns_any_preset(db_session: Session, fake_presets: Any) -> None:
    """Con story_pairs vacio, todos los presets tienen count=0; elige cualquiera valido."""
    chosen = pick_balanced_preset(db_session)
    assert chosen["id"] in {"exp_A", "exp_B", "exp_C"}


def test_pick_balanced_preset_prefers_least_used(db_session: Session, fake_presets: Any) -> None:
    """exp_A=5 pares, exp_B=2, exp_C=0 → elige siempre exp_C."""
    _add_pair(db_session, "exp_A", n=5)
    _add_pair(db_session, "exp_B", n=2)
    # exp_C no se inserta (count=0)
    for _ in range(10):
        chosen = pick_balanced_preset(db_session)
        assert chosen["id"] == "exp_C", "deberia elegir siempre el menos usado"


def test_pick_balanced_preset_tie_break_random(db_session: Session, fake_presets: Any) -> None:
    """exp_A=3, exp_B=3, exp_C=3 → random uniform entre los 3 (todos count=3)."""
    _add_pair(db_session, "exp_A", n=3)
    _add_pair(db_session, "exp_B", n=3)
    _add_pair(db_session, "exp_C", n=3)
    random.seed(42)
    seen: set[str] = set()
    for _ in range(50):
        seen.add(pick_balanced_preset(db_session)["id"])
    # Con seed=42 y 50 trials, los 3 deberian aparecer al menos una vez.
    assert seen == {"exp_A", "exp_B", "exp_C"}


def test_pick_balanced_preset_partial_tie(db_session: Session, fake_presets: Any) -> None:
    """exp_A=5, exp_B=1, exp_C=1 → solo elige entre {B, C}, nunca A."""
    _add_pair(db_session, "exp_A", n=5)
    _add_pair(db_session, "exp_B", n=1)
    _add_pair(db_session, "exp_C", n=1)
    seen: set[str] = set()
    for _ in range(30):
        seen.add(pick_balanced_preset(db_session)["id"])
    assert "exp_A" not in seen, "el mas usado no debe entrar al tie-break"
    assert seen.issubset({"exp_B", "exp_C"})


def test_pick_balanced_preset_no_presets_raises(db_session: Session) -> None:
    """Sin presets cargados (config bug) levanta RuntimeError — no fail-soft."""
    with (
        patch(
            "src.domains.stories.services.story.presets._load_presets",
            return_value={"experiments": []},
        ),
        pytest.raises(RuntimeError, match="No hay presets cargados"),
    ):
        pick_balanced_preset(db_session)

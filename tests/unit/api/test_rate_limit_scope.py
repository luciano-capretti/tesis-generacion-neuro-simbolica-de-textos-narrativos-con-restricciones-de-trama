"""El `scope` de `rate_limit_dependency` separa buckets aunque compartan rate.

Regresión del review de la encuesta (PR feat/evaluator-public-survey): eval y
survey usaban el mismo rate string ("10/minute") y caían en el mismo bucket,
recortando el cap de evaluaciones. Con `scope` distinto cada endpoint lleva su
propia cuenta.
"""

from __future__ import annotations

import uuid

import pytest
from fastapi import HTTPException

from src.api.rate_limit import rate_limit_dependency

# ──────────────────────────────────────────────────────────────────────────────
# TEST · rate limit scope
# ──────────────────────────────────────────────────────────────────────────────


class _FakeRequest:
    """Stub mínimo: el limiter solo lee `headers.get('x-client-fingerprint')`."""

    def __init__(self, fingerprint: str) -> None:
        self.headers = {"x-client-fingerprint": fingerprint}


def test_distinct_scopes_do_not_share_bucket() -> None:
    fp = uuid.uuid4().hex
    req = _FakeRequest(fp)
    # Mismo rate ("1/minute"), scopes distintos → buckets independientes.
    dep_eval = rate_limit_dependency(["1/minute"], scope=f"eval-{fp}")
    dep_survey = rate_limit_dependency(["1/minute"], scope=f"survey-{fp}")

    dep_eval(req)  # type: ignore[arg-type]  # 1er hit del bucket eval → ok
    dep_survey(req)  # type: ignore[arg-type]  # 1er hit del bucket survey → ok (compartirían sin scope)

    # El 2do hit de cada uno supera "1/minute" → 429: cada scope lleva su cuenta.
    with pytest.raises(HTTPException) as e1:
        dep_eval(req)  # type: ignore[arg-type]
    assert e1.value.status_code == 429
    with pytest.raises(HTTPException) as e2:
        dep_survey(req)  # type: ignore[arg-type]
    assert e2.value.status_code == 429


def test_same_rate_without_scope_shares_bucket() -> None:
    # Inversa: sin scope, dos deps con el mismo rate comparten bucket (el bug original).
    fp = uuid.uuid4().hex
    req = _FakeRequest(fp)
    dep_a = rate_limit_dependency(["1/minute"])
    dep_b = rate_limit_dependency(["1/minute"])

    dep_a(req)  # type: ignore[arg-type]  # 1er hit
    with pytest.raises(HTTPException):
        dep_b(req)  # type: ignore[arg-type]  # comparte bucket con dep_a → 429

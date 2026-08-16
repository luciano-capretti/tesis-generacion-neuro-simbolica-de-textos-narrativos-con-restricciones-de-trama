"""Smoke del endpoint GET /api/my/generations/{id}.

Regresión: el detail exponía `gen.persisted_to_disk` / `gen.persist_error`. Al
dropear esas columnas (refactor remove-disk-json-persistence) el acceso al
atributo tiraba AttributeError -> 500 en MisGeneraciones/Detail. No había
ningún test que pegara al endpoint, así que pasó la CI. Este lo cubre.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from httpx import AsyncClient

# ──────────────────────────────────────────────────────────────────────────────
# TEST · my generation detail
# ──────────────────────────────────────────────────────────────────────────────


async def test_my_generation_detail_returns_200_without_disk_fields(
    client: AsyncClient, user_factory, story_generation_factory
) -> None:
    user = user_factory(email="detail_ep@example.com", password="Lucho2026")
    gen = story_generation_factory(user_id=user.id, source="requerimiento")
    login = await client.post(
        "/api/auth/login",
        json={"email": "detail_ep@example.com", "password": "Lucho2026"},
    )
    assert login.status_code == 200

    res = await client.get(f"/api/my/generations/{gen.id}")
    assert res.status_code == 200, res.text

    data = res.json()
    assert data["id"] == str(gen.id)
    assert data["run_id"] == gen.run_id
    # Las claves de disco ya no se exponen tras el refactor.
    assert "persisted_to_disk" not in data
    assert "persistError" not in data

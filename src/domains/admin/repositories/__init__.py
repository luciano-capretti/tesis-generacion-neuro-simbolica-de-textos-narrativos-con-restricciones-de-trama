"""Repositorios del panel admin, organizados por sub-dominio.

El facade `AdminRepository` mantiene la API pública del repo original
(`infrastructure/repositories/admin_repository.py`, 1016 LOC) delegando
en 3 repos especializados:

- `AdminMetricsRepository` → overview, timeseries, breakdown,
  list_generations_with_metrics, get_generation_detail.
- `AdminUsersRepository` → list_users, user_summary, set_admin.
- `AdminAuditQueryRepository` → recent_activity, top_endpoints.

El router (`infrastructure/api/routers/admin.py`) sigue consumiendo
`AdminRepository()` igual que antes; el split es transparente.

Spec: docs/specs/2026-05-16-backend-restructure/ (R2.2).
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.orm import Session

from src.domains.admin.repositories.audit_query_repository import AdminAuditQueryRepository
from src.domains.admin.repositories.metrics_repository import AdminMetricsRepository
from src.domains.admin.repositories.users_repository import AdminUsersRepository, SetAdminResult

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · facade admin (compone los 3 repos especializados)
# ──────────────────────────────────────────────────────────────────────────────


class AdminRepository:
    """Fachada que compone los 3 repos especializados.

    Cada método delega 1:1 al repo correspondiente. Mantener firma y
    comportamiento idénticos al `AdminRepository` monolítico previo:
    cualquier router/test que dependa de `AdminRepository().X(...)` debe
    funcionar sin cambios.
    """

    def __init__(self) -> None:
        self._metrics = AdminMetricsRepository()
        self._users = AdminUsersRepository()
        self._audit = AdminAuditQueryRepository()

    # ── Metrics ───────────────────────────────────────────────────────────────
    def overview(self, db: Session) -> dict[str, Any]:
        return self._metrics.overview(db)

    def timeseries(self, db: Session, *, days: int) -> dict[str, list[dict[str, Any]]]:
        return self._metrics.timeseries(db, days=days)

    def breakdown(self, db: Session) -> dict[str, list[dict[str, Any]]]:
        return self._metrics.breakdown(db)

    def list_generations_with_metrics(
        self,
        db: Session,
        *,
        limit: int = 50,
        offset: int = 0,
        generation_model: str | None = None,
        judge_model: str | None = None,
        mode_id: str | None = None,
        q: str | None = None,
        sort_by: str = "created_at",
        sort_dir: str = "desc",
    ) -> dict[str, Any]:
        return self._metrics.list_generations_with_metrics(
            db,
            limit=limit,
            offset=offset,
            generation_model=generation_model,
            judge_model=judge_model,
            mode_id=mode_id,
            q=q,
            sort_by=sort_by,
            sort_dir=sort_dir,
        )

    def get_generation_detail(self, db: Session, *, generation_id: uuid.UUID) -> dict[str, Any] | None:
        return self._metrics.get_generation_detail(db, generation_id=generation_id)

    # ── Users ─────────────────────────────────────────────────────────────────
    def list_users(
        self,
        db: Session,
        *,
        limit: int = 100,
        offset: int = 0,
        q: str | None = None,
        role: str | None = None,
        sort_by: str = "joined_at",
        sort_dir: str = "desc",
    ) -> dict[str, Any]:
        return self._users.list_users(
            db,
            limit=limit,
            offset=offset,
            q=q,
            role=role,
            sort_by=sort_by,
            sort_dir=sort_dir,
        )

    def user_summary(self, db: Session, *, user_id: uuid.UUID) -> dict[str, Any] | None:
        return self._users.user_summary(db, user_id=user_id)

    def set_admin(self, db: Session, *, user_id: uuid.UUID, value: bool) -> SetAdminResult:
        return self._users.set_admin(db, user_id=user_id, value=value)

    # ── Audit ─────────────────────────────────────────────────────────────────
    def top_endpoints(self, db: Session, *, hours: int = 24, limit: int = 10) -> list[dict[str, Any]]:
        return self._audit.top_endpoints(db, hours=hours, limit=limit)

    def recent_activity(
        self,
        db: Session,
        *,
        limit: int = 50,
        offset: int = 0,
        method: str | None = None,
        status_class: str | None = None,
        q: str | None = None,
        sort_by: str = "ts",
        sort_dir: str = "desc",
    ) -> dict[str, Any]:
        return self._audit.recent_activity(
            db,
            limit=limit,
            offset=offset,
            method=method,
            status_class=status_class,
            q=q,
            sort_by=sort_by,
            sort_dir=sort_dir,
        )


__all__ = [
    "AdminAuditQueryRepository",
    "AdminMetricsRepository",
    "AdminRepository",
    "AdminUsersRepository",
    "SetAdminResult",
]

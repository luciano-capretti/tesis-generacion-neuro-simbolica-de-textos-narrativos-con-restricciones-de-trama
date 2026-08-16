"""Queries sobre `api_request_audit` para el panel admin.

Responde a:
- `GET /admin/activity` → `recent_activity()` (lista paginada con filtros).
- `GET /admin/endpoints/top` → `top_endpoints()` (agregado por path).

El nombre del módulo es `audit_query_repository` para no chocar con
`audit_repository.py` (que vive en el mismo package y se encarga del
*insert* de filas de auditoría). Acá sólo se lee.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from src.core.db.models import ApiRequestAudit, User

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · queries de audit (recent activity + top endpoints)
# ──────────────────────────────────────────────────────────────────────────────


class AdminAuditQueryRepository:
    # Mapa de sort keys aceptadas por el endpoint público → columna SQL.
    # Se expone como atributo de clase porque el método lo resuelve por look-up
    # y no varía entre instancias.
    _ACTIVITY_SORT = {
        "ts": ApiRequestAudit.created_at,
        "method": ApiRequestAudit.method,
        "path": ApiRequestAudit.path,
        "status": ApiRequestAudit.status_code,
        "duration": ApiRequestAudit.duration_ms,
        "email": User.email,
    }

    def top_endpoints(self, db: Session, *, hours: int = 24, limit: int = 10) -> list[dict[str, Any]]:
        since = datetime.now(UTC) - timedelta(hours=hours)
        rows = db.execute(
            select(
                ApiRequestAudit.path.label("path"),
                # `.label("n")`: evita shadowing con `tuple.count(value)` que
                # confunde a mypy strict (mismo patron que metrics_repository).
                func.count(ApiRequestAudit.id).label("n"),
                func.avg(ApiRequestAudit.duration_ms).label("avg_duration_ms"),
                func.sum(case((ApiRequestAudit.status_code >= 400, 1), else_=0)).label("errors"),
            )
            .where(ApiRequestAudit.created_at >= since)
            .group_by(ApiRequestAudit.path)
            .order_by(func.count(ApiRequestAudit.id).desc())
            .limit(limit)
        ).all()
        return [
            {
                "path": r.path,
                "count": int(r.n),
                "avg_duration_ms": float(r.avg_duration_ms or 0),
                "errors": int(r.errors or 0),
            }
            for r in rows
        ]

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
        """Lista paginada con filtros opcionales.

        - `method`: `GET|POST|PATCH|PUT|DELETE` (case insensitive).
        - `status_class`: `2xx|3xx|4xx|5xx` (rango exacto por centena) o
          `error` (>= 400).
        - `q`: substring ILIKE sobre `path` o email del usuario.
        """
        # `list[ColumnElement[bool]]`: widening al supertype (acepta `==`,
        # `or_/and_`, etc.). Mismo patron en metrics_repository / users_repository.
        filters: list[ColumnElement[bool]] = [ApiRequestAudit.id.isnot(None)]
        if method:
            filters.append(func.upper(ApiRequestAudit.method) == method.upper())
        if status_class:
            sc = status_class.lower()
            if sc == "error":
                filters.append(ApiRequestAudit.status_code >= 400)
            elif sc in ("2xx", "3xx", "4xx", "5xx"):
                start = int(sc[0]) * 100
                filters.append(ApiRequestAudit.status_code >= start)
                filters.append(ApiRequestAudit.status_code < start + 100)
        if q:
            pattern = f"%{q.strip()}%"
            filters.append(func.coalesce(User.email, "").ilike(pattern) | ApiRequestAudit.path.ilike(pattern))

        total = (
            db.scalar(
                select(func.count())
                .select_from(ApiRequestAudit)
                .join(User, User.id == ApiRequestAudit.user_id, isouter=True)
                .where(*filters)
            )
            or 0
        )

        sort_col = self._ACTIVITY_SORT.get(sort_by, ApiRequestAudit.created_at)
        order = sort_col.asc() if sort_dir == "asc" else sort_col.desc()

        stmt = (
            select(
                ApiRequestAudit.id,
                ApiRequestAudit.created_at,
                ApiRequestAudit.method,
                ApiRequestAudit.path,
                ApiRequestAudit.status_code,
                ApiRequestAudit.duration_ms,
                User.email.label("email"),
            )
            .join(User, User.id == ApiRequestAudit.user_id, isouter=True)
            .where(*filters)
            .order_by(order, ApiRequestAudit.id.desc())
            .limit(limit)
            .offset(offset)
        )
        rows = db.execute(stmt).all()
        items = [
            {
                "id": str(r.id),
                "ts": r.created_at.isoformat() if r.created_at else None,
                "method": r.method,
                "path": r.path,
                "status": int(r.status_code),
                "duration_ms": int(r.duration_ms) if r.duration_ms is not None else None,
                "email": r.email or "(anónimo)",
            }
            for r in rows
        ]
        return {"items": items, "total": int(total)}

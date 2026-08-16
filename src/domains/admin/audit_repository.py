from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.orm import Session

from src.core.db.models import ApiRequestAudit, UserActivityEvent

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · audit (inserts de actividad + requests HTTP)
# ──────────────────────────────────────────────────────────────────────────────


class AuditRepository:
    def add_activity(
        self,
        db: Session,
        *,
        user_id: uuid.UUID | None,
        event_type: str,
        metadata_json: dict[str, Any] | None = None,
    ) -> None:
        db.add(
            UserActivityEvent(
                user_id=user_id,
                event_type=event_type,
                metadata_json=metadata_json,
            )
        )

    def add_api_request(
        self,
        db: Session,
        *,
        user_id: uuid.UUID | None,
        method: str,
        path: str,
        query_json: dict[str, Any] | None,
        body_json: dict[str, Any] | None,
        status_code: int,
        duration_ms: int | None,
        client_ip: str | None,
        request_id: str | None,
    ) -> None:
        db.add(
            ApiRequestAudit(
                user_id=user_id,
                method=method,
                path=path,
                query_json=query_json,
                body_json=body_json,
                status_code=status_code,
                duration_ms=duration_ms,
                client_ip=client_ip,
                request_id=request_id,
            )
        )

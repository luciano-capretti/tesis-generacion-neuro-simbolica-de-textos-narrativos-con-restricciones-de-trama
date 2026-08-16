"""Queries de usuarios para el panel admin: listado, drilldown, role toggle.

- `list_users()`: lista paginada con filtros + agregados de gens/evals por user.
- `user_summary()`: drilldown completo (gens, evals, activity, heatmap).
- `set_admin()`: toggle de `is_admin` con protección de super-admin y último admin.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Any, Literal

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from src.core.config import settings
from src.core.db.models import (
    ApiRequestAudit,
    HumanEvaluationRecord,
    JudgeEvaluation,
    StoryGeneration,
    User,
)

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · usuarios (listado, drilldown, toggle de rol)
# ──────────────────────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class SetAdminResult:
    kind: Literal["changed", "noop", "not_found", "last_admin", "super_admin_protected"]
    user: User | None


class AdminUsersRepository:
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
        """Lista paginada con filtros.

        - `q`: ILIKE sobre email o display_name.
        - `role`: `admin` (sólo is_admin=true) o `user` (sólo is_admin=false).
        """
        # `list[ColumnElement[bool]]`: widening al supertype para `|` y `is_`.
        filters: list[ColumnElement[bool]] = [User.deleted_at.is_(None)]
        if q:
            pattern = f"%{q.strip()}%"
            filters.append(User.email.ilike(pattern) | func.coalesce(User.display_name, "").ilike(pattern))
        if role == "admin":
            filters.append(User.is_admin.is_(True))
        elif role == "user":
            filters.append(User.is_admin.is_(False))

        gens_subq = (
            select(
                StoryGeneration.user_id.label("uid"),
                func.count(StoryGeneration.id).label("c"),
            )
            .where(StoryGeneration.deleted_at.is_(None))
            .group_by(StoryGeneration.user_id)
            .subquery()
        )
        evs_subq = (
            select(
                HumanEvaluationRecord.user_id.label("uid"),
                func.count(HumanEvaluationRecord.id).label("c"),
            )
            .where(HumanEvaluationRecord.deleted_at.is_(None))
            .group_by(HumanEvaluationRecord.user_id)
            .subquery()
        )

        total = db.scalar(select(func.count()).select_from(User).where(*filters)) or 0

        gens_col = func.coalesce(gens_subq.c.c, 0).label("gens")
        evs_col = func.coalesce(evs_subq.c.c, 0).label("evals")
        sort_map: dict[str, Any] = {
            "email": User.email,
            "joined_at": User.created_at,
            "is_admin": User.is_admin,
            "gens": gens_col,
            "evals": evs_col,
            "display_name": User.display_name,
        }
        sort_col = sort_map.get(sort_by, User.created_at)
        order = sort_col.asc() if sort_dir == "asc" else sort_col.desc()

        stmt = (
            select(
                User.id,
                User.email,
                User.display_name,
                User.is_admin,
                User.created_at,
                User.deleted_at,
                gens_col,
                evs_col,
            )
            .join(gens_subq, gens_subq.c.uid == User.id, isouter=True)
            .join(evs_subq, evs_subq.c.uid == User.id, isouter=True)
            .where(*filters)
            .order_by(order, User.id.desc())
            .limit(limit)
            .offset(offset)
        )
        rows = db.execute(stmt).all()
        items = [
            {
                "id": str(r.id),
                "email": r.email,
                "display_name": r.display_name,
                "is_admin": bool(r.is_admin),
                "joined_at": r.created_at.isoformat() if r.created_at else None,
                "gens": int(r.gens),
                "evals": int(r.evals),
            }
            for r in rows
        ]
        return {"items": items, "total": int(total)}

    def user_summary(self, db: Session, *, user_id: uuid.UUID) -> dict[str, Any] | None:
        user = db.get(User, user_id)
        if user is None or user.deleted_at is not None:
            return None

        gens = db.execute(
            select(
                StoryGeneration.id,
                StoryGeneration.run_id,
                StoryGeneration.mode_id,
                StoryGeneration.generation_model,
                StoryGeneration.source,
                StoryGeneration.created_at,
            )
            .where(
                and_(
                    StoryGeneration.user_id == user_id,
                    StoryGeneration.deleted_at.is_(None),
                )
            )
            .order_by(StoryGeneration.created_at.desc())
            .limit(10)
        ).all()

        evals = db.execute(
            select(
                HumanEvaluationRecord.id,
                HumanEvaluationRecord.run_id,
                HumanEvaluationRecord.created_at,
            )
            .where(
                and_(
                    HumanEvaluationRecord.user_id == user_id,
                    HumanEvaluationRecord.deleted_at.is_(None),
                )
            )
            .order_by(HumanEvaluationRecord.created_at.desc())
            .limit(10)
        ).all()

        activity = db.execute(
            select(
                ApiRequestAudit.id,
                ApiRequestAudit.created_at,
                ApiRequestAudit.method,
                ApiRequestAudit.path,
                ApiRequestAudit.status_code,
                ApiRequestAudit.duration_ms,
            )
            .where(ApiRequestAudit.user_id == user_id)
            .order_by(ApiRequestAudit.created_at.desc())
            .limit(20)
        ).all()

        total_gens = (
            db.scalar(
                select(func.count(StoryGeneration.id)).where(
                    and_(
                        StoryGeneration.user_id == user_id,
                        StoryGeneration.deleted_at.is_(None),
                    )
                )
            )
            or 0
        )
        total_human_evals = (
            db.scalar(
                select(func.count(HumanEvaluationRecord.id)).where(
                    and_(
                        HumanEvaluationRecord.user_id == user_id,
                        HumanEvaluationRecord.deleted_at.is_(None),
                    )
                )
            )
            or 0
        )
        total_judge_evals = (
            db.scalar(
                select(func.count(JudgeEvaluation.id))
                .select_from(JudgeEvaluation)
                .join(
                    StoryGeneration,
                    StoryGeneration.id == JudgeEvaluation.story_generation_id,
                )
                .where(
                    and_(
                        StoryGeneration.user_id == user_id,
                        JudgeEvaluation.deleted_at.is_(None),
                    )
                )
            )
            or 0
        )

        # Heatmap de actividad estilo GitHub contributions: agregamos
        # generaciones por DIA (date completa, sin hora). El frontend
        # renderiza un grid 7×52 con react-calendar-heatmap.
        # Defensivo: si la query falla por cualquier motivo, el resto
        # del summary debe seguir respondiendo.
        heatmap_rows: list[Any] = []
        try:
            day_expr = func.date(StoryGeneration.created_at)
            heatmap_rows = list(
                db.execute(
                    select(
                        day_expr.label("day"),
                        func.count(StoryGeneration.id).label("n"),
                    )
                    .where(
                        and_(
                            StoryGeneration.user_id == user_id,
                            StoryGeneration.deleted_at.is_(None),
                        )
                    )
                    .group_by(day_expr)
                    .order_by(day_expr.asc())
                ).all()
            )
        except Exception:  # noqa: BLE001 — best-effort; si falla, heatmap vacío
            heatmap_rows = []

        return {
            "user": {
                "id": str(user.id),
                "email": user.email,
                "display_name": user.display_name,
                "is_admin": bool(user.is_admin),
                "joined_at": user.created_at.isoformat() if user.created_at else None,
            },
            "counts": {
                "generations": int(total_gens),
                "human_evaluations": int(total_human_evals),
                "judge_evaluations": int(total_judge_evals),
            },
            "generations": [
                {
                    "id": str(g.id),
                    "run_id": g.run_id,
                    "mode_id": g.mode_id,
                    "model": g.generation_model,
                    "source": g.source,
                    "created_at": g.created_at.isoformat() if g.created_at else None,
                }
                for g in gens
            ],
            "evaluations": [
                {
                    "id": str(e.id),
                    "run_id": e.run_id,
                    "created_at": e.created_at.isoformat() if e.created_at else None,
                }
                for e in evals
            ],
            "recent_activity": [
                {
                    "id": str(r.id),
                    "ts": r.created_at.isoformat() if r.created_at else None,
                    "method": r.method,
                    "path": r.path,
                    "status": int(r.status_code),
                    "duration_ms": (int(r.duration_ms) if r.duration_ms is not None else None),
                }
                for r in activity
            ],
            "activity_heatmap": [
                {
                    # ISO date YYYY-MM-DD — el formato que espera react-
                    # calendar-heatmap (y JS Date para parsearlo). Postgres
                    # DATE() devuelve datetime.date.
                    "date": row.day.isoformat() if row.day else None,
                    "count": int(row.n),
                }
                for row in heatmap_rows
                if row.day is not None
            ],
        }

    def set_admin(self, db: Session, *, user_id: uuid.UUID, value: bool) -> SetAdminResult:
        # FOR UPDATE: lock de la fila target para que el chequeo de "último
        # admin" sea consistente frente a otra request concurrente que también
        # esté revocando.
        user = db.execute(select(User).where(User.id == user_id).with_for_update()).scalar_one_or_none()
        if user is None or user.deleted_at is not None:
            return SetAdminResult(kind="not_found", user=None)
        if user.is_admin == value:
            # Soltar el lock del target lo antes posible: el noop no muta
            # nada, no tiene sentido retener FOR UPDATE hasta que get_db
            # haga el rollback al cerrar la sesión.
            db.rollback()
            return SetAdminResult(kind="noop", user=user)

        if value is False:
            # Super-admins son inmutables: el rol se protege via env var
            # SUPER_ADMIN_EMAILS y no puede revocarse por nadie (ni por sí
            # mismo). Para "renunciar" hay que sacarse del env y reiniciar.
            if user.email.lower() in settings.super_admins:
                return SetAdminResult(kind="super_admin_protected", user=user)
            # Lockear las filas de otros admins vivos también, no sólo
            # contarlas: si dos requests concurrentes revocan a dos admins
            # distintos, sin este lock cada una vería al otro en su conteo
            # y ambas commitearían, dejando 0 admins (race documentada en
            # code review #28).
            other_admin_ids = (
                db.execute(
                    select(User.id)
                    .where(
                        User.is_admin.is_(True),
                        User.deleted_at.is_(None),
                        User.id != user_id,
                    )
                    .with_for_update()
                )
                .scalars()
                .all()
            )
            if not other_admin_ids:
                return SetAdminResult(kind="last_admin", user=user)

        user.is_admin = value
        db.flush()
        return SetAdminResult(kind="changed", user=user)

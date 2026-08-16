"""Modelos ORM del balanceo del evaluador público.

Dos tablas:

- `evaluator_preset_reservations`: reserva temporal (con TTL) de la terna
  `(preset_id, pair_type, generation_model)` que se asigna a un evaluador al
  entrar a la landing. Evita que requests concurrentes o un usuario ocioso
  reciban la misma config (Casos A/B1). Una reserva "abierta" —`consumed_at IS
  NULL` y `expires_at > now()`— cuenta para el balanceo; al vencer deja de
  contar (limpieza lazy por filtro, sin job dedicado). Al generar el par se
  marca `consumed_at` y se linkea `pair_id`.
- `evaluator_balance_config`: fila singleton (`id = 1`) con la distribución
  objetivo (%) por dimensión que sesga el balanceo. `NULL` en una dimensión =
  uniforme. La edita el panel de admin en caliente.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from src.core.db.base import Base
from src.core.db.enums import PairType, enum_values

# ──────────────────────────────────────────────────────────────────────────────
# MODELOS ORM · balanceo del evaluador público
# ──────────────────────────────────────────────────────────────────────────────


class EvaluatorPresetReservation(Base):
    """Reserva temporal de la terna asignada a un evaluador en la landing."""

    __tablename__ = "evaluator_preset_reservations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    preset_id: Mapped[str] = mapped_column(String(64), nullable=False)
    pair_type: Mapped[PairType] = mapped_column(
        Enum(
            PairType,
            name="pair_type",
            create_type=False,
            native_enum=True,
            values_callable=enum_values,
        ),
        nullable=False,
    )
    generation_model: Mapped[str] = mapped_column(String(120), nullable=False)
    client_fingerprint: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pair_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("story_pairs.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # Índice parcial para la query caliente de "reservas abiertas" (las que
    # todavía cuentan para el balanceo): WHERE consumed_at IS NULL.
    __table_args__ = (
        Index(
            "ix_evaluator_reservations_open",
            "expires_at",
            postgresql_where=text("consumed_at IS NULL"),
        ),
    )


class EvaluatorBalanceConfig(Base):
    """Distribución objetivo (%) por dimensión. Fila única (`id = 1`)."""

    __tablename__ = "evaluator_balance_config"

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    # `{preset_id: pct}` / `{"0v3": pct, ...}` / `{"<model>": pct, ...}`.
    # NULL = uniforme en esa dimensión.
    presets_target_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    pair_types_target_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    models_target_json: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    __table_args__ = (CheckConstraint("id = 1", name="ck_evaluator_balance_singleton"),)

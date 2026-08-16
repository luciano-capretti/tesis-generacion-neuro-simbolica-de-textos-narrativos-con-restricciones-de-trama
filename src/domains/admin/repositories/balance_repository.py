"""Repo de la config de balanceo del evaluador público.

Persiste la fila singleton `evaluator_balance_config` (`id = 1`) con la
distribución objetivo (%) por dimensión. `None` en una dimensión = uniforme.
La normalización/validación vive en la capa de schema/servicio; este repo solo
lee y hace upsert del JSON.
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.orm import Session

from src.core.db.models import EvaluatorBalanceConfig

# ──────────────────────────────────────────────────────────────────────────────
# REPOSITORY · config de balanceo (singleton)
# ──────────────────────────────────────────────────────────────────────────────

_SINGLETON_ID = 1


class BalanceConfigRepository:
    """Lectura + upsert de la fila singleton de targets del balanceador."""

    def read(self, db: Session) -> EvaluatorBalanceConfig | None:
        return db.get(EvaluatorBalanceConfig, _SINGLETON_ID)

    def get_targets(self, db: Session) -> dict[str, dict[str, Any] | None]:
        """Targets crudos por dimensión (`None` = uniforme en esa dimensión)."""
        cfg = self.read(db)
        return {
            "presets": cfg.presets_target_json if cfg else None,
            "pair_types": cfg.pair_types_target_json if cfg else None,
            "models": cfg.models_target_json if cfg else None,
        }

    def update(
        self,
        db: Session,
        *,
        presets: dict[str, Any] | None,
        pair_types: dict[str, Any] | None,
        models: dict[str, Any] | None,
        updated_by: uuid.UUID | None,
    ) -> EvaluatorBalanceConfig:
        """Upsert de la fila singleton. Crea la fila si no existe."""
        cfg = self.read(db)
        if cfg is None:
            cfg = EvaluatorBalanceConfig(id=_SINGLETON_ID)
            db.add(cfg)
        cfg.presets_target_json = presets
        cfg.pair_types_target_json = pair_types
        cfg.models_target_json = models
        cfg.updated_by = updated_by
        db.flush()
        return cfg

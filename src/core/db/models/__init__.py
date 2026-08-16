"""Modelos ORM (PostgreSQL), organizados por sub-dominio.

El package re-exporta todos los modelos para preservar los imports
históricos:

    from src.core.db.models import User, StoryGeneration, ...

Submódulos:

- `auth_models`: User, SessionToken.
- `story_models`: StoryGeneration, StoryGenerationPrompt, StoryDocument,
  StoryRevision, StoryAnnotation, LlmTextSuggestion, StoryFeatures,
  CorpusFeatures, StoryJob.
- `evaluation_models`: HumanEvaluationRecord, JudgeEvaluation.
- `pairing_models`: StoryPair, PairEvaluation (evaluator-public).
- `admin_models`: UserActivityEvent, ApiRequestAudit.

El import del package es lo que registra los modelos en `Base.metadata`,
necesario para que `alembic` los detecte. Spec en
`docs/specs/2026-05-16-backend-restructure/` (R2.3).
"""

from src.core.db.models.admin_models import ApiRequestAudit, UserActivityEvent
from src.core.db.models.auth_models import SessionToken, User
from src.core.db.models.evaluation_models import (
    HumanEvaluationDimensionScore,
    HumanEvaluationRecord,
    JudgeDimensionScore,
    JudgeEvaluation,
)
from src.core.db.models.evaluator_balance_models import (
    EvaluatorBalanceConfig,
    EvaluatorPresetReservation,
)
from src.core.db.models.pairing_models import (
    PairDimensionScore,
    PairEvaluation,
    PairSurvey,
    StoryPair,
)
from src.core.db.models.story_models import (
    CorpusFeatures,
    LlmTextSuggestion,
    StoryAnnotation,
    StoryDocument,
    StoryFeatures,
    StoryGeneration,
    StoryGenerationPrompt,
    StoryJob,
    StoryRevision,
)

__all__ = [
    "ApiRequestAudit",
    "CorpusFeatures",
    "EvaluatorBalanceConfig",
    "EvaluatorPresetReservation",
    "HumanEvaluationDimensionScore",
    "HumanEvaluationRecord",
    "JudgeDimensionScore",
    "JudgeEvaluation",
    "LlmTextSuggestion",
    "PairDimensionScore",
    "PairEvaluation",
    "PairSurvey",
    "SessionToken",
    "StoryAnnotation",
    "StoryDocument",
    "StoryFeatures",
    "StoryGeneration",
    "StoryGenerationPrompt",
    "StoryJob",
    "StoryPair",
    "StoryRevision",
    "User",
    "UserActivityEvent",
]

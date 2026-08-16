"""Endpoints públicos del evaluador: presets, generación y evaluación de pares.

Accesibles sin autenticación. La persistencia ocurre con user_id=NULL.
Los payloads de respuesta van blindados: nunca exponen el modo, el preset_id,
ids internos ni la evaluación LaaJ (para no contaminar al evaluador humano).
"""

from __future__ import annotations

import logging
import os
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from src.api.global_schemas import OkResponse
from src.api.rate_limit import get_client_ip, rate_limit_dependency
from src.core.db.session import get_db
from src.domains.evaluation.schemas import (
    PublicNextPresetResponse,
    PublicPairCreate,
    PublicPairDebug,
    PublicPairEvalIn,
    PublicPairOut,
    PublicPairSurveyIn,
    PublicPresetOut,
    PublicPresetsResponse,
    PublicStoryOut,
)
from src.domains.stories.services.story.balancing import reserve_assignment
from src.domains.stories.services.story.pairs import (
    generate_evaluator_pair,
    get_pair_public_view,
    submit_pair_evaluation,
    submit_pair_survey,
)
from src.domains.stories.services.story.presets import list_public_presets

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/public", tags=["evaluator-public"])

# ──────────────────────────────────────────────────────────────────────────────
# CONFIG · rate limits + dev mode
# ──────────────────────────────────────────────────────────────────────────────


# Limites por defecto (override por env). Aplicamos /minute y /day en cascada
# (la dependency los chequea en AND): el burst lo controla el primero, el cap diario el segundo.
# Default unico para todo el evaluador publico: 5/minuto y 20/dia. Cada endpoint
# tiene su propio bucket (scope), asi que el cap diario es independiente por flujo
# (20 generaciones, 20 evaluaciones y 20 encuestas por fingerprint y dia).
_PAIRS_RATE_MINUTE = os.getenv("EVALUATOR_PAIRS_RATE_LIMIT", "5/minute")
_PAIRS_RATE_DAY = os.getenv("EVALUATOR_PAIRS_DAILY_CAP", "20/day")
_EVAL_RATE_MINUTE = os.getenv("EVALUATOR_EVAL_RATE_LIMIT", "5/minute")
_EVAL_RATE_DAY = os.getenv("EVALUATOR_EVAL_DAILY_CAP", "20/day")
_SURVEY_RATE_MINUTE = os.getenv("EVALUATOR_SURVEY_RATE_LIMIT", "5/minute")
_SURVEY_RATE_DAY = os.getenv("EVALUATOR_SURVEY_DAILY_CAP", "20/day")
# `/presets/next` dispara en cada mount/refetch del visitante (no es una acción
# explícita), por eso el limite es mas holgado que el de /pairs: protege contra
# flood/DoS sin dar 429 en navegacion normal. Igual escribe a lo sumo 1 reserva
# por fingerprint (reuso), asi que el cap diario no necesita ser estricto.
_PRESETS_NEXT_RATE_MINUTE = os.getenv("EVALUATOR_PRESETS_NEXT_RATE_LIMIT", "30/minute")
_PRESETS_NEXT_RATE_DAY = os.getenv("EVALUATOR_PRESETS_NEXT_DAILY_CAP", "300/day")


_TRUTHY_ENV = frozenset({"1", "true", "yes", "on"})


def _is_dev_mode() -> bool:
    return (os.getenv("EVALUATOR_DEV_MODE") or "").strip().lower() in _TRUTHY_ENV


# ──────────────────────────────────────────────────────────────────────────────
# ENDPOINTS
# ──────────────────────────────────────────────────────────────────────────────


@router.get("/health")
def health() -> OkResponse:
    return OkResponse(ok=True)


@router.get("/presets")
def get_presets() -> PublicPresetsResponse:
    """Lista de presets filtrada (sin AOIs, temperatura, interleaving, genre).

    Endpoint cacheable: la lista cambia solo cuando se edita
    `interleaving_experiments.json`. El balanceo por uso vive en
    `/presets/next` para no invalidar este cache. Mantiene `next_preset_id`
    como `None` por compat con clientes antiguos que aun esperan el campo;
    el balanceo real se consulta en el endpoint dedicado."""
    return PublicPresetsResponse(
        presets=[PublicPresetOut.model_validate(p) for p in list_public_presets()],
        next_preset_id=None,
    )


@router.get(
    "/presets/next",
    dependencies=[
        Depends(rate_limit_dependency([_PRESETS_NEXT_RATE_MINUTE, _PRESETS_NEXT_RATE_DAY], scope="presets-next")),
    ],
)
def get_next_preset(request: Request, db: Session = Depends(get_db)) -> PublicNextPresetResponse:
    """Reserva (balanceada) la terna del próximo evaluador y devuelve el preset.

    Bajo un advisory lock elige preset/pair_type/modelo empujando la distribución
    hacia los targets de admin, inserta una reserva con TTL (para que requests
    concurrentes o usuarios ociosos no reciban lo mismo) y devuelve el
    `reservation_id` + el `preset_id` a precargar. Re-pedido en cada mount.

    Devuelve `{reservation_id, preset_id, next_preset_id}` (`next_preset_id ==
    preset_id`, compat). Nulls si no hay presets/pool o si la DB no responde
    (el FE cae a random local)."""
    client_fp = request.headers.get("x-client-fingerprint")
    client_fp_clean = client_fp.strip()[:512] if isinstance(client_fp, str) and client_fp.strip() else None
    try:
        reservation = reserve_assignment(db, client_fingerprint=client_fp_clean)
    except SQLAlchemyError:
        db.rollback()
        logger.exception("No se pudo reservar preset (error de DB); el FE cae a random local")
        return PublicNextPresetResponse(reservation_id=None, preset_id=None, next_preset_id=None)
    except (RuntimeError, ValueError):
        # Sin presets/pool cargados: bug de config; devolvemos nulls para no
        # romper el FE en ambientes de dev sin JSON.
        db.rollback()
        logger.exception("No se pudo reservar preset (presets/pool no cargados)")
        return PublicNextPresetResponse(reservation_id=None, preset_id=None, next_preset_id=None)
    return PublicNextPresetResponse(
        reservation_id=str(reservation.id),
        preset_id=reservation.preset_id,
        next_preset_id=reservation.preset_id,
    )


@router.post(
    "/pairs",
    dependencies=[
        Depends(rate_limit_dependency([_PAIRS_RATE_MINUTE, _PAIRS_RATE_DAY], scope="pairs")),
    ],
)
def create_pair(
    body: PublicPairCreate,
    request: Request,
    db: Session = Depends(get_db),
) -> PublicPairOut:
    if body.pair_type is not None and not _is_dev_mode():
        # Caso tipico: el FE fue buildeado con VITE_EVALUATOR_DEV=true (panel
        # dev visible) pero el operador olvido setear EVALUATOR_DEV_MODE=true
        # en el .env del backend. El user ve un toast generico; el operador
        # necesita saber concretamente que falta.
        logger.warning(
            "pair_type override recibido pero EVALUATOR_DEV_MODE no esta truthy. "
            "Probable desfase FE/BE: el FE fue buildeado con VITE_EVALUATOR_DEV=true "
            "pero falta EVALUATOR_DEV_MODE=true en el .env del backend. "
            "Agregalo y reinicia el container web."
        )
        raise HTTPException(
            status_code=400,
            detail=(
                "pair_type override no disponible. El backend no tiene EVALUATOR_DEV_MODE=true; ver logs del server."
            ),
        )
    characters_override = [c.model_dump() for c in body.characters_override] if body.characters_override else None
    client_fp = request.headers.get("x-client-fingerprint")
    client_fp_clean = client_fp.strip()[:512] if isinstance(client_fp, str) and client_fp.strip() else None
    result = generate_evaluator_pair(
        db,
        preset_id=body.preset_id,
        plot_override=body.plot_override,
        characters_override=characters_override,
        pair_type_override=body.pair_type,
        client_fingerprint=client_fp_clean,
        reservation_id=body.reservation_id,
    )
    return PublicPairOut(
        pair_id=result.pair_id,
        story_a=PublicStoryOut(text=result.story_a_text),
        story_b=PublicStoryOut(text=result.story_b_text),
        debug=(PublicPairDebug.model_validate(result.debug_info) if result.debug_info is not None else None),
    )


@router.get("/pairs/{pair_id}")
def read_pair(pair_id: uuid.UUID, db: Session = Depends(get_db)) -> PublicPairOut:
    result = get_pair_public_view(db, pair_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Par no encontrado")
    return PublicPairOut(
        pair_id=result.pair_id,
        story_a=PublicStoryOut(text=result.story_a_text),
        story_b=PublicStoryOut(text=result.story_b_text),
    )


@router.post(
    "/pairs/{pair_id}/evaluation",
    dependencies=[
        Depends(rate_limit_dependency([_EVAL_RATE_MINUTE, _EVAL_RATE_DAY], scope="eval")),
    ],
)
def submit_evaluation(
    pair_id: uuid.UUID,
    body: PublicPairEvalIn,
    request: Request,
    db: Session = Depends(get_db),
) -> OkResponse:
    client_fp = request.headers.get("x-client-fingerprint")
    submit_pair_evaluation(
        db,
        pair_id=pair_id,
        scores_a=body.scores_a.model_dump(),
        scores_b=body.scores_b.model_dump(),
        client_fingerprint=client_fp,
        client_ip=get_client_ip(request),
        timing=body.timing.model_dump() if body.timing else None,
    )
    return OkResponse(ok=True)


@router.post(
    "/pairs/{pair_id}/survey",
    dependencies=[
        Depends(rate_limit_dependency([_SURVEY_RATE_MINUTE, _SURVEY_RATE_DAY], scope="survey")),
    ],
)
def submit_survey(
    pair_id: uuid.UUID,
    body: PublicPairSurveyIn,
    request: Request,
    db: Session = Depends(get_db),
) -> OkResponse:
    """Encuesta post-evaluación: 3 respuestas de texto, todas opcionales.

    Guardado independiente del submit de scores; se cuelga de la
    `PairEvaluation` del par (404 si no fue evaluado antes)."""
    client_fp = request.headers.get("x-client-fingerprint")
    submit_pair_survey(
        db,
        pair_id=pair_id,
        answers=body.model_dump(exclude_none=True),
        client_fingerprint=client_fp,
    )
    return OkResponse(ok=True)

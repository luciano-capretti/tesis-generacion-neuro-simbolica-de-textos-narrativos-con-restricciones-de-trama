"""Generación de pares cross-modo (0v3 | 0v4 | 3v4) para el flow evaluator-public.

Persiste 2 filas en `story_generations` (user_id=NULL, source='evaluator_public')
+ 1 fila en `story_pairs`. El modelo generador se sortea 50/50 por par entre los
dos del pool (`settings.evaluator_public_model_pool`); el mismo modelo genera
ambos cuentos para que la comparación cross-modo sólo varíe el modo.

El juez LaaJ y la extracción de features NO corren acá: se corren a posteriori
sobre los cuentos guardados (con distintos modelos y las veces que haga falta),
para no congelar una evaluación en tiempo de generación. El código del juez y de
features vive en sus módulos y lo sigue usando el flujo de requerimiento.
"""

from __future__ import annotations

import logging
import random
import time
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from src.core.config import settings
from src.core.db.enums import JudgeDimension, PairType, StorySource
from src.core.db.models import PairEvaluation, PairSurvey, StoryPair
from src.core.errors import LLMQuotaExceededError, LLMTimeoutError
from src.domains.stories.repositories.pair_evaluation_repository import (
    PairEvaluationsRepository,
)
from src.domains.stories.repositories.story_repository import StoryRepository
from src.domains.stories.services.story.balancing import (
    claim_reservation,
    link_reservation_pair,
)
from src.domains.stories.services.story.helpers import (
    build_run_id,
    extract_token_info,
    pop_generation_artifacts,
    safe_json_dict,
)
from src.domains.stories.services.story.normalization import coerce_mode4_attrs, normalize_characters
from src.domains.stories.services.story.presets import get_preset_by_id, pick_balanced_preset
from src.llm import get_models
from src.llm.base import completion_to_wire_dict, heuristic_truncated
from src.story_engine.aois.schemas import (
    CharacterDescriptionSchema,
    CharacterWithAttributesSchema,
)
from src.story_engine.modes.modes import generate_story_with_llm_completion
from src.story_engine.schemas import StoryRequest

# ──────────────────────────────────────────────────────────────────────────────
# SERVICE · pares cross-modo (evaluator-public)
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)

AVAILABLE_MODELS = get_models()

PAIR_TYPES: tuple[str, ...] = tuple(p.value for p in PairType)
EVALUATOR_PUBLIC_SOURCE = StorySource.EVALUATOR_PUBLIC.value

# Presupuesto de tokens de salida de la generación. Generoso (12000) a propósito:
# los modelos con "thinking"/reasoning (p. ej. gemini-3.5-flash) gastan parte del
# presupuesto de salida pensando ANTES de escribir, así que un techo bajo dejaba
# el cuento diminuto y cortado por MAX_TOKENS. En prod se observó thinking de
# ~7700 tokens que con el techo de 8000 dejaba solo ~300 para el cuento (se cortaba
# a la mitad); con 12000 quedan ~4000+ garantizados para escribir aun pensando
# fuerte. El cap es un techo, no un gasto: los modelos sin thinking (gpt-5.4-mini)
# igual paran solos al terminar (finish_reason=stop), no se fuerzan textos largos.
EVALUATOR_PUBLIC_DEFAULT_MAX_COMPLETION_TOKENS = 12000


def _pick_pair_model() -> str:
    """Sortea 50/50 el modelo generador del par entre los dos del pool.

    El mismo modelo se usa para los dos cuentos del par (la comparación
    cross-modo sólo debe variar el modo, no el modelo)."""
    chosen = random.choice(settings.evaluator_public_model_pool)
    if chosen not in AVAILABLE_MODELS:
        raise HTTPException(
            status_code=500,
            detail=f"Modelo del pool evaluator-public no habilitado en el catalogo: {chosen}",
        )
    return chosen


def _finish_reason_truncated(stop_reason: str | None) -> bool:
    """True si la API corto antes de STOP natural (truncado tecnico)."""
    r = str(stop_reason or "").upper()
    if not r:
        return False
    return "LENGTH" in r or ("MAX" in r and "TOKEN" in r) or "MAX_OUTPUT" in r


def _build_request_for_pair_mode(
    *,
    mode_id: str,
    preset: dict[str, Any],
    plot_override: str | None,
    characters_override: list[dict[str, Any]] | None,
) -> StoryRequest:
    """Construye un StoryRequest para un modo del par a partir del preset.

    - Mode 0: plot + (characters mergeados al texto, porque mode 0 no acepta
      characters estructurados). El merge corre server-side para que el cliente
      no necesite saber qué modo le va a tocar.
    - Mode 3: plot + character_descriptions; AOIs/interleaving/temperatura del preset.
    - Mode 4: plot + character_attributes (usa attrs del preset si los hay,
      defaults si faltan); idem hidden params.

    `interleaving_strategy` y `temperature` salen siempre del preset (no se
    hardcodean) para que cada experimento corra con sus parámetros propios.
    """
    plot = (plot_override or preset.get("plot") or "").strip()
    if not plot:
        raise HTTPException(status_code=400, detail="La trama no puede estar vacía.")

    preset_characters = normalize_characters(preset.get("characters"))
    preset_names: list[str] = [p["name"] for p in preset_characters]

    # `temperature` y `max_tokens` van en `base` (no en el branch de modes 3/4)
    # para que los 3 modos del par compartan el mismo seteo del preset y los
    # experimentos sean comparables — incluyendo mode 0, que antes caia al
    # fallback hardcoded del story_engine y dejaba `temperature` en NULL en DB.
    base: dict[str, Any] = {
        "plot": plot,
        "genre": preset.get("genre"),
        "arc": preset.get("arc"),
        "mode": mode_id,
        "source": EVALUATOR_PUBLIC_SOURCE,
        "temperature": preset.get("temperature"),
        "max_tokens": preset.get("max_tokens"),
    }

    if mode_id == "0":
        # Mode 0 no acepta characters estructurados: mergeamos nombre+descripción
        # al final de la trama para preservar el contexto compartido del preset
        # cuando este lado del par toca mode 0.
        characters_for_merge: list[dict[str, Any]] = (
            list(characters_override) if characters_override else preset_characters
        )
        merge_lines: list[str] = []
        for c in characters_for_merge:
            name = str(c.get("name", "")).strip()
            if not name:
                continue
            desc = str(c.get("description") or "").strip()
            merge_lines.append(f"- {name}: {desc}" if desc else f"- {name}")
        if merge_lines:
            base["plot"] = f"{base['plot'].rstrip()}\n\nPersonajes:\n" + "\n".join(merge_lines)
        return StoryRequest(**base)

    # Modes 3/4 requieren AOIs. Como el pair_type es aleatorio, CUALQUIER preset
    # puede caer en este lado y debe tener AOIs cargados.
    preset_aois = list(preset.get("interleaving_aois") or [])
    if not preset_aois:
        raise HTTPException(
            status_code=500,
            detail=(
                f"Preset '{preset.get('id')}' no tiene `interleaving_aois` configurados y no puede "
                f"generar mode {mode_id}. Cargá AOIs en interleaving_experiments.json."
            ),
        )

    base.update(
        {
            "interleaving_aois": preset_aois,
            "interleaving_strategy": preset.get("interleaving_strategy") or "sequential",
            "generation_method": "aoi_directo",
        }
    )

    if mode_id == "3":
        if characters_override:
            char_descs_mode3: list[CharacterDescriptionSchema] = [
                CharacterDescriptionSchema(
                    name=str(c.get("name", "")).strip(),
                    description=str(c.get("description", "") or ""),
                    gender=c.get("gender"),
                )
                for c in characters_override
                if str(c.get("name", "")).strip()
            ]
        else:
            char_descs_mode3 = [
                CharacterDescriptionSchema(name=p["name"], description=p["description"]) for p in preset_characters
            ]
        base["characters"] = [d.name for d in char_descs_mode3] or preset_names
        base["character_descriptions"] = char_descs_mode3 or None
        return StoryRequest(**base)

    if mode_id == "4":
        if characters_override:
            attrs_list = [
                CharacterWithAttributesSchema(
                    name=str(c.get("name", "")).strip(),
                    attributes=coerce_mode4_attrs(c.get("attrs") or c.get("attributes")),
                    description=str(c.get("description") or "") or None,
                    gender=c.get("gender"),
                )
                for c in characters_override
                if str(c.get("name", "")).strip()
            ]
        else:
            attrs_list = [
                CharacterWithAttributesSchema(
                    name=p["name"],
                    attributes=coerce_mode4_attrs(p.get("attributes")),
                    description=p["description"] or None,
                )
                for p in preset_characters
            ]
        base["characters"] = [a.name for a in attrs_list] or preset_names
        base["character_attributes"] = attrs_list or None
        return StoryRequest(**base)

    raise HTTPException(status_code=400, detail=f"Modo no soportado para par: {mode_id}")


def _modes_for_pair_type(pair_type: str) -> tuple[str, str]:
    """Devuelve (mode_a, mode_b) shuffled para no sesgar la posicion."""
    if pair_type == PairType.ZERO_VS_THREE.value:
        modes = ["0", "3"]
    elif pair_type == PairType.ZERO_VS_FOUR.value:
        modes = ["0", "4"]
    elif pair_type == PairType.THREE_VS_FOUR.value:
        modes = ["3", "4"]
    else:
        raise HTTPException(status_code=400, detail=f"pair_type inválido: {pair_type}")
    random.shuffle(modes)
    return modes[0], modes[1]


class EvaluatorPairResult:
    """Resultado de generar un par. Inmutable, blindado para el cliente.

    `debug_info` se llena unicamente cuando el caller pidio override del
    pair_type (modo dev): expone mode/aois/interleaving/temperature/attributes
    por lado para inspeccion en el frontend dev. Permanece None en el flujo
    publico real para no contaminar al evaluador humano.
    """

    __slots__ = ("pair_id", "story_a_text", "story_b_text", "debug_info")

    def __init__(
        self,
        pair_id: uuid.UUID,
        story_a_text: str,
        story_b_text: str,
        debug_info: dict[str, Any] | None = None,
    ) -> None:
        self.pair_id = pair_id
        self.story_a_text = story_a_text
        self.story_b_text = story_b_text
        self.debug_info = debug_info


def _extract_side_debug(request: StoryRequest, mode_id: str) -> dict[str, Any]:
    """Captura los parametros efectivos de un lado del par para debug del dev.
    Se construye desde el StoryRequest ya armado para no duplicar logica."""
    char_attrs = None
    if request.character_attributes:
        char_attrs = [
            {
                "name": c.name,
                "description": c.description,
                **c.attributes.model_dump(),
            }
            for c in request.character_attributes
        ]
    char_descs = None
    if request.character_descriptions:
        char_descs = [{"name": c.name, "description": c.description} for c in request.character_descriptions]
    return {
        "mode": mode_id,
        "plot_effective": request.plot,
        "genre": request.genre,
        "arc": request.arc,
        "interleaving_aois": list(request.interleaving_aois or []),
        "interleaving_strategy": request.interleaving_strategy,
        "temperature": request.temperature,
        "character_descriptions": char_descs,
        "character_attributes": char_attrs,
    }


def _generate_one(
    *,
    request: StoryRequest,
    mode_id: str,
    model: str,
    run_id_suffix: str | None = None,
) -> dict[str, Any]:
    """Genera un cuento con `model`. NO persiste (eso lo hace el caller dentro de
    la sesion principal) y NO corre juez ni features (se corren a posteriori).
    Devuelve {run_id, story_text, plot_schema, latency_generation_ms,
    generation_model, llm_generation}.
    `run_id_suffix` se appenda para evitar colisiones cuando dos cuentos del
    mismo par usan la misma plot (UNIQUE(run_id) en DB).
    """
    if model not in AVAILABLE_MODELS:
        raise HTTPException(status_code=400, detail=f"Modelo no habilitado: {model}")

    run_id = build_run_id(request.story_title, request.plot, suffix=run_id_suffix)

    t0 = time.perf_counter()
    base_req = request.model_copy(update={"mode": mode_id, "model": model})
    mt = base_req.max_tokens if base_req.max_tokens is not None else EVALUATOR_PUBLIC_DEFAULT_MAX_COMPLETION_TOKENS
    req_gen = base_req.model_copy(update={"max_tokens": mt})

    capture: dict[str, Any] = {}
    generated = generate_story_with_llm_completion(
        req_gen,
        mode_id=mode_id,
        llm_completion_out=capture,
    )
    plot_schema: Any = None
    if isinstance(generated, tuple):
        story_text, plot_schema = generated
    else:
        story_text = generated

    # Una sola generación: con el presupuesto holgado (12000) el truncado real es
    # raro, y reintentar con el mismo presupuesto no mejoraría el resultado. Si
    # igual se trunca, lo dejamos registrado (warning) y se sirve lo generado.
    if _finish_reason_truncated(capture.get("finish_reason")) or heuristic_truncated(
        capture.get("finish_reason"), story_text or ""
    ):
        logger.warning(
            "evaluator_public generation may be truncated (mode=%s, run_suffix=%s, finish_reason=%s)",
            mode_id,
            run_id_suffix,
            capture.get("finish_reason"),
        )

    latency_gen_ms = int((time.perf_counter() - t0) * 1000)
    # Sacar el prompt ensamblado + respuesta cruda ANTES de armar el wire dict,
    # para que vayan a la tabla satélite y no a `llm_response_json`.
    artifacts = pop_generation_artifacts(capture)
    completion_bundle = completion_to_wire_dict(capture)
    completion_bundle["max_completion_tokens_requested"] = mt

    return {
        "run_id": run_id,
        "story_text": story_text,
        "plot_schema": plot_schema,
        "latency_generation_ms": latency_gen_ms,
        "generation_model": model,
        "llm_generation": completion_bundle,
        "generation_artifacts": artifacts,
        "generation_method": req_gen.generation_method,
        "interleaving_strategy": req_gen.interleaving_strategy,
    }


def generate_evaluator_pair(
    db: Session,
    *,
    preset_id: str | None,
    plot_override: str | None,
    characters_override: list[dict[str, Any]] | None,
    pair_type_override: str | None = None,
    client_fingerprint: str | None = None,
    reservation_id: str | None = None,
) -> EvaluatorPairResult:
    """Genera un par de cuentos cross-modo (0v3 | 0v4 | 3v4) en paralelo.

    Persiste 2 filas en `story_generations` (user_id=NULL,
    source='evaluator_public') + 1 fila en `story_pairs`. El modelo generador se
    sortea 50/50 por par; el mismo modelo genera ambos cuentos. NO corre juez ni
    features (se corren a posteriori sobre los cuentos guardados).

    Devuelve un resultado blindado (sin modo ni preset). Si el caller pidio
    `pair_type_override`, se devuelve ademas `debug_info` con los parametros
    efectivos de cada lado para inspeccion en el modo dev del frontend.
    """
    # Reserva sorteada en la landing (`/presets/next`). La consumimos atómicamente
    # acá (un solo UPDATE condicional): si sigue abierta, fija la terna
    # (preset/pair_type/modelo) y queda reclamada; si está vencida/consumida/ausente
    # caemos al sorteo on-the-fly (compat con clientes viejos o dev). Reclamarla
    # antes de generar evita que un doble-submit del mismo `reservation_id` genere
    # dos pares. Un override explícito (preset_id del body, pair_type dev) gana.
    reservation = claim_reservation(db, reservation_id) if reservation_id else None

    # Resolver preset. Sin preset_id explícito usamos el de la reserva; si no hay
    # reserva, uno balanceado por uso historico para repartir parejo el trafico.
    if preset_id:
        preset = get_preset_by_id(preset_id)
    elif reservation is not None:
        preset = get_preset_by_id(reservation.preset_id)
    else:
        preset = pick_balanced_preset(db)

    if pair_type_override is not None:
        if pair_type_override not in PAIR_TYPES:
            raise HTTPException(
                status_code=400,
                detail=f"pair_type inválido: {pair_type_override}",
            )
        pair_type = pair_type_override
    elif reservation is not None:
        pair_type = str(reservation.pair_type)
    else:
        pair_type = random.choice(PAIR_TYPES)
    mode_a, mode_b = _modes_for_pair_type(pair_type)

    # Modelo: el reservado si la reserva está abierta y el modelo sigue habilitado
    # en el catálogo; si no, sorteo 50/50. Uno solo para todo el par.
    if reservation is not None and reservation.generation_model in AVAILABLE_MODELS:
        chosen_model = reservation.generation_model
    else:
        chosen_model = _pick_pair_model()

    # Construir los 2 StoryRequest a partir del preset
    req_a = _build_request_for_pair_mode(
        mode_id=mode_a,
        preset=preset,
        plot_override=plot_override,
        characters_override=characters_override,
    )
    req_b = _build_request_for_pair_mode(
        mode_id=mode_b,
        preset=preset,
        plot_override=plot_override,
        characters_override=characters_override,
    )

    # Suffix unico por side para evitar UNIQUE(run_id) cuando ambos cuentos
    # comparten la misma plot (caso normal del par).
    pair_token = uuid.uuid4().hex[:8]

    # Generar ambos cuentos en paralelo (2 workers) con el mismo modelo sorteado.
    try:
        with ThreadPoolExecutor(max_workers=2) as executor:
            fut_a = executor.submit(
                _generate_one,
                request=req_a,
                mode_id=mode_a,
                model=chosen_model,
                run_id_suffix=f"a-m{mode_a}-{pair_token}",
            )
            fut_b = executor.submit(
                _generate_one,
                request=req_b,
                mode_id=mode_b,
                model=chosen_model,
                run_id_suffix=f"b-m{mode_b}-{pair_token}",
            )
            # Esperar A primero; si falla, cancelar B para no quemar tokens
            # LLM en una rama que vamos a descartar igual. Idem al reves. La
            # cancelacion es best-effort: si B ya empezo a correr no se
            # interrumpe (concurrent.futures no soporta interrupcion real).
            try:
                result_a = fut_a.result()
            except BaseException:
                fut_b.cancel()
                raise
            try:
                result_b = fut_b.result()
            except BaseException:
                fut_a.cancel()
                raise
    except LLMQuotaExceededError as quota_err:
        raise HTTPException(status_code=429, detail=str(quota_err)) from quota_err
    except LLMTimeoutError as timeout_err:
        logger.warning("Timeout LLM en pair evaluator-public: %s", timeout_err.message)
        raise HTTPException(status_code=timeout_err.status_code, detail=timeout_err.message) from timeout_err
    except HTTPException:
        raise
    except Exception as err:
        logger.exception("Error generando par evaluator-public: %s\n%s", err, traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"No se pudo generar el par: {err}") from err

    # Persistir las 2 generaciones + el par en la misma transaccion.
    stories_repo = StoryRepository()
    response_a = safe_json_dict(
        {
            "story": result_a["story_text"],
            "mode": mode_a,
            "model": result_a["generation_model"],
            "plot_schema": result_a["plot_schema"],
            "latency_generation_ms": result_a["latency_generation_ms"],
            "llm_generation": result_a["llm_generation"],
        }
    )
    response_b = safe_json_dict(
        {
            "story": result_b["story_text"],
            "mode": mode_b,
            "model": result_b["generation_model"],
            "plot_schema": result_b["plot_schema"],
            "latency_generation_ms": result_b["latency_generation_ms"],
            "llm_generation": result_b["llm_generation"],
        }
    )
    try:
        gen_a = stories_repo.add_generation(
            db,
            user_id=None,  # público, anónimo
            run_id=result_a["run_id"],
            request_json=safe_json_dict(req_a.model_dump(mode="json")),
            llm_response_json=response_a,
            story_text=result_a["story_text"],
            plot_schema_json=safe_json_dict(result_a["plot_schema"]) if result_a["plot_schema"] is not None else None,
            mode_id=mode_a,
            generation_model=result_a["generation_model"],
            source=EVALUATOR_PUBLIC_SOURCE,
            temperature=req_a.temperature,
            **extract_token_info(response_a),
        )
        gen_b = stories_repo.add_generation(
            db,
            user_id=None,
            run_id=result_b["run_id"],
            request_json=safe_json_dict(req_b.model_dump(mode="json")),
            llm_response_json=response_b,
            story_text=result_b["story_text"],
            plot_schema_json=safe_json_dict(result_b["plot_schema"]) if result_b["plot_schema"] is not None else None,
            mode_id=mode_b,
            generation_model=result_b["generation_model"],
            source=EVALUATOR_PUBLIC_SOURCE,
            temperature=req_b.temperature,
            **extract_token_info(response_b),
        )

        # Prompt ensamblado + respuesta cruda del LLM por lado → tabla satélite
        # `story_generation_prompts` (1:1 con cada generación recién creada).
        for gen_row, result in ((gen_a, result_a), (gen_b, result_b)):
            artifacts = result.get("generation_artifacts")
            if not artifacts:
                continue
            raw = artifacts.get("llm_raw_response")
            stories_repo.add_generation_prompt(
                db,
                story_generation_id=gen_row.id,
                system_prompt=artifacts.get("system_prompt"),
                user_prompt=artifacts.get("user_prompt"),
                generation_method=result.get("generation_method"),
                interleaving_strategy=result.get("interleaving_strategy"),
                llm_raw_response_json=safe_json_dict(raw) if raw is not None else None,
            )

        # El juez (LaaJ) y las features NO se corren acá: se corren a posteriori
        # sobre estos `story_generations` ya guardados.

        _fp = (client_fingerprint or "").strip()[:512] or None

        # PR-NORM2 (migration 0036): payload_overrides split en escalar
        # `plot_override` + JSONB `characters_override_json`. Persistimos cada
        # uno por separado (mantienen NULL si no aplica).
        chars_override_json: list[dict[str, Any]] | None = None
        if characters_override:
            safe_chars = safe_json_dict({"items": characters_override})
            raw_items = safe_chars.get("items") if isinstance(safe_chars, dict) else None
            if isinstance(raw_items, list):
                chars_override_json = [it for it in raw_items if isinstance(it, dict)] or None
        pair = StoryPair(
            preset_id=preset.get("id") or "unknown",
            pair_type=pair_type,
            story_a_id=gen_a.id,
            story_b_id=gen_b.id,
            a_mode=mode_a,
            b_mode=mode_b,
            generation_model=chosen_model,
            plot_override=plot_override or None,
            characters_override_json=chars_override_json,
            client_fingerprint=_fp,
            is_evaluated=False,
        )
        db.add(pair)
        db.flush()
        # La reserva ya fue consumida (claim) antes de generar; acá solo la
        # linkeamos al par en la misma transacción.
        if reservation is not None:
            link_reservation_pair(db, reservation.id, pair.id)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    debug_info: dict[str, Any] | None = None
    if pair_type_override is not None:
        debug_info = {
            "pair_type": pair_type,
            "preset_id": preset.get("id"),
            "sides": {
                "a": _extract_side_debug(req_a, mode_a),
                "b": _extract_side_debug(req_b, mode_b),
            },
        }

    return EvaluatorPairResult(
        pair_id=pair.id,
        story_a_text=result_a["story_text"],
        story_b_text=result_b["story_text"],
        debug_info=debug_info,
    )


def get_pair_public_view(db: Session, pair_id: uuid.UUID) -> EvaluatorPairResult | None:
    """Vista publica de un par existente (sin modos ni metadatos)."""
    from sqlalchemy import select

    from src.core.db.models import StoryGeneration

    pair: StoryPair | None = db.scalar(select(StoryPair).where(StoryPair.id == pair_id))
    if pair is None:
        return None
    gen_a: StoryGeneration | None = db.scalar(select(StoryGeneration).where(StoryGeneration.id == pair.story_a_id))
    gen_b: StoryGeneration | None = db.scalar(select(StoryGeneration).where(StoryGeneration.id == pair.story_b_id))
    if gen_a is None or gen_b is None:
        return None
    return EvaluatorPairResult(
        pair_id=pair.id,
        story_a_text=gen_a.story_text or "",
        story_b_text=gen_b.story_text or "",
    )


def submit_pair_evaluation(
    db: Session,
    *,
    pair_id: uuid.UUID,
    scores_a: dict[str, int],
    scores_b: dict[str, int],
    client_fingerprint: str | None = None,
    client_ip: str | None = None,
    timing: dict[str, Any] | None = None,
) -> PairEvaluation:
    """Guarda la evaluacion humana del par. UNIQUE(pair_id) → 409 si ya existe.

    `client_ip` (server-side) y `timing` (4 timestamps client-reported de las
    pantallas de config y lectura+evaluación) son telemetría best-effort: se
    guardan crudos en la misma fila; si faltan, quedan NULL y no afectan el guardado
    de scores."""
    from sqlalchemy import select

    pair = db.scalar(select(StoryPair).where(StoryPair.id == pair_id))
    if pair is None:
        raise HTTPException(status_code=404, detail="Par no encontrado")

    existing = db.scalar(select(PairEvaluation).where(PairEvaluation.pair_id == pair_id))
    if existing is not None:
        raise HTTPException(status_code=409, detail="Este par ya fue evaluado")

    _fp_eval = (client_fingerprint or "").strip()[:512] or None
    _timing = timing or {}

    row = PairEvaluation(
        pair_id=pair_id,
        client_fingerprint=_fp_eval,
        client_ip=client_ip,
        time_init_config=_timing.get("time_init_config"),
        time_finish_config=_timing.get("time_finish_config"),
        time_init_readevaluate=_timing.get("time_init_readevaluate"),
        time_finish_readevaluate=_timing.get("time_finish_readevaluate"),
    )
    pair.is_evaluated = True
    db.add(row)
    try:
        db.flush()
    except IntegrityError as err:
        db.rollback()
        raise HTTPException(status_code=409, detail="Este par ya fue evaluado") from err

    # Normalizacion (PR-NORM1): replicar scores en pair_dimension_scores
    # (10 filas: 5 dims x 2 sides). Las cols JSONB scores_a/scores_b se
    # dropean en migration 0028 cuando esto este integrado en todos los
    # callers + tests.
    PairEvaluationsRepository().upsert_dimension_scores(
        db,
        pair_evaluation_id=row.id,
        scores_a={JudgeDimension(k): v for k, v in scores_a.items()},
        scores_b={JudgeDimension(k): v for k, v in scores_b.items()},
    )
    db.commit()
    return row


# Versión del set de preguntas de la encuesta post-evaluación. Bumpear si se
# cambian/renumeran las preguntas, para poder segmentar el análisis por versión.
# Sigue en 1: la app no está en producción, así que el cambio de preguntas
# (q1..q5 → liked/disliked/comments) no necesita una versión nueva todavía.
SURVEY_VERSION = 1


def submit_pair_survey(
    db: Session,
    *,
    pair_id: uuid.UUID,
    answers: dict[str, str],
    client_fingerprint: str | None = None,
) -> None:
    """Guarda/reemplaza la encuesta de la evaluación del par (1 fila, columnas
    nombradas `liked`/`disliked`/`comments`).

    Reemplazo total e idempotente: las claves ausentes o vacías quedan en NULL.
    Si las tres quedan vacías no se guarda fila (y se borra la previa si existía).
    `client_fingerprint` no se persiste (la huella vive en la `PairEvaluation`);
    se acepta por simetría con el endpoint.
    """
    from sqlalchemy import select

    ev = db.scalar(select(PairEvaluation).where(PairEvaluation.pair_id == pair_id))
    if ev is None:
        raise HTTPException(status_code=404, detail="Evaluación no encontrada")

    def _clean(key: str) -> str | None:
        text = (answers.get(key) or "").strip()
        return text[:4000] if text else None

    liked, disliked, comments = _clean("liked"), _clean("disliked"), _clean("comments")

    existing = db.get(PairSurvey, ev.id)
    if liked is None and disliked is None and comments is None:
        if existing is not None:
            db.delete(existing)
            db.commit()
        return

    if existing is None:
        db.add(
            PairSurvey(
                pair_evaluation_id=ev.id,
                liked=liked,
                disliked=disliked,
                comments=comments,
                survey_version=SURVEY_VERSION,
            )
        )
    else:
        existing.liked = liked
        existing.disliked = disliked
        existing.comments = comments
        existing.survey_version = SURVEY_VERSION
    db.commit()

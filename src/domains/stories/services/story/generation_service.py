"""Generación de cuentos para usuarios autenticados (flow `/api/story`).

Contiene la clase `StoryGenerationService` que orquesta:

- Resolución de modo + modelo de generación y modelo del juez.
- Generación single-candidate (modos 0/1/2) o multi-candidate con ranking
  (cuando el caller pide `num_candidates > 1`).
- Comparación de 5 estrategias de interleaving (modos 3/4) vía
  `generate_interleaving_comparison`.
- Persistencia en DB (`StoryGeneration`, `StoryDocument`, revisión inicial,
  `StoryFeatures`, `JudgeEvaluation`).
- LaaJ (LLM-as-a-Judge) en los 5 modos.

El flow del evaluator-public (pares cross-modo) vive en `pairs.py`.
"""

from __future__ import annotations

import logging
import time
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import UTC, datetime
from typing import Any

import openai
from fastapi import HTTPException
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from src.core.config import settings
from src.core.db.enums import StorySource
from src.core.errors import LLMQuotaExceededError, LLMTimeoutError
from src.core.schemas.jsonb import FeaturesPayload, JudgeEvaluationPayload
from src.domains.admin.audit_repository import AuditRepository
from src.domains.evaluation import evaluate_generated_story_dimensions, rank_candidates
from src.domains.evaluation.repositories.judge_evaluations_repository import (
    JudgeEvaluationsRepository,
)
from src.domains.stories.repositories.story_features_repository import (
    StoryFeaturesRepository,
)
from src.domains.stories.repositories.story_repository import StoryRepository
from src.domains.stories.services.story.db_payloads import build_db_payloads
from src.domains.stories.services.story.experiments_data import get_experiments
from src.domains.stories.services.story.helpers import (
    COMPARISON_PAYLOAD_SCHEMA_VERSION,
    build_display_title,
    build_run_id,
    comparison_candidate_payload,
    editor_json_from_plain,
    extract_token_info,
    pop_generation_artifacts,
    provider_for_model,
    safe_json_dict,
)
from src.llm import get_client, get_models
from src.llm.models import DEFAULT_JUDGE_MODEL
from src.story_engine.modes.modes import (
    generate_story_candidates,
    generate_story_with_llm_completion,
)
from src.story_engine.schemas import StoryRequest

# ──────────────────────────────────────────────────────────────────────────────
# SERVICE · generación de cuentos (flow /api/story)
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)

AVAILABLE_MODELS = get_models()
DEFAULT_MODEL = AVAILABLE_MODELS[0]
INTERLEAVING_COMPARISON_STRATEGIES = (
    "sequential",
    "round_robin",
    "weighted_round_robin",
    "random",
    "llm",
)
# Modos que disparan la comparación interna de las 5 estrategias de
# interleaving y persisten en `story_generations.comparison_payload`.
COMPARISON_MODES = frozenset({"3", "4"})

# Claves del response público que ya viven en `comparison_payload`; se quitan
# antes de persistir `llm_response_json` para no triplicar el blob de
# candidatos en DB (queda en `comparison_payload` y, indirectamente, en
# `judge_evaluations.payload_json`).
_COMPARISON_RESPONSE_KEYS_TO_STRIP = (
    "candidates",
    "rankings",
    "selected_stories_by_policy",
    "winner_metadata_by_policy",
    "weighted_policy_weights_normalized",
    "selection_policies",
)


class StoryGenerationService:
    def __init__(self) -> None:
        self._stories = StoryRepository()
        self._audit = AuditRepository()
        self._features = StoryFeaturesRepository()
        self._judge_evals = JudgeEvaluationsRepository()

    def resolve_model(self, model_name: str | None) -> str:
        if model_name:
            if model_name not in AVAILABLE_MODELS:
                raise HTTPException(status_code=400, detail=f"Modelo no habilitado: {model_name}")
            return model_name
        return DEFAULT_MODEL

    def resolve_judge_model(self, judge_model_name: str | None) -> str:
        """Valida y resuelve el modelo evaluador. El default sale del catálogo
        central; el envvar `JUDGE_MODEL` se respeta como fallback global para
        mantener compat con scripts/CLI viejos."""
        if judge_model_name:
            if judge_model_name not in AVAILABLE_MODELS:
                raise HTTPException(
                    status_code=400,
                    detail=f"Modelo evaluador no habilitado: {judge_model_name}",
                )
            return judge_model_name
        env_default = settings.judge_model
        if env_default and env_default in AVAILABLE_MODELS:
            return env_default
        return DEFAULT_JUDGE_MODEL

    def resolve_mode(self, mode_name: str | None, modes: list[dict[str, Any]]) -> dict[str, Any]:
        default_mode = modes[0]["id"]
        mode_id = mode_name or default_mode
        for mode in modes:
            if mode["id"] == mode_id:
                return mode
        raise HTTPException(status_code=400, detail=f"Modo de creación desconocido: {mode_id}")

    def _persist_generation_prompt(
        self,
        db: Session,
        *,
        story_generation_id: uuid.UUID,
        artifacts: dict[str, Any] | None,
        generation_method: str | None,
        interleaving_strategy: str | None,
    ) -> None:
        """Persiste el satélite `story_generation_prompts` (prompt ensamblado +
        respuesta cruda) si hay artefactos. No-op si `artifacts` es None (p. ej.
        modo 2 o paths que no pasan por el builder estándar)."""
        if not artifacts:
            return
        raw = artifacts.get("llm_raw_response")
        planning_raw = artifacts.get("planning_llm_raw_response")
        self._stories.add_generation_prompt(
            db,
            story_generation_id=story_generation_id,
            system_prompt=artifacts.get("system_prompt"),
            user_prompt=artifacts.get("user_prompt"),
            generation_method=generation_method,
            interleaving_strategy=interleaving_strategy,
            llm_raw_response_json=safe_json_dict(raw) if raw is not None else None,
            planning_system_prompt=artifacts.get("planning_system_prompt"),
            planning_user_prompt=artifacts.get("planning_user_prompt"),
            planning_llm_raw_response_json=safe_json_dict(planning_raw) if planning_raw is not None else None,
        )

    def generate(
        self,
        db: Session,
        user_id: uuid.UUID,
        request: StoryRequest,
        *,
        modes: list[dict[str, Any]],
        judge_model: str,
    ) -> dict[str, Any]:
        mode = self.resolve_mode(request.mode, modes)
        model = self.resolve_model(request.model)
        judge_model = self.resolve_judge_model(judge_model)
        mode_id = mode["id"]

        if mode_id in ("3", "4"):
            gen_provider = provider_for_model(model)
            judge_provider = provider_for_model(judge_model)
            if gen_provider and judge_provider and gen_provider == judge_provider:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        "Los modos 3 y 4 requieren proveedores distintos para generador y "
                        "evaluador (evita el sesgo del mismo modelo). Elegí, por ejemplo, "
                        "gpt-5.4-mini como creador y gemini-3.1-flash como juez."
                    ),
                )

        run_id = build_run_id(request.story_title, request.plot)
        display_title = build_display_title(request, run_id)
        judge_client = get_client(judge_model)
        generation_client = get_client(model)

        request_payload = request.model_copy(update={"mode": mode_id, "model": model})
        request_json = request_payload.model_dump(mode="json")

        try:
            self._audit.add_activity(
                db,
                user_id=user_id,
                event_type="STORY_GENERATION_SUBMITTED",
                metadata_json={"run_id": run_id, "mode_id": mode_id, "model": model},
            )

            num_candidates = request_payload.num_candidates or 1
            # `list[str]` explicito: el campo viene tipado como Literal en Pydantic
            # pero las APIs downstream (rank_candidates, build_db_payloads) esperan str.
            selection_policies: list[str] = [str(p) for p in (request_payload.selection_policies or [])]

            if num_candidates > 1 and not selection_policies:
                selection_policies = ["mean"]

            if num_candidates == 1 and not selection_policies:
                # Capturamos el LLMCompletion (finish_reason, tokens) para
                # poder observar truncados (Fix 4 de Paso 2.5).
                llm_completion: dict[str, Any] = {}
                story = generate_story_with_llm_completion(
                    request_payload,
                    mode_id=mode_id,
                    llm_completion_out=llm_completion,
                )
                # Prompt ensamblado + respuesta cruda → satélite. Se sacan del
                # capture para que no terminen también en `llm_response_json`.
                gen_artifacts = pop_generation_artifacts(llm_completion)
                plot_schema: Any = None
                if isinstance(story, tuple):
                    story_text, plot_schema = story
                else:
                    story_text = story

                # LaaJ corre para los 5 modos (decisión 2026-05-15, Paso 2.5).
                # Antes este path single-candidate excluía 0/1/2; multi-candidate
                # ya los evaluaba. Se unifica.
                judge_evaluation: dict[str, Any] | None = evaluate_generated_story_dimensions(
                    story_text,
                    judge_client,
                    metadata={"mode": mode_id, "run_id": run_id},
                )

                response: dict[str, Any] = {
                    "story": story_text,
                    "mode": mode_id,
                    "model": model,
                    "run_id": run_id,
                    "judge_model": judge_model,
                }
                if plot_schema is not None:
                    response["plot_schema"] = plot_schema
                if judge_evaluation is not None:
                    response["judge_evaluation"] = judge_evaluation
                if llm_completion:
                    response["llm_completion"] = llm_completion

                db_payloads = build_db_payloads(
                    run_id=run_id,
                    display_title=display_title,
                    story_text=story_text,
                    mode_id=mode_id,
                    generation_model=model,
                    judge_model=judge_model,
                    generation_client=generation_client,
                    judge_evaluation=judge_evaluation,
                    multi_eval_payload=None,
                )
            else:
                candidates = generate_story_candidates(
                    request_payload,
                    mode_id=mode_id,
                    num_candidates=num_candidates,
                )

                evaluated_candidates = []
                for candidate in candidates:
                    evaluation = evaluate_generated_story_dimensions(
                        candidate["story"],
                        judge_client,
                        metadata={
                            "mode": mode_id,
                            "candidate_id": candidate["candidate_id"],
                        },
                    )
                    evaluated_candidates.append(
                        {
                            "candidate_id": candidate["candidate_id"],
                            "story": candidate["story"],
                            "plot_schema": candidate.get("plot_schema"),
                            "evaluation": evaluation,
                            # Conservar el LLMCompletion del candidato para
                            # que el ganador lo arrastre vía rank_candidates
                            # (Fix 4 de Paso 2.5).
                            "llm_completion": candidate.get("llm_completion"),
                        }
                    )

                ranking = rank_candidates(
                    evaluated_candidates,
                    policies=selection_policies,
                    weighted_policy_weights=request_payload.weighted_policy_weights,
                )
                primary_policy = ranking["policies"][0]
                primary_winner = ranking["winners"][primary_policy]

                selected_stories_by_policy = {policy: winner["story"] for policy, winner in ranking["winners"].items()}
                winner_metadata_by_policy = {
                    policy: {
                        "candidate_id": winner["candidate_id"],
                        "policy_score": winner["policy_score"],
                        "dimensions": winner["evaluation"]["dimensions"],
                    }
                    for policy, winner in ranking["winners"].items()
                }

                multi_eval_payload = {
                    "run_id": run_id,
                    "source": StorySource.REQUERIMIENTO.value,
                    "mode": mode_id,
                    "generation_model": model,
                    "judge_model": judge_model,
                    "evaluation_type": "multi_candidate",
                    "primary_policy": primary_policy,
                    "winner_evaluation": primary_winner["evaluation"],
                    "rankings": ranking["rankings"],
                    "winner_metadata_by_policy": winner_metadata_by_policy,
                }

                response = {
                    "story": primary_winner["story"],
                    "mode": mode_id,
                    "model": model,
                    "run_id": run_id,
                    "judge_model": judge_model,
                    "num_candidates": num_candidates,
                    "selection_policies": ranking["policies"],
                    "weighted_policy_weights_normalized": ranking.get("weighted_policy_weights_normalized"),
                    "selected_stories_by_policy": selected_stories_by_policy,
                    "winner_metadata_by_policy": winner_metadata_by_policy,
                    "rankings": ranking["rankings"],
                    "candidates": [
                        {
                            "candidate_id": candidate["candidate_id"],
                            "story": candidate["story"],
                            "plot_schema": candidate.get("plot_schema"),
                            "dimensions": candidate["evaluation"]["dimensions"],
                            "average_score": candidate["evaluation"]["average_score"],
                            "justification": candidate["evaluation"].get("justification", ""),
                        }
                        for candidate in evaluated_candidates
                    ],
                }
                if primary_winner.get("plot_schema") is not None:
                    response["plot_schema"] = primary_winner["plot_schema"]

                response["judge_evaluation"] = primary_winner["evaluation"]
                # LLMCompletion del candidato ganador (Fix 4 de Paso 2.5):
                # permite observar finish_reason/tokens en SQL.
                winner_completion = primary_winner.get("llm_completion")
                # Prompt + respuesta cruda del ganador → satélite (mutación
                # in-place: deja el completion limpio para `llm_response_json`).
                gen_artifacts = pop_generation_artifacts(winner_completion)
                if winner_completion:
                    response["llm_completion"] = winner_completion

                db_payloads = build_db_payloads(
                    run_id=run_id,
                    display_title=display_title,
                    story_text=primary_winner["story"],
                    mode_id=mode_id,
                    generation_model=model,
                    judge_model=judge_model,
                    generation_client=generation_client,
                    judge_evaluation=None,
                    multi_eval_payload=multi_eval_payload,
                )
                story_text = primary_winner["story"]
                plot_schema = primary_winner.get("plot_schema")

            response_json = safe_json_dict(response)
            story_text_final = str(response.get("story", ""))
            plot_schema_final: Any = response.get("plot_schema")

            gen = self._stories.add_generation(
                db,
                user_id=user_id,
                run_id=run_id,
                request_json=request_json,
                llm_response_json=response_json,
                story_text=story_text_final or None,
                plot_schema_json=safe_json_dict(plot_schema_final) if plot_schema_final is not None else None,
                mode_id=mode_id,
                generation_model=model,
                source=request_payload.source,
                temperature=request_payload.temperature,
                **extract_token_info(response),
            )

            self._persist_generation_prompt(
                db,
                story_generation_id=gen.id,
                artifacts=gen_artifacts,
                generation_method=request_payload.generation_method,
                interleaving_strategy=request_payload.interleaving_strategy,
            )

            # Persistir features y (opcional) evaluación del juez en DB — tienen
            # FK al id de la generación, así que van después de add_generation.
            features_payload = db_payloads.get("features_payload")
            if features_payload is not None:
                try:
                    self._features.upsert(
                        db,
                        story_generation_id=gen.id,
                        run_id=run_id,
                        payload=FeaturesPayload.model_validate(features_payload),
                    )
                except SQLAlchemyError:
                    logger.exception(
                        "No se pudieron persistir story_features en DB (run_id=%s)",
                        run_id,
                        extra={
                            "run_id": run_id,
                            "story_generation_id": str(gen.id),
                            "mode_id": getattr(request, "mode", None),
                        },
                    )
                    raise

            judge_payload = db_payloads.get("judge_payload")
            if judge_payload is not None:
                try:
                    self._judge_evals.upsert(
                        db,
                        story_generation_id=gen.id,
                        run_id=run_id,
                        payload=JudgeEvaluationPayload.model_validate(judge_payload),
                    )
                except SQLAlchemyError:
                    logger.exception(
                        "No se pudo persistir judge_evaluation en DB (run_id=%s)",
                        run_id,
                        extra={
                            "run_id": run_id,
                            "story_generation_id": str(gen.id),
                            "mode_id": getattr(request, "mode", None),
                        },
                    )
                    raise

            editor_json = editor_json_from_plain(story_text_final)
            doc = self._stories.add_document(
                db,
                user_id=user_id,
                source_generation_id=gen.id,
                run_id=run_id,
                title=display_title,
                body_plain=story_text_final,
                body_editor_json=editor_json,
            )
            self._stories.add_initial_revision(
                db,
                story_document_id=doc.id,
                snapshot_plain=story_text_final,
                snapshot_editor_json=editor_json,
                snapshot_aux_json={},
                snapshot_title=display_title,
            )

            self._audit.add_activity(
                db,
                user_id=user_id,
                event_type="STORY_GENERATION_COMPLETED",
                metadata_json={
                    "run_id": run_id,
                    "persisted": response.get("persisted"),
                },
            )

            db.commit()
            return response

        except ValueError as validation_error:
            db.rollback()
            raise HTTPException(status_code=400, detail=str(validation_error)) from validation_error
        except RuntimeError as missing_key:
            db.rollback()
            raise HTTPException(status_code=400, detail=str(missing_key)) from missing_key
        except LLMQuotaExceededError as quota_err:
            db.rollback()
            raise HTTPException(status_code=429, detail=str(quota_err)) from quota_err
        except LLMTimeoutError as timeout_err:
            db.rollback()
            logger.warning("Timeout LLM al generar cuento: %s", timeout_err.message)
            raise HTTPException(status_code=timeout_err.status_code, detail=timeout_err.message) from timeout_err
        except HTTPException:
            db.rollback()
            raise
        except openai.AuthenticationError as auth_err:
            db.rollback()
            logger.warning("API key OpenAI inválida o rechazada: %s", str(auth_err)[:200])
            raise HTTPException(
                status_code=401,
                detail=(
                    "Clave de API de OpenAI inválida o revocada. Revisá "
                    "OPENAI_API_KEY en .env y generá una nueva en "
                    "https://platform.openai.com/account/api-keys"
                ),
            ) from auth_err
        except openai.RateLimitError as rate_err:
            db.rollback()
            logger.warning("Rate limit OpenAI alcanzado: %s", str(rate_err)[:200])
            raise HTTPException(
                status_code=429,
                detail=(
                    "Cuota o rate limit de OpenAI alcanzado. Esperá unos "
                    "segundos y reintentá; si persiste revisá el plan/billing."
                ),
            ) from rate_err
        except Exception as err:
            # Catch-all intencional: este es el boundary del endpoint de
            # generación. Todo lo no esperado (bug interno, error del provider
            # no clasificado en los except anteriores) se loggea con stack y
            # se mapea a 500. Sin el wrapper, una excepción cruda escaparía a
            # FastAPI y devolvería 500 sin contexto en los logs.
            db.rollback()
            logger.exception("Error generando cuento: %s\n%s", err, traceback.format_exc())
            raise HTTPException(status_code=500, detail=f"No se pudo generar el cuento: {err}") from err

    def generate_or_compare(
        self,
        db: Session,
        user_id: uuid.UUID,
        request: StoryRequest,
        *,
        modes: list[dict[str, Any]],
        judge_model: str,
    ) -> dict[str, Any]:
        """Despachador del endpoint público: para modos 3 y 4 corre la comparación
        de interleavings (5 candidatos + ranking + ganador). Para los demás modos
        delega en `generate()` (flujo legacy de 1 cuento).
        """
        mode = self.resolve_mode(request.mode, modes)
        if mode["id"] in COMPARISON_MODES:
            return self.generate_interleaving_comparison(
                db,
                user_id,
                request,
                modes=modes,
                judge_model=judge_model,
            )
        return self.generate(
            db,
            user_id,
            request,
            modes=modes,
            judge_model=judge_model,
        )

    def generate_interleaving_comparison(
        self,
        db: Session | None,
        user_id: uuid.UUID | None,
        request: StoryRequest,
        *,
        modes: list[dict[str, Any]],
        judge_model: str,
        strategies: list[str] | None = None,
    ) -> dict[str, Any]:
        """Genera N candidatos (uno por estrategia de interleaving), los puntua
        con el juez, los rankea y devuelve al ganador como `story`.

        Si `db` es None se ejecuta sin persistir (scripts CLI / experimentos).
        Si `db` y `user_id` están presentes, persiste al ganador como
        `StoryGeneration`, vuelca todos los candidatos + ranking en
        `comparison_payload` y crea el `StoryDocument` y la revisión inicial,
        igual que el flujo legacy de `generate()`.
        """
        mode = self.resolve_mode(request.mode, modes)
        model = self.resolve_model(request.model)
        mode_id = mode["id"]

        if mode_id not in COMPARISON_MODES:
            raise HTTPException(
                status_code=400,
                detail="generate_interleaving_comparison sólo soporta modos 3 y 4.",
            )

        if provider_for_model(model) != "openai":
            raise HTTPException(
                status_code=400,
                detail=("Los modos 3 y 4 requieren un modelo OpenAI para la generación. Elegí p. ej. gpt-4o-mini."),
            )

        persist_to_db = db is not None and user_id is not None
        run_id = build_run_id(request.story_title, request.plot)
        display_title = build_display_title(request, run_id)
        generation_client = get_client(model) if persist_to_db else None
        request_payload = request.model_copy(update={"mode": mode_id, "model": model})
        request_json = request_payload.model_dump(mode="json")
        selection_policies: list[str] = [str(p) for p in (request_payload.selection_policies or ["mean"])]
        selected_strategies = list(strategies or INTERLEAVING_COMPARISON_STRATEGIES)

        if len(selected_strategies) != len(set(selected_strategies)):
            raise HTTPException(
                status_code=400,
                detail="Las estrategias de interleaving no pueden repetirse.",
            )

        # El cliente del SDK de OpenAI es thread-safe; lo construimos una vez y lo
        # compartimos entre los workers para evitar 5 instanciaciones (httpx pool
        # + TLS) por request.
        judge_client = get_client(judge_model)

        def _generate_and_evaluate(strategy_tuple: tuple[int, str]) -> dict[str, Any]:
            candidate_id, interleaving_strategy = strategy_tuple
            candidate_request = request_payload.model_copy(update={"interleaving_strategy": interleaving_strategy})
            t0 = time.perf_counter()
            llm_completion: dict[str, Any] = {}
            generated = generate_story_with_llm_completion(
                candidate_request,
                mode_id=mode_id,
                llm_completion_out=llm_completion,
            )
            latency_gen_ms = int((time.perf_counter() - t0) * 1000)
            plot_schema: Any = None
            if isinstance(generated, tuple):
                story_text, plot_schema = generated
            else:
                story_text = generated

            t1 = time.perf_counter()
            evaluation = evaluate_generated_story_dimensions(
                story_text,
                judge_client,
                metadata={
                    "mode": mode_id,
                    "run_id": run_id,
                    "candidate_id": candidate_id,
                    "interleaving_strategy": interleaving_strategy,
                },
            )
            latency_judge_ms = int((time.perf_counter() - t1) * 1000)

            return comparison_candidate_payload(
                candidate_id=candidate_id,
                interleaving_strategy=interleaving_strategy,
                story_text=story_text,
                plot_schema=plot_schema,
                evaluation=evaluation,
                latency_generation_ms=latency_gen_ms,
                latency_judge_ms=latency_judge_ms,
                llm_completion=llm_completion or None,
            )

        try:
            candidates: list[dict[str, Any]] = []
            strategy_tuples = list(enumerate(selected_strategies, start=1))

            with ThreadPoolExecutor(max_workers=len(strategy_tuples)) as executor:
                futures = {
                    executor.submit(_generate_and_evaluate, strategy_tuple): strategy_tuple
                    for strategy_tuple in strategy_tuples
                }
                for future in as_completed(futures):
                    candidates.append(future.result())

            candidates.sort(key=lambda candidate: int(candidate["candidate_id"]))

            ranking = rank_candidates(
                candidates,
                policies=selection_policies,
                weighted_policy_weights=request_payload.weighted_policy_weights,
            )
            primary_policy = ranking["policies"][0]
            primary_winner = ranking["winners"][primary_policy]

            selected_stories_by_policy = {policy: winner["story"] for policy, winner in ranking["winners"].items()}
            winner_metadata_by_policy = {
                policy: {
                    "candidate_id": winner["candidate_id"],
                    "interleaving_strategy": winner["interleaving_strategy"],
                    "policy_score": winner["policy_score"],
                    "dimensions": winner["evaluation"]["dimensions"],
                }
                for policy, winner in ranking["winners"].items()
            }

            candidates_serialized = [
                {
                    "candidate_id": candidate["candidate_id"],
                    "interleaving_strategy": candidate["interleaving_strategy"],
                    "story": candidate["story"],
                    "plot_schema": candidate.get("plot_schema"),
                    "dimensions": candidate["evaluation"]["dimensions"],
                    "average_score": candidate["evaluation"]["average_score"],
                    "justification": candidate["evaluation"].get("justification", ""),
                    "rationales": candidate["evaluation"].get("rationales", {}),
                    "latency_generation_ms": candidate.get("latency_generation_ms"),
                    "latency_judge_ms": candidate.get("latency_judge_ms"),
                }
                for candidate in candidates
            ]

            response: dict[str, Any] = {
                "story": primary_winner["story"],
                "mode": mode_id,
                "model": model,
                "run_id": run_id,
                "judge_model": judge_model,
                "num_candidates": len(candidates),
                "selection_policies": ranking["policies"],
                "weighted_policy_weights_normalized": ranking.get("weighted_policy_weights_normalized"),
                "selected_stories_by_policy": selected_stories_by_policy,
                "winner_metadata_by_policy": winner_metadata_by_policy,
                "rankings": ranking["rankings"],
                "candidates": candidates_serialized,
                "judge_evaluation": primary_winner["evaluation"],
            }
            if primary_winner.get("plot_schema") is not None:
                response["plot_schema"] = primary_winner["plot_schema"]
            # finish_reason + tokens del candidato ganador (Fix 4 Paso 2.5).
            winner_completion = primary_winner.get("llm_completion")
            # Prompt + respuesta cruda del ganador → satélite (cada candidato usó
            # una strategy distinta; nos quedamos con la del ganador).
            gen_artifacts = pop_generation_artifacts(winner_completion)
            if winner_completion:
                response["llm_completion"] = winner_completion

            if not persist_to_db or db is None or user_id is None:
                return response

            try:
                self._audit.add_activity(
                    db,
                    user_id=user_id,
                    event_type="STORY_GENERATION_SUBMITTED",
                    metadata_json={
                        "run_id": run_id,
                        "mode_id": mode_id,
                        "model": model,
                        "comparison": True,
                    },
                )

                # `judge_evaluation=None` aca: la del ganador se persiste vía
                # `multi_eval_payload`, que ademas agrupa la info de los 5 candidatos.
                multi_eval_payload = {
                    "run_id": run_id,
                    "source": StorySource.REQUERIMIENTO.value,
                    "mode": mode_id,
                    "generation_model": model,
                    "judge_model": judge_model,
                    "evaluation_type": "interleaving_comparison",
                    "primary_policy": primary_policy,
                    "winner_evaluation": primary_winner["evaluation"],
                    "rankings": ranking["rankings"],
                    "winner_metadata_by_policy": winner_metadata_by_policy,
                    "candidates": candidates_serialized,
                }
                db_payloads = build_db_payloads(
                    run_id=run_id,
                    display_title=display_title,
                    story_text=primary_winner["story"],
                    mode_id=mode_id,
                    generation_model=model,
                    judge_model=judge_model,
                    generation_client=generation_client,
                    judge_evaluation=None,
                    multi_eval_payload=multi_eval_payload,
                )

                story_text_final = str(response.get("story", ""))
                plot_schema_final: Any = response.get("plot_schema")

                # Single source of truth para los 5 candidatos. `response_json`
                # se persiste sin estos campos (se rehidratan desde acá si Admin
                # los necesita), evitando triplicar ~50KB por row.
                # `generation_method` se replica acá (también vive en
                # request_json) para que Admin pueda filtrar sin parsear el
                # request crudo. Default explícito = aoi_directo para
                # modos 3/4 cuando el front no manda nada.
                resolved_generation_method = (request_payload.generation_method or "aoi_directo").strip().lower()

                comparison_payload = safe_json_dict(
                    {
                        "schema_version": COMPARISON_PAYLOAD_SCHEMA_VERSION,
                        "executed_at": datetime.now(UTC).isoformat(),
                        "primary_policy": primary_policy,
                        "selection_policies": ranking["policies"],
                        "winner_metadata_by_policy": winner_metadata_by_policy,
                        "rankings": ranking["rankings"],
                        "candidates": candidates_serialized,
                        "generation_method": resolved_generation_method,
                        "generation_model": model,
                        "judge_model": judge_model,
                    }
                )

                response_json_for_db = safe_json_dict(
                    {k: v for k, v in response.items() if k not in _COMPARISON_RESPONSE_KEYS_TO_STRIP}
                )

                gen = self._stories.add_generation(
                    db,
                    user_id=user_id,
                    run_id=run_id,
                    request_json=request_json,
                    llm_response_json=response_json_for_db,
                    story_text=story_text_final or None,
                    plot_schema_json=safe_json_dict(plot_schema_final) if plot_schema_final is not None else None,
                    mode_id=mode_id,
                    generation_model=model,
                    source=request_payload.source,
                    comparison_payload=comparison_payload,
                    temperature=request_payload.temperature,
                    **extract_token_info(response),
                )

                self._persist_generation_prompt(
                    db,
                    story_generation_id=gen.id,
                    artifacts=gen_artifacts,
                    generation_method=resolved_generation_method,
                    interleaving_strategy=primary_winner.get("interleaving_strategy"),
                )

                features_payload = db_payloads.get("features_payload")
                if features_payload is not None:
                    try:
                        self._features.upsert(
                            db,
                            story_generation_id=gen.id,
                            run_id=run_id,
                            payload=FeaturesPayload.model_validate(features_payload),
                        )
                    except SQLAlchemyError:
                        logger.exception(
                            "No se pudieron persistir story_features en DB (run_id=%s)",
                            run_id,
                            extra={
                                "run_id": run_id,
                                "story_generation_id": str(gen.id),
                                "mode_id": getattr(request, "mode", None),
                            },
                        )
                        raise

                judge_payload = db_payloads.get("judge_payload")
                if judge_payload is not None:
                    try:
                        self._judge_evals.upsert(
                            db,
                            story_generation_id=gen.id,
                            run_id=run_id,
                            payload=JudgeEvaluationPayload.model_validate(judge_payload),
                        )
                    except SQLAlchemyError:
                        logger.exception(
                            "No se pudo persistir judge_evaluation en DB (run_id=%s)",
                            run_id,
                            extra={
                                "run_id": run_id,
                                "story_generation_id": str(gen.id),
                                "mode_id": getattr(request, "mode", None),
                            },
                        )
                        raise

                editor_json = editor_json_from_plain(story_text_final)
                doc = self._stories.add_document(
                    db,
                    user_id=user_id,
                    source_generation_id=gen.id,
                    run_id=run_id,
                    title=display_title,
                    body_plain=story_text_final,
                    body_editor_json=editor_json,
                )
                self._stories.add_initial_revision(
                    db,
                    story_document_id=doc.id,
                    snapshot_plain=story_text_final,
                    snapshot_editor_json=editor_json,
                    snapshot_aux_json={},
                    snapshot_title=display_title,
                )

                self._audit.add_activity(
                    db,
                    user_id=user_id,
                    event_type="STORY_GENERATION_COMPLETED",
                    metadata_json={
                        "run_id": run_id,
                        "persisted": response.get("persisted"),
                        "comparison": True,
                    },
                )
                db.commit()
            except SQLAlchemyError:
                db.rollback()
                raise

            return response

        except ValueError as validation_error:
            raise HTTPException(status_code=400, detail=str(validation_error)) from validation_error
        except RuntimeError as missing_key:
            raise HTTPException(status_code=400, detail=str(missing_key)) from missing_key
        except LLMQuotaExceededError as quota_err:
            raise HTTPException(status_code=429, detail=str(quota_err)) from quota_err
        except LLMTimeoutError as timeout_err:
            logger.warning("Timeout LLM en interleaving comparison: %s", timeout_err.message)
            raise HTTPException(status_code=timeout_err.status_code, detail=timeout_err.message) from timeout_err
        except HTTPException:
            raise
        except Exception as err:
            err_msg = str(err)
            if "401" in err_msg or "invalid_api_key" in err_msg or "Incorrect API key" in err_msg:
                logger.warning("API key inválida o rechazada: %s", err_msg[:200])
                raise HTTPException(
                    status_code=401,
                    detail="Clave de API de OpenAI inválida o revocada. Revisá OPENAI_API_KEY en .env y generá una nueva en https://platform.openai.com/account/api-keys",
                ) from err
            logger.exception(
                "Error generando comparación de interleavings: %s\n%s",
                err,
                traceback.format_exc(),
            )
            raise HTTPException(
                status_code=500,
                detail=f"No se pudo generar la comparación de interleavings: {err}",
            ) from err


def list_experiments_payload() -> dict[str, Any]:
    return {"experiments": get_experiments()}

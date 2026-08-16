from __future__ import annotations

import logging
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import TYPE_CHECKING, Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

if TYPE_CHECKING:
    from src.core.db.models import LlmTextSuggestion, StoryRevision

from src.api.dependencies import CurrentUser
from src.api.global_schemas import (
    GenerationFavoriteBody,
    LlmSuggestionResolveRequest,
    RefineSpanRequest,
    StoryDocumentPatch,
    StoryRequest,
)
from src.core.db.enums import StorySource
from src.core.db.session import SessionLocal, get_db
from src.domains.stories.repositories.story_job_repository import StoryJobRepository
from src.domains.stories.schemas import (
    DocumentPatchResponse,
    DocumentRevisionDetail,
    DocumentRevisionItem,
    DocumentRevisionPair,
    DocumentRevisionsResponse,
    EvaluatorPresetsResponse,
    GenerationFavoriteResponse,
    MyCountersResponse,
    MyEvaluationItem,
    MyEvaluationsPage,
    MyGenerationDetail,
    MyGenerationItem,
    MyGenerationsModesResponse,
    MyGenerationsPage,
    MyStatsResponse,
    RefineSpanResponse,
    RevisionLinkedSuggestion,
    StoryGenerationResponse,
    StoryJobCreated,
    StoryJobStatus,
    SuggestionResolveResponse,
)
from src.domains.stories.services.story.generation_service import StoryGenerationService
from src.domains.stories.services.story.presets import list_evaluator_presets
from src.story_engine.modes.modes import get_modes

# ──────────────────────────────────────────────────────────────────────────────
# ROUTER · /api/story (generación, jobs, mis cuentos, documentos)
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)

router = APIRouter(tags=["story"])

_story_service = StoryGenerationService()
_MODES = get_modes()
_job_repo = StoryJobRepository()


@router.get("/api/evaluator-presets")
def get_evaluator_presets(user: CurrentUser) -> EvaluatorPresetsResponse:
    """Presets para seedear el form de /evaluadores y /requerimiento.

    Devuelve los 3 plots unicos del JSON de interleaving (dedup por plot)
    con plot + characters + interleaving_aois. Detras de auth porque
    expone los `interleaving_aois` del setup experimental — el flujo
    publico /api/public/presets blinda esos campos para no contaminar
    al evaluador anonimo.
    """
    return EvaluatorPresetsResponse.model_validate({"presets": list_evaluator_presets()})


@router.post("/api/story")
def generate_story(
    request: StoryRequest,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> StoryGenerationResponse:
    """Generacion sincrona (legacy). Bloquea al worker hasta que OpenAI
    responde. Preferir `POST /api/story/jobs` en clientes nuevos."""
    judge_model = _story_service.resolve_judge_model(request.judge_model)
    result = _story_service.generate_or_compare(
        db,
        uuid.UUID(str(user.id)),
        request,
        modes=_MODES,
        judge_model=judge_model,
    )
    return StoryGenerationResponse.model_validate(result)


def _run_story_job(job_id_str: str) -> None:
    """Worker de background: abre su propia Session, corre la generacion y
    persiste el resultado en la fila `story_jobs`. Corre en el threadpool de
    FastAPI (via BackgroundTasks + sync `def`), liberando los workers HTTP.

    Errores HTTP del service (ej. 400 por modo invalido) se capturan y
    guardan como `failed` con el status_code correcto para que el front los
    muestre igual que el endpoint sincrono."""
    try:
        job_id = uuid.UUID(job_id_str)
    except ValueError:
        logger.exception("job_id invalido: %s", job_id_str)
        return

    db = SessionLocal()
    try:
        job = _job_repo.get(db, job_id)
        if job is None:
            logger.error("run_story_job: job %s no encontrado", job_id)
            return
        if job.status not in ("queued",):
            logger.info(
                "run_story_job: job %s no esta queued (status=%s), skip",
                job_id,
                job.status,
            )
            return

        _job_repo.mark_running(db, job_id=job_id)
        db.commit()

        user_id = job.user_id
        request = StoryRequest.model_validate(job.request_json)
    except Exception:
        logger.exception("run_story_job: error leyendo job %s", job_id_str)
        db.rollback()
        db.close()
        return

    judge_model = _story_service.resolve_judge_model(request.judge_model)
    try:
        response = _story_service.generate_or_compare(
            db,
            user_id,
            request,
            modes=_MODES,
            judge_model=judge_model,
        )
        # El service hizo commit adentro. Recuperamos el id de la generacion
        # recien creada por run_id para vincularlo al job (best-effort).
        gen_id: uuid.UUID | None = None
        try:
            from sqlalchemy import select

            from src.core.db.models import StoryGeneration

            run_id = response.get("run_id")
            if run_id:
                row = db.scalars(select(StoryGeneration).where(StoryGeneration.run_id == run_id)).first()
                if row is not None:
                    gen_id = row.id
        except Exception:
            logger.exception("No se pudo resolver generation_id para job %s", job_id)

        # El response del service puede tener objetos no-JSON (p.ej. plot_schema
        # crudo del LLM). Sanitizamos antes de guardarlo en JSONB.
        import json

        safe_response = json.loads(json.dumps(response, default=str, ensure_ascii=False))
        _job_repo.mark_completed(db, job_id=job_id, result_json=safe_response, generation_id=gen_id)
        db.commit()
    except HTTPException as http_exc:
        db.rollback()
        _job_repo.mark_failed(
            db,
            job_id=job_id,
            error_status=http_exc.status_code,
            error_message=str(http_exc.detail),
        )
        db.commit()
    except Exception as exc:
        logger.exception("run_story_job %s fallo", job_id)
        db.rollback()
        _job_repo.mark_failed(db, job_id=job_id, error_status=500, error_message=str(exc))
        db.commit()
    finally:
        db.close()


@router.post("/api/story/jobs", status_code=202)
def create_story_job(
    request: StoryRequest,
    user: CurrentUser,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> StoryJobCreated:
    """Crea un job asincrono de generacion y devuelve `{job_id, status}`
    inmediatamente. El cliente polea `GET /api/story/jobs/{id}` hasta que
    `status=completed` (con `result`) o `failed` (con `error`)."""
    uid = uuid.UUID(str(user.id))
    job = _job_repo.create(
        db,
        user_id=uid,
        request_json=request.model_dump(mode="json"),
        source=request.source,
    )
    db.commit()
    background_tasks.add_task(_run_story_job, str(job.id))
    return StoryJobCreated(job_id=str(job.id), status="queued")


@router.get("/api/story/jobs/{job_id}")
def get_story_job(
    job_id: str,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> StoryJobStatus:
    try:
        jid = uuid.UUID(job_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="job_id inválido") from exc

    uid = uuid.UUID(str(user.id))
    job = _job_repo.get_for_user(db, user_id=uid, job_id=jid)
    if job is None:
        raise HTTPException(status_code=404, detail="Job no encontrado")

    payload: dict[str, Any] = {
        "job_id": str(job.id),
        "status": job.status,
        "created_at": job.created_at.isoformat() if job.created_at else None,
        "started_at": job.started_at.isoformat() if job.started_at else None,
        "completed_at": job.completed_at.isoformat() if job.completed_at else None,
    }
    if job.status == "completed":
        payload["result"] = job.result_json
        payload["generation_id"] = str(job.generation_id) if job.generation_id else None
    elif job.status == "failed":
        payload["error_status"] = job.error_status
        payload["error_message"] = job.error_message
    return StoryJobStatus.model_validate(payload)


@router.get("/api/my/stats")
def my_stats(user: CurrentUser, db: Session = Depends(get_db)) -> MyStatsResponse:
    """Resumen 'tu taller' para el Home: contadores + heatmap + modo top
    + racha. Computado entero del lado del back para que el cliente
    cachee un solo payload chico."""
    from sqlalchemy import and_, func, select

    from src.core.db.models import (
        HumanEvaluationRecord,
        StoryDocument,
        StoryGeneration,
    )

    uid = uuid.UUID(str(user.id))

    # Total de cuentos no soft-deleteados.
    total_gens = (
        db.scalar(
            select(func.count(StoryGeneration.id)).where(
                and_(
                    StoryGeneration.user_id == uid,
                    StoryGeneration.deleted_at.is_(None),
                )
            )
        )
        or 0
    )

    # Palabras totales: tomamos body_plain del documento si existe (refleja
    # ediciones del usuario), sino caemos al story_text crudo de la
    # generacion. Conteo en Python — el corpus de un usuario en este
    # proyecto ronda decenas a cientos de cuentos, no merece SQL exotico.
    text_rows = db.execute(
        select(StoryGeneration.story_text, StoryDocument.body_plain)
        .outerjoin(
            StoryDocument,
            and_(
                StoryDocument.source_generation_id == StoryGeneration.id,
                StoryDocument.user_id == uid,
            ),
        )
        .where(
            and_(
                StoryGeneration.user_id == uid,
                StoryGeneration.deleted_at.is_(None),
            )
        )
    ).all()
    total_words = 0
    for story_text, doc_plain in text_rows:
        text = doc_plain or story_text or ""
        if text:
            total_words += len(text.split())

    # Distribucion por modo (mode_id → conteo), de mayor a menor. El primero
    # es el modo mas usado; la lista completa alimenta las mini-barras.
    mode_rows = db.execute(
        select(StoryGeneration.mode_id, func.count(StoryGeneration.id).label("n"))
        .where(
            and_(
                StoryGeneration.user_id == uid,
                StoryGeneration.deleted_at.is_(None),
                StoryGeneration.mode_id.is_not(None),
            )
        )
        .group_by(StoryGeneration.mode_id)
        .order_by(func.count(StoryGeneration.id).desc())
    ).all()
    mode_breakdown = [{"mode_id": r[0], "count": int(r[1])} for r in mode_rows]
    top_mode = mode_breakdown[0]["mode_id"] if mode_breakdown else None
    top_mode_count = mode_breakdown[0]["count"] if mode_breakdown else 0

    # Generaciones por dia: alimenta racha + sparkline + delta. Si falla, los
    # tres quedan en 0/vacio sin tirar el endpoint.
    day_counts: dict[date, int] = {}
    try:
        day_expr = func.date(StoryGeneration.created_at)
        day_rows = db.execute(
            select(day_expr.label("d"), func.count(StoryGeneration.id))
            .where(
                and_(
                    StoryGeneration.user_id == uid,
                    StoryGeneration.deleted_at.is_(None),
                )
            )
            .group_by(day_expr)
        ).all()
        day_counts = {r[0]: int(r[1]) for r in day_rows if r[0] is not None}
    except Exception:  # noqa: BLE001 — el cálculo de racha es best-effort; si falla, queda vacío
        day_counts = {}
    days_with_gens = set(day_counts)
    today_d = date.today()

    # Racha: dias consecutivos con al menos 1 generacion ending hoy (o ayer,
    # si todavia no generaste hoy). Si tampoco ayer, racha = 0.
    cursor: date | None
    if today_d in days_with_gens:
        cursor = today_d
    elif (today_d - timedelta(days=1)) in days_with_gens:
        cursor = today_d - timedelta(days=1)
    else:
        cursor = None
    streak = 0
    while cursor is not None and cursor in days_with_gens:
        streak += 1
        cursor = cursor - timedelta(days=1)

    # Serie densa (rellena ceros) para que el sparkline sea estable.
    SPARKLINE_DAYS = 14
    sparkline = [
        {"day": (d := today_d - timedelta(days=i)), "count": day_counts.get(d, 0)}
        for i in range(SPARKLINE_DAYS - 1, -1, -1)
    ]
    weekly_count = sum(day_counts.get(today_d - timedelta(days=i), 0) for i in range(7))

    # Promedio humano: media de todas las evaluaciones humanas guardadas
    # (compositional: promedio simple de los 5 criterios de cada eval).
    eval_rows = db.execute(
        select(HumanEvaluationRecord.payload_json).where(
            and_(
                HumanEvaluationRecord.user_id == uid,
                HumanEvaluationRecord.deleted_at.is_(None),
            )
        )
    ).all()
    human_score_sum = 0.0
    human_score_n = 0
    for (payload,) in eval_rows:
        if not isinstance(payload, dict):
            continue
        scores = payload.get("scores")
        if isinstance(scores, str):
            try:
                import json as _json

                scores = _json.loads(scores)
            except ValueError:
                continue
        if not isinstance(scores, dict):
            continue
        nums = []
        for v in scores.values():
            try:
                nums.append(float(v))
            except (TypeError, ValueError):
                continue
        if nums:
            human_score_sum += sum(nums) / len(nums)
            human_score_n += 1
    human_avg = round(human_score_sum / human_score_n, 2) if human_score_n > 0 else None

    return MyStatsResponse.model_validate(
        {
            "totals": {
                "generations": int(total_gens),
                "words": int(total_words),
            },
            "top_mode": top_mode,
            "top_mode_count": top_mode_count,
            "mode_breakdown": mode_breakdown,
            "current_streak": streak,
            "weekly_count": weekly_count,
            "sparkline": sparkline,
            "human_eval_avg": human_avg,
            "human_eval_count": human_score_n,
        }
    )


@router.get("/api/my/counters")
def my_counters(
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> MyCountersResponse:
    """Contadores por usuario y totales globales, separados por origen del
    pedido (`requerimiento` / `evaluadores`). El front los muestra como
    `REQ-XXX` / `EV-XXX` (usuario) y `REQTOT-XXXX` / `EVTOT-XXXX` (global)."""
    from src.domains.stories.repositories.story_repository import StoryRepository

    repo = StoryRepository()
    uid = uuid.UUID(str(user.id))
    # `EV-XXX` cuenta el flow admin de `/evaluadores` (source=EVALUADORES con
    # user_id). NO cuenta evaluator-public (source=EVALUATOR_PUBLIC, user_id=NULL)
    # que es el piloto humano-vs-LaaJ y vive en `story_pairs`.
    user_req = repo.count_generations_by_source(db, user_id=uid, source=StorySource.REQUERIMIENTO)
    user_ev = repo.count_generations_by_source(db, user_id=uid, source=StorySource.EVALUADORES)
    total_req = repo.count_generations_by_source(db, user_id=None, source=StorySource.REQUERIMIENTO)
    total_ev = repo.count_generations_by_source(db, user_id=None, source=StorySource.EVALUADORES)
    return MyCountersResponse.model_validate(
        {
            "user": {"requerimiento": user_req, "evaluadores": user_ev},
            "total": {"requerimiento": total_req, "evaluadores": total_ev},
        }
    )


@router.get("/api/my/generations")
def my_generations(
    user: CurrentUser,
    db: Session = Depends(get_db),
    limit: int = 50,
    offset: int = 0,
    q: str | None = None,
    mode_id: str | None = None,
    created_after: str | None = None,
    order: str = "desc",
    favorites: bool = False,
) -> MyGenerationsPage:
    from src.domains.stories.repositories.story_repository import StoryRepository

    repo = StoryRepository()
    user_uuid = uuid.UUID(str(user.id))
    capped_limit = max(1, min(limit, 100))
    safe_offset = max(0, offset)
    safe_order = "asc" if order == "asc" else "desc"
    safe_q = (q or "").strip() or None
    safe_mode = (mode_id or "").strip() or None
    cutoff: datetime | None = None
    if created_after:
        try:
            parsed = datetime.fromisoformat(created_after.replace("Z", "+00:00"))
            cutoff = parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)
        except ValueError:
            cutoff = None

    rows = repo.list_generations_for_user_with_document_plain(
        db,
        user_uuid,
        limit=capped_limit,
        offset=safe_offset,
        q=safe_q,
        mode_id=safe_mode,
        created_after=cutoff,
        order=safe_order,
        favorites_only=bool(favorites),
    )
    total = repo.count_generations_for_user(
        db,
        user_uuid,
        q=safe_q,
        mode_id=safe_mode,
        created_after=cutoff,
        favorites_only=bool(favorites),
    )

    return MyGenerationsPage(
        items=[
            MyGenerationItem(
                id=str(gen.id),
                run_id=gen.run_id,
                created_at=gen.created_at.isoformat() if gen.created_at else None,
                mode_id=gen.mode_id,
                model=gen.generation_model,
                preview=(doc_plain or gen.story_text or "")[:400],
                is_favorite=bool(gen.is_favorite),
            )
            for gen, doc_plain in rows
        ],
        total=total,
        limit=capped_limit,
        offset=safe_offset,
    )


@router.patch("/api/my/generations/{generation_id}/favorite")
def patch_generation_favorite(
    generation_id: str,
    body: GenerationFavoriteBody,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> GenerationFavoriteResponse:
    from src.domains.stories.repositories.story_repository import StoryRepository

    try:
        gid = uuid.UUID(generation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ID de generación inválido") from exc

    uid = uuid.UUID(str(user.id))
    repo = StoryRepository()
    updated = repo.set_generation_favorite(db, generation_id=gid, user_id=uid, is_favorite=body.is_favorite)
    if updated is None:
        raise HTTPException(status_code=404, detail="Generación no encontrada")
    db.commit()
    return GenerationFavoriteResponse(ok=True, is_favorite=bool(updated.is_favorite))


@router.get("/api/my/evaluations")
def my_evaluations(
    user: CurrentUser,
    db: Session = Depends(get_db),
    limit: int = 100,
    offset: int = 0,
) -> MyEvaluationsPage:
    """Grilla de cuentos evaluados por el usuario (una entrada por run_id,
    con la última evaluación humana y un promedio simple de criterios).
    Usado por `/evaluacion` cuando se abre sin state."""
    import json as _json

    from src.domains.stories.repositories.story_repository import StoryRepository

    repo = StoryRepository()
    user_uuid = uuid.UUID(str(user.id))
    rows = repo.list_evaluated_generations_for_user(db, user_uuid, limit=limit, offset=offset)
    total = repo.count_evaluated_generations_for_user(db, user_uuid)

    def _parse_scores(payload: dict[str, Any] | None) -> dict[str, int]:
        if not isinstance(payload, dict):
            return {}
        raw = payload.get("scores")
        out: dict[str, int] = {}
        candidate: dict[str, Any] | None = None
        if isinstance(raw, dict):
            candidate = raw
        elif isinstance(raw, str) and raw.strip():
            try:
                parsed = _json.loads(raw)
            except Exception:
                parsed = None
            if isinstance(parsed, dict):
                candidate = parsed
        if candidate:
            for k, v in candidate.items():
                try:
                    out[str(k)] = int(v)
                except Exception:
                    continue
        return out

    def _mark_notes(aux: dict[str, Any] | None) -> list[str]:
        """Extrae solo las notas no-vacías de los marks (sin posiciones)."""
        if not isinstance(aux, dict):
            return []
        raw_marks = aux.get("marks")
        if not isinstance(raw_marks, list):
            return []
        out: list[str] = []
        for m in raw_marks:
            if not isinstance(m, dict):
                continue
            note = m.get("note")
            if isinstance(note, str) and note.strip():
                out.append(note.strip())
        return out

    def _general_notes(aux: dict[str, Any] | None) -> str:
        if not isinstance(aux, dict):
            return ""
        n = aux.get("notes")
        return n.strip() if isinstance(n, str) else ""

    items: list[MyEvaluationItem] = []
    for gen, doc_plain, doc_aux, payload, evaluated_at in rows:
        scores = _parse_scores(payload)
        avg = sum(scores.values()) / len(scores) if scores else None
        items.append(
            MyEvaluationItem(
                id=str(gen.id),
                run_id=gen.run_id,
                created_at=gen.created_at.isoformat() if gen.created_at else None,
                mode_id=gen.mode_id,
                model=gen.generation_model,
                preview=(doc_plain or gen.story_text or "")[:400],
                scores=scores,
                avg=round(avg, 2) if avg is not None else None,
                max=10,
                evaluated_at=evaluated_at.isoformat() if evaluated_at else None,
                notes=_general_notes(doc_aux),
                mark_notes=_mark_notes(doc_aux),
            )
        )

    return MyEvaluationsPage(
        items=items,
        total=total,
        limit=max(1, min(limit, 200)),
        offset=max(0, offset),
    )


@router.get("/api/my/generations/modes")
def my_generations_modes(
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> MyGenerationsModesResponse:
    """Modos distintos que el usuario ha usado — para poblar el filtro del listado."""
    from src.domains.stories.repositories.story_repository import StoryRepository

    modes = StoryRepository().list_distinct_modes_for_user(db, uuid.UUID(str(user.id)))
    return MyGenerationsModesResponse(items=modes)


@router.get("/api/my/generations/{generation_id}")
def my_generation_detail(
    generation_id: str,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> MyGenerationDetail:
    from src.domains.stories.repositories.story_repository import StoryRepository

    try:
        gid = uuid.UUID(generation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ID de generación inválido") from exc

    uid = uuid.UUID(str(user.id))
    repo = StoryRepository()
    gen = repo.get_generation_for_user(db, uid, gid)
    if gen is None:
        raise HTTPException(status_code=404, detail="Generación no encontrada")

    doc = repo.get_document_by_source_generation(db, uid, gid)

    # Última evaluación humana persistida (si existe) — el UI la usa para
    # hidratar los scores en lugar de mostrar el default {all: 8} al entrar.
    from src.domains.evaluation.repositories.human_evaluation_repository import (
        HumanEvaluationRepository,
    )

    last_eval_row = HumanEvaluationRepository().get_latest_for_run(db, uid, gen.run_id)
    last_eval_payload: dict[str, Any] | None = None
    if last_eval_row is not None and isinstance(last_eval_row.payload_json, dict):
        raw_scores = last_eval_row.payload_json.get("scores")
        scores_dict: dict[str, int] = {}
        if isinstance(raw_scores, dict):
            for k, v in raw_scores.items():
                try:
                    scores_dict[str(k)] = int(v)
                except (TypeError, ValueError):
                    continue
        elif isinstance(raw_scores, str):
            try:
                import json as _json

                parsed = _json.loads(raw_scores)
                if isinstance(parsed, dict):
                    for k, v in parsed.items():
                        try:
                            scores_dict[str(k)] = int(v)
                        except (TypeError, ValueError):
                            continue
            except ValueError:
                pass
        if scores_dict:
            last_eval_payload = {
                "scores": scores_dict,
                "saved_at": last_eval_row.created_at.isoformat() if last_eval_row.created_at else None,
            }

    return MyGenerationDetail.model_validate(
        {
            "id": str(gen.id),
            "run_id": gen.run_id,
            "created_at": gen.created_at.isoformat() if gen.created_at else None,
            "mode_id": gen.mode_id,
            "model": gen.generation_model,
            "story_text": gen.story_text or "",
            "plot_schema": gen.plot_schema_json,
            "request_json": gen.request_json,
            "response_json": gen.llm_response_json,
            "document_id": str(doc.id) if doc else None,
            "document_title": doc.title if doc else None,
            "body_plain": doc.body_plain if doc else None,
            "body_editor_json": doc.body_editor_json if doc else None,
            "body_aux_json": doc.body_aux_json if doc else None,
            "last_human_evaluation": last_eval_payload,
            "is_favorite": bool(gen.is_favorite),
        }
    )


@router.get("/api/my/generations/{generation_id}/export.pdf")
def export_generation_pdf(
    generation_id: str,
    user: CurrentUser,
    db: Session = Depends(get_db),
    locale: str = "es",
) -> Response:
    """Descarga un PDF con el cuento (con subrayados), notas y evaluación.

    Armado server-side con WeasyPrint → el cliente recibe bytes listos para
    guardar en el filesystem sin pasar por el diálogo de impresión.
    """
    from src.domains.stories.repositories.story_repository import StoryRepository
    from src.domains.stories.services import story_pdf as pdf_service

    try:
        gid = uuid.UUID(generation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ID de generación inválido") from exc

    uid = uuid.UUID(str(user.id))
    repo = StoryRepository()
    gen = repo.get_generation_for_user(db, uid, gid)
    if gen is None:
        raise HTTPException(status_code=404, detail="Generación no encontrada")

    doc = repo.get_document_by_source_generation(db, uid, gid)

    # Cuerpo y marcas: preferimos el documento editado (con body_plain + aux)
    # sobre el texto de la generación original.
    story_body = (doc.body_plain if doc and doc.body_plain else gen.story_text) or ""
    aux = (doc.body_aux_json if doc else None) or {}
    raw_marks = aux.get("marks") or []
    marks = tuple(
        pdf_service.PdfMark(
            start=int(m.get("start", 0)),
            end=int(m.get("end", 0)),
            note=(m.get("note") or None),
        )
        for m in raw_marks
        if isinstance(m, dict)
    )
    general_notes = (aux.get("notes") or "") if isinstance(aux.get("notes"), str) else None

    title = (doc.title if doc and doc.title else gen.run_id) or gen.run_id

    # Rúbrica humana / judge: se obtienen de la última evaluación humana para
    # este run_id; si no existe, el PDF sale solo con cuento + notas.
    from src.domains.evaluation.repositories.human_evaluation_repository import HumanEvaluationRepository

    rubric: tuple[pdf_service.PdfRubricRow, ...] = ()
    avg: float | None = None
    judge: pdf_service.PdfJudge | None = None

    last_eval = HumanEvaluationRepository().get_latest_for_run(db, uid, gen.run_id)
    if last_eval is not None and isinstance(last_eval.payload_json, dict):
        # El payload guarda `scores` como JSON string o dict, según el flujo.
        raw_scores = last_eval.payload_json.get("scores")
        scores: dict[str, float] = {}
        if isinstance(raw_scores, str):
            try:
                import json

                parsed = json.loads(raw_scores)
                if isinstance(parsed, dict):
                    scores = {str(k): float(v) for k, v in parsed.items() if isinstance(v, (int, float))}
            except Exception:
                scores = {}
        elif isinstance(raw_scores, dict):
            scores = {str(k): float(v) for k, v in raw_scores.items() if isinstance(v, (int, float))}
        if scores:
            label_map_es = {
                "sensicality": "Sentido",
                "novelty": "Originalidad",
                "pragmaticality": "Naturalidad",
                "desarrollo_personajes": "Desarrollo de personajes",
                "cierre_resolucion": "Cierre / resolución",
            }
            label_map_en = {
                "sensicality": "Sense",
                "novelty": "Originality",
                "pragmaticality": "Flow",
                "desarrollo_personajes": "Character development",
                "cierre_resolucion": "Ending / resolution",
            }
            labels = label_map_en if locale == "en" else label_map_es
            rubric = tuple(
                pdf_service.PdfRubricRow(label=labels.get(k, k), value=scores[k])
                for k in [
                    "sensicality",
                    "novelty",
                    "pragmaticality",
                    "desarrollo_personajes",
                    "cierre_resolucion",
                ]
                if k in scores
            )
            if rubric:
                avg = sum(r.value for r in rubric) / len(rubric)

    # Judge (si está en llm_response_json.judge_evaluation).
    try:
        je = (gen.llm_response_json or {}).get("judge_evaluation") if isinstance(gen.llm_response_json, dict) else None
        if isinstance(je, dict):
            dims = je.get("dimensions") or {}
            judge = pdf_service.PdfJudge(
                novelty=dims.get("novelty"),
                sensicality=dims.get("sensicality"),
                pragmaticality=dims.get("pragmaticality"),
                average=je.get("average_score"),
                justification=je.get("justification"),
            )
    except Exception:
        judge = None

    payload = pdf_service.PdfPayload(
        title=title[:120],
        run_id=gen.run_id,
        created_at=gen.created_at.isoformat() if gen.created_at else None,
        mode_id=gen.mode_id,
        model=gen.generation_model,
        story_body=story_body,
        marks=marks,
        general_notes=general_notes,
        rubric=rubric,
        rubric_average=avg,
        judge=judge,
        locale=locale if locale in ("es", "en") else "es",
    )

    pdf_bytes = pdf_service.render_story_pdf(payload)
    filename = pdf_service.build_filename(doc.title if doc else None, gen.run_id)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.patch("/api/my/documents/{document_id}")
def patch_my_document(
    document_id: str,
    body: StoryDocumentPatch,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> DocumentPatchResponse:
    from src.domains.stories.repositories.story_repository import StoryRepository

    try:
        did = uuid.UUID(document_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ID de documento inválido") from exc

    uid = uuid.UUID(str(user.id))
    repo = StoryRepository()
    updated = repo.update_story_document(
        db,
        document_id=did,
        user_id=uid,
        body_plain=body.body_plain,
        body_editor_json=body.body_editor_json,
        body_aux_json=body.body_aux_json,
        title=body.title,
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="Documento no encontrado")
    changed_fields = [
        k
        for k, v in (
            ("body_plain", body.body_plain),
            ("body_editor_json", body.body_editor_json),
            ("body_aux_json", body.body_aux_json),
            ("title", body.title),
        )
        if v is not None
    ]
    rev_row = repo.append_save_revision(
        db,
        document_id=did,
        user_id=uid,
        change_summary_json={"updated_fields": changed_fields} if changed_fields else None,
    )
    db.commit()
    return DocumentPatchResponse(
        ok=True,
        revision=rev_row.revision if rev_row else None,
        revision_id=str(rev_row.id) if rev_row else None,
    )


def _serialize_suggestion_for_revision(
    suggestion: LlmTextSuggestion | None,
) -> RevisionLinkedSuggestion | None:
    """Subset del LlmTextSuggestion para inline en el item del historial.
    Solo se llama cuando hay sugerencia (resolved_revision_id matchea)."""
    if suggestion is None:
        return None
    return RevisionLinkedSuggestion.model_validate(
        {
            "id": str(suggestion.id),
            "original_text": suggestion.original_text,
            "proposed_text": suggestion.proposed_text,
            "rationale": suggestion.rationale,
            "model": suggestion.model,
            "status": suggestion.status,
            "anchor": {
                "start": suggestion.anchor_start,
                "end": suggestion.anchor_end,
            },
        }
    )


@router.get("/api/my/documents/{document_id}/revisions")
def list_document_revisions(
    document_id: str,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> DocumentRevisionsResponse:
    """Lista metadata de revisiones del documento (sin bodies). Si la
    revisión vino de aceptar una sugerencia LLM, viene con el detalle
    de esa sugerencia anidado."""
    from src.domains.stories.repositories.story_repository import StoryRepository

    try:
        did = uuid.UUID(document_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ID de documento inválido") from exc

    uid = uuid.UUID(str(user.id))
    repo = StoryRepository()
    doc = repo.get_document_for_user(db, uid, did)
    if doc is None:
        raise HTTPException(status_code=404, detail="Documento no encontrado")

    rows = repo.list_revisions_for_document(db, story_document_id=did)

    # Computamos delta de palabras (added / removed) entre cada rev y la
    # anterior usando difflib.SequenceMatcher sobre tokenizacion por
    # whitespace. Es una aproximacion: 'Hola mundo' vs 'Hola Mundo' cuenta
    # un add + un remove (case sensitive). Para los stats de chip alcanza.
    import difflib

    def _word_delta(prev_text: str, curr_text: str) -> tuple[int, int]:
        prev_words = (prev_text or "").split()
        curr_words = (curr_text or "").split()
        sm = difflib.SequenceMatcher(a=prev_words, b=curr_words)
        added = 0
        removed = 0
        for tag, i1, i2, j1, j2 in sm.get_opcodes():
            if tag == "insert":
                added += j2 - j1
            elif tag == "delete":
                removed += i2 - i1
            elif tag == "replace":
                added += j2 - j1
                removed += i2 - i1
        return added, removed

    items: list[DocumentRevisionItem] = []
    prev_plain = ""
    for rev, suggestion in rows:
        added, removed = _word_delta(prev_plain, rev.snapshot_plain or "")
        items.append(
            DocumentRevisionItem.model_validate(
                {
                    "id": str(rev.id),
                    "revision": int(rev.revision),
                    "author_kind": rev.author_kind,
                    "title": rev.snapshot_title,
                    "created_at": rev.created_at.isoformat() if rev.created_at else None,
                    "change_summary": rev.change_summary_json,
                    "linked_suggestion": _serialize_suggestion_for_revision(suggestion),
                    "words_added": added,
                    "words_removed": removed,
                }
            )
        )
        prev_plain = rev.snapshot_plain or ""

    return DocumentRevisionsResponse(items=items)


@router.get("/api/my/documents/{document_id}/revisions/{revision_id}")
def get_document_revision(
    document_id: str,
    revision_id: str,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> DocumentRevisionPair:
    """Snapshot completo de una revisión + la inmediatamente anterior
    (o None si es la rev 0). El cliente arma el diff con jsdiff."""
    from src.domains.stories.repositories.story_repository import StoryRepository

    try:
        did = uuid.UUID(document_id)
        rid = uuid.UUID(revision_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ID inválido") from exc

    uid = uuid.UUID(str(user.id))
    repo = StoryRepository()
    doc = repo.get_document_for_user(db, uid, did)
    if doc is None:
        raise HTTPException(status_code=404, detail="Documento no encontrado")

    pair = repo.get_revision_with_neighbor(db, story_document_id=did, revision_id=rid)
    if pair is None:
        raise HTTPException(status_code=404, detail="Revisión no encontrada")
    current, previous = pair

    def _serialize(rev: StoryRevision) -> DocumentRevisionDetail:
        return DocumentRevisionDetail.model_validate(
            {
                "id": str(rev.id),
                "revision": int(rev.revision),
                "author_kind": rev.author_kind,
                "title": rev.snapshot_title,
                "body_plain": rev.snapshot_plain or "",
                "aux_json": rev.snapshot_aux_json,
                "change_summary": rev.change_summary_json,
                "created_at": rev.created_at.isoformat() if rev.created_at else None,
            }
        )

    return DocumentRevisionPair(
        current=_serialize(current),
        previous=_serialize(previous) if previous is not None else None,
    )


@router.post("/api/my/generations/{generation_id}/refine")
def refine_generation_span(
    generation_id: str,
    body: RefineSpanRequest,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> RefineSpanResponse:
    from src.domains.stories.repositories.story_repository import StoryRepository
    from src.domains.stories.services.story_refinement_service import refine_story_span

    try:
        gid = uuid.UUID(generation_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ID de generación inválido") from exc

    uid = uuid.UUID(str(user.id))
    repo = StoryRepository()
    gen = repo.get_generation_for_user(db, uid, gid)
    if gen is None:
        raise HTTPException(status_code=404, detail="Generación no encontrada")

    doc = repo.get_document_by_source_generation(db, uid, gid)
    if doc is None:
        raise HTTPException(status_code=404, detail="Documento no encontrado para esta generación")

    replacement, model_used = refine_story_span(
        full_text=body.full_text,
        start=body.start,
        end=body.end,
        instructions=body.instructions,
        preferred_model=gen.generation_model,
        mode_id=gen.mode_id,
    )
    span = body.full_text[body.start : body.end]
    sug = repo.create_llm_text_suggestion(
        db,
        story_document_id=doc.id,
        target_anchor_json={"start": body.start, "end": body.end},
        original_text=span,
        proposed_text=replacement,
        model=model_used,
        rationale=body.instructions.strip(),
        request_json={
            "generation_id": str(gid),
            "instructions": body.instructions,
            "start": body.start,
            "end": body.end,
        },
        response_json={"replacement": replacement},
    )
    db.commit()
    return RefineSpanResponse(replacement=replacement, suggestion_id=str(sug.id))


@router.patch("/api/my/suggestions/{suggestion_id}")
def patch_llm_suggestion_status(
    suggestion_id: str,
    body: LlmSuggestionResolveRequest,
    user: CurrentUser,
    db: Session = Depends(get_db),
) -> SuggestionResolveResponse:
    from src.domains.stories.repositories.story_repository import StoryRepository

    try:
        sid = uuid.UUID(suggestion_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="ID de sugerencia inválido") from exc

    uid = uuid.UUID(str(user.id))
    repo = StoryRepository()
    resolved_rev_uuid: uuid.UUID | None = None
    if body.resolved_revision_id:
        try:
            resolved_rev_uuid = uuid.UUID(body.resolved_revision_id.strip())
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="resolved_revision_id debe ser un UUID válido") from exc

    row = repo.resolve_llm_text_suggestion(
        db,
        suggestion_id=sid,
        user_id=uid,
        status=body.status,
        resolved_revision_id=resolved_rev_uuid,
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Sugerencia no encontrada")
    db.commit()
    return SuggestionResolveResponse(ok=True, status=row.status)

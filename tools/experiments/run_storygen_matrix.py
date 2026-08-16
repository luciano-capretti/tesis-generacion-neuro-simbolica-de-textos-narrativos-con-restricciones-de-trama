"""Run StoryGen experiments as a full matrix and persist tabular results.

Matrix dimensions:
- Configurations from experiments/storygen_options.json
- Interleaving strategies (5)
- Generation LLMs (editable list)
- Temperatures (editable list)
- Generation methods (aoi_directo, gramatica)

Output table columns (core):
- id
- configuracion
- cuento
- interleaving
- llm
- temperatura
- valores de evaluacion (novelty/sensicality/pragmaticality/average)

Also writes extra metadata columns: run_id, mode, judge_model, error, timestamp.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import random
import re
import sys
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

# Allow running as: python experiments/run_storygen_matrix.py
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from dotenv import load_dotenv

from src.api.global_schemas import StoryRequest
from src.domains.stories.services.story.generation_service import StoryGenerationService
from src.story_engine.modes.modes import get_modes

load_dotenv()

# ──────────────────────────────────────────────────────────────────────────────
# EXPERIMENTOS · matriz storygen
# ──────────────────────────────────────────────────────────────────────────────
INTERLEAVINGS: list[str] = [
    "sequential",
    "round_robin",
    "parallel",
    "random",
    "llm",
]

LLMS: list[str] = [
    # Elegir UNO por vez para no pasar los 200 RPD.
    # Disponibles: gpt-5.4-mini, gpt-5.5, gpt-4o-mini, gpt-4o, gpt-3.5-turbo,
    # gemini-3-flash-preview, gemini-2.5-flash
    "gpt-5.5",
    # "gpt-5.4-mini",
    # "gpt-4o-mini"
]

# Tope de paralelismo por modelo.
# Ajustado para el tier pago (500 RPM en la mayoría de los modelos).
# Regla práctica: cap = (RPM / 60) * duración_promedio_request_segundos
# Con 500 RPM y ~20s por request, cap=10 es seguro sin disparar 429s.
MODEL_MAX_PARALLEL_BY_LLM: dict[str, int] = {
    # OpenAI (tier de 500 RPM)
    "gpt-5.1": 10,
    "gpt-5-mini": 10,
    "gpt-5-nano": 10,
    "gpt-5.4-mini": 10,
    "gpt-5.5": 10,
    "gpt-4.1": 5,
    "gpt-4.1-mini": 10,
    "gpt-4.1-nano": 10,
    "o3": 5,
    "o4-mini": 10,
    "gpt-4o-mini": 10,
    "gpt-4o": 5,
    "gpt-4o-realtime-preview": 3,
    "gpt-3.5-turbo": 10,
    # Entradas de Gemini (por completitud; la generación usa OpenAI)
    "gemini-3-flash-preview": 5,
    "gemini-2.5-flash": 5,
}

TEMPERATURES: list[float] = [
    0.2,
    # 0.5,
    # 0.8,
]

GENERATION_METHODS: list[str] = [
    # "aoi_directo",
    "gramatica",
]

STORY_MODES: list[str] = [
    # "3",
    "4",
]

# Política de ranking que usa el comparison service.
SELECTION_POLICIES: list[str] = ["mean"]


@dataclass
class RunContext:
    configuracion: str
    mode: str
    llm: str
    temperatura: float
    generation_method: str


@dataclass
class RunTask:
    idx: int
    ctx: RunContext
    config: dict[str, Any]


def _now_slug() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


def _load_storygen_options(json_path: Path) -> list[dict[str, Any]]:
    payload = json.loads(json_path.read_text(encoding="utf-8"))
    options = payload.get("storygen_options")
    if not isinstance(options, list) or not options:
        raise ValueError("storygen_options.json no tiene una lista storygen_options valida")
    return options


def _build_request(
    config: dict[str, Any], llm: str, temperatura: float, generation_method: str, mode: str
) -> StoryRequest:
    payload: dict[str, Any] = {
        "plot": config["plot"],
        "story_title": config.get("title") or config.get("id") or "storygen",
        "genre": config.get("genre"),
        "arc": config.get("arc"),
        "characters": list(config.get("characters") or []),
        "mode": mode,
        "model": llm,
        "interleaving_aois": list(config.get("interleaving_aois") or []),
        "generation_method": generation_method,
        "temperature": float(temperatura),
        "max_tokens": config.get("max_tokens"),
        "selection_policies": list(config.get("selection_policies") or SELECTION_POLICIES),
        "weighted_policy_weights": config.get("weighted_policy_weights"),
        "source": "evaluadores",
    }

    # Manejar characters: enviar toda la información disponible.
    if config.get("characters_attributes"):
        characters_attributes = config.get("characters_attributes")
        payload["character_attributes"] = list(characters_attributes)
        payload["character_descriptions"] = [
            {"name": p["name"], "description": p.get("description", "")} for p in characters_attributes
        ]
    elif config.get("characters_descriptions"):
        payload["character_descriptions"] = list(config.get("characters_descriptions"))

    return StoryRequest(**payload)


def _is_retryable_error(err: Exception) -> bool:
    msg = str(err).lower()
    # Rate-limit throttling
    if "429" in msg or "rate limit" in msg or "rate_limit_exceeded" in msg or "tpm" in msg:
        return True

    # Transient transport/network errors (common in judge calls)
    return (
        "server disconnected without sending a response" in msg
        or "remoteprotocolerror" in msg
        or "readtimeout" in msg
        or "connecttimeout" in msg
        or "connection reset" in msg
        or "connection aborted" in msg
        or "temporarily unavailable" in msg
        or "502" in msg
        or "503" in msg
        or "504" in msg
    )


def _retry_after_seconds_from_error(err: Exception) -> float | None:
    msg = str(err)
    match_ms = re.search(r"Please try again in\s+(\d+)ms", msg, flags=re.IGNORECASE)
    if match_ms:
        return max(0.05, int(match_ms.group(1)) / 1000.0)

    match_s = re.search(r"Please try again in\s+([0-9]+(?:\.[0-9]+)?)s", msg, flags=re.IGNORECASE)
    if match_s:
        return max(0.05, float(match_s.group(1)))

    return None


def _run_single_task(
    task: RunTask,
    *,
    judge_model: str,
    modes: list[dict[str, Any]],
    max_retries: int,
    backoff_base_seconds: float,
    model_semaphores: dict[str, threading.Semaphore],
) -> list[dict[str, Any]]:
    service = StoryGenerationService()
    req = _build_request(task.config, task.ctx.llm, task.ctx.temperatura, task.ctx.generation_method, task.ctx.mode)
    model_sem = model_semaphores.get(task.ctx.llm)

    # Cada request pasa por el semáforo del modelo para controlar picos de TPM.
    if model_sem is not None:
        model_sem.acquire()

    rows: list[dict[str, Any]] = []
    try:
        # Ejecutar cada estrategia de a una para evitar picos internos de TPM (5x).
        for strategy in INTERLEAVINGS:
            last_err: Exception | None = None
            for attempt in range(max_retries + 1):
                try:
                    result = service.generate_interleaving_comparison(
                        None,  # sin persistencia en DB en este script
                        uuid.uuid4(),
                        req,
                        modes=modes,
                        judge_model=judge_model,
                        strategies=[strategy],
                    )
                    break
                except Exception as err:
                    last_err = err
                    if attempt >= max_retries or not _is_retryable_error(err):
                        raise

                    retry_after = _retry_after_seconds_from_error(err)
                    if retry_after is None:
                        retry_after = backoff_base_seconds * (2**attempt)
                    jitter = random.uniform(0.0, 0.25 * retry_after)
                    wait_seconds = min(30.0, retry_after + jitter)
                    time.sleep(wait_seconds)
            else:
                if last_err is not None:
                    raise last_err
                raise RuntimeError("Unknown error running task")

            candidates = result.get("candidates") or []
            if not candidates:
                raise RuntimeError(f"No candidates returned for strategy={strategy}")

            for candidate in candidates:
                rows.append(
                    _result_row_from_candidate(
                        ctx=task.ctx,
                        result=result,
                        candidate=candidate,
                    )
                )
    finally:
        if model_sem is not None:
            model_sem.release()

    return rows


def _result_row_from_candidate(
    *,
    ctx: RunContext,
    result: dict[str, Any],
    candidate: dict[str, Any],
) -> dict[str, Any]:
    dims = candidate.get("dimensions") or {}
    interleaving = candidate.get("interleaving_strategy") or ""
    return {
        "configuracion": ctx.configuracion,
        "cuento": candidate.get("story", ""),
        "interleaving": interleaving,
        "llm": ctx.llm,
        "temperatura": ctx.temperatura,
        "generation_method": ctx.generation_method,
        "novelty": dims.get("novelty"),
        "sensicality": dims.get("sensicality"),
        "pragmaticality": dims.get("pragmaticality"),
        "average_score": candidate.get("average_score"),
        "justification": candidate.get("justification", ""),
        "run_id": result.get("run_id"),
        "mode": result.get("mode"),
        "judge_model": result.get("judge_model"),
        "selection_policies": json.dumps(result.get("selection_policies") or []),
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "error": "",
    }


def _error_row(ctx: RunContext, err: Exception) -> dict[str, Any]:
    return {
        "configuracion": ctx.configuracion,
        "cuento": "",
        "interleaving": "",
        "llm": ctx.llm,
        "temperatura": ctx.temperatura,
        "generation_method": ctx.generation_method,
        "novelty": None,
        "sensicality": None,
        "pragmaticality": None,
        "average_score": None,
        "justification": "",
        "run_id": "",
        "mode": ctx.mode,
        "judge_model": "",
        "selection_policies": json.dumps(SELECTION_POLICIES),
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "error": str(err),
    }


FIELDNAMES = [
    "id",
    "configuracion",
    "cuento",
    "interleaving",
    "llm",
    "temperatura",
    "generation_method",
    "novelty",
    "sensicality",
    "pragmaticality",
    "average_score",
    "justification",
    "run_id",
    "mode",
    "judge_model",
    "selection_policies",
    "created_at",
    "error",
]

DECIMAL_COLUMNS = {
    "temperatura",
    "novelty",
    "sensicality",
    "pragmaticality",
    "average_score",
}


def _format_csv_row_for_excel(row: dict[str, Any]) -> dict[str, Any]:
    formatted = dict(row)
    for col in DECIMAL_COLUMNS:
        value = formatted.get(col)
        if isinstance(value, float):
            # Excel en configuracion ES suele esperar coma decimal.
            formatted[col] = str(value).replace(".", ",")
    return formatted


class _IncrementalWriter:
    """Thread-safe, incremental CSV + JSONL writer."""

    def __init__(self, out_dir: Path, prefix: str) -> None:
        out_dir.mkdir(parents=True, exist_ok=True)
        self.csv_path = out_dir / f"{prefix}.csv"
        self.jsonl_path = out_dir / f"{prefix}.jsonl"
        self._lock = threading.Lock()
        self._row_counter = 0

        with self.csv_path.open("w", encoding="utf-8", newline="") as f:
            csv.DictWriter(f, fieldnames=FIELDNAMES, delimiter=";").writeheader()
        self.jsonl_path.write_text("", encoding="utf-8")

    def write_rows(self, rows: list[dict[str, Any]]) -> None:
        with (
            self._lock,
            self.csv_path.open("a", encoding="utf-8", newline="") as cf,
            self.jsonl_path.open("a", encoding="utf-8") as jf,
        ):
            writer = csv.DictWriter(cf, fieldnames=FIELDNAMES, delimiter=";")
            for row in rows:
                self._row_counter += 1
                full = {"id": self._row_counter, **row}
                writer.writerow(_format_csv_row_for_excel(full))
                jf.write(json.dumps(full, ensure_ascii=False) + "\n")

    @property
    def row_count(self) -> int:
        with self._lock:
            return self._row_counter


def _write_outputs(rows: list[dict[str, Any]], out_dir: Path, prefix: str) -> tuple[Path, Path]:
    """Fallback batch writer (used for final combined file if needed)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    csv_path = out_dir / f"{prefix}.csv"
    jsonl_path = out_dir / f"{prefix}.jsonl"
    rows_with_id: list[dict[str, Any]] = [{"id": idx, **row} for idx, row in enumerate(rows, start=1)]

    with csv_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDNAMES, delimiter=";")
        writer.writeheader()
        for row in rows_with_id:
            writer.writerow(_format_csv_row_for_excel(row))

    with jsonl_path.open("w", encoding="utf-8") as f:
        for row in rows_with_id:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    return csv_path, jsonl_path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run StoryGen matrix (configs x interleavings x llms x temperatures).")
    parser.add_argument(
        "--config-json",
        default=str(Path(__file__).resolve().parent / "storygen_options.json"),
        help="Path to experiments storygen options JSON.",
    )
    parser.add_argument(
        "--judge-model",
        default=os.getenv("JUDGE_MODEL", "gemini-2.5-flash"),
        help="Judge model used by evaluation step.",
    )
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parent / "results"),
        help="Output folder for CSV/JSONL table.",
    )
    parser.add_argument(
        "--out-prefix",
        default=f"storygen_matrix_{_now_slug()}",
        help="Output filename prefix (without extension).",
    )
    parser.add_argument(
        "--max-workers",
        type=int,
        default=None,
        help="Thread count for concurrent runs. Default: min(32, total_runs)",
    )
    parser.add_argument(
        "--max-retries",
        type=int,
        default=6,
        help="Retries per task when hitting transient 429 rate limits.",
    )
    parser.add_argument(
        "--backoff-base-seconds",
        type=float,
        default=0.75,
        help="Base seconds for exponential backoff when retry-after is unavailable.",
    )
    parser.add_argument(
        "--model",
        dest="model_filter",
        default=None,
        help="Run only for this LLM (e.g. gpt-4o-mini). Overrides the LLMS list.",
    )
    parser.add_argument(
        "--config",
        dest="config_filter",
        default=None,
        help="Run only for this config ID (e.g. sg-01). Filters the storygen_options list.",
    )
    parser.add_argument(
        "--per-model-csv",
        action="store_true",
        default=True,
        help="Write a separate CSV/JSONL per model in addition to the combined file (default: True).",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    config_path = Path(args.config_json).resolve()
    out_dir = Path(args.out_dir).resolve()
    options = _load_storygen_options(config_path)

    # Apply --config filter
    if args.config_filter:
        options = [o for o in options if str(o.get("id")) == args.config_filter]
        if not options:
            raise ValueError(f"--config '{args.config_filter}' no coincide con ningún id en storygen_options.json")

    # Apply --model filter
    active_llms = [args.model_filter] if args.model_filter else LLMS
    if args.model_filter and args.model_filter not in LLMS:
        print(f"WARNING: --model '{args.model_filter}' is not in the LLMS list; proceeding anyway.")

    modes = get_modes()
    tasks: list[RunTask] = []

    total_runs = len(options) * len(active_llms) * len(TEMPERATURES) * len(GENERATION_METHODS) * len(STORY_MODES)
    expected_rows = total_runs * len(INTERLEAVINGS)
    print(f"Active LLMS: {active_llms}")
    print(f"Active TEMPERATURES: {TEMPERATURES}")
    print(f"Active GENERATION_METHODS: {GENERATION_METHODS}")
    print(f"Active STORY_MODES: {STORY_MODES}")
    print(f"Total runs planned: {total_runs}")
    print(
        f"Configs: {len(options)} | LLMs: {len(active_llms)} | Temps: {len(TEMPERATURES)} | "
        f"Methods: {len(GENERATION_METHODS)} | Modes: {len(STORY_MODES)} | Interleavings per run: {len(INTERLEAVINGS)}"
    )

    run_idx = 0
    for config in options:
        config_id = str(config.get("id") or "config")
        for mode in STORY_MODES:
            for llm in active_llms:
                for temp in TEMPERATURES:
                    for gen_method in GENERATION_METHODS:
                        run_idx += 1
                        ctx = RunContext(
                            configuracion=f"{config_id}__m{mode}__{llm}__t{temp}__{gen_method}",
                            mode=mode,
                            llm=llm,
                            temperatura=temp,
                            generation_method=gen_method,
                        )
                        tasks.append(RunTask(idx=run_idx, ctx=ctx, config=config))

    max_workers = args.max_workers or min(32, total_runs)
    print(f"Running with max_workers={max_workers}")
    model_semaphores: dict[str, threading.Semaphore] = {}
    for llm in active_llms:
        cap = MODEL_MAX_PARALLEL_BY_LLM.get(llm, max_workers)
        cap = max(1, min(cap, max_workers))
        model_semaphores[llm] = threading.Semaphore(cap)
    print(f"Model caps: { {k: MODEL_MAX_PARALLEL_BY_LLM.get(k, max_workers) for k in active_llms} }")

    # Incremental writers: one combined + one per model
    combined_writer = _IncrementalWriter(out_dir, args.out_prefix)
    model_writers: dict[str, _IncrementalWriter] = {}
    if args.per_model_csv and len(active_llms) > 1:
        for llm in active_llms:
            safe_llm = llm.replace("/", "_").replace(":", "_")
            model_writers[llm] = _IncrementalWriter(out_dir, f"{args.out_prefix}__{safe_llm}")

    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futures = {}
        for task in tasks:
            print(
                f"[{task.idx}/{total_runs}] ENCOLANDO | config={task.ctx.configuracion.split('__')[0]} | "
                f"mode={task.ctx.mode} | llm={task.ctx.llm} | "
                f"temp={task.ctx.temperatura} | method={task.ctx.generation_method}"
            )
            futures[
                executor.submit(
                    _run_single_task,
                    task,
                    judge_model=args.judge_model,
                    modes=modes,
                    max_retries=args.max_retries,
                    backoff_base_seconds=args.backoff_base_seconds,
                    model_semaphores=model_semaphores,
                )
            ] = task

        completed = 0
        for future in as_completed(futures):
            task = futures[future]
            completed += 1
            print(
                f"[{completed}/{total_runs}] FIN | config={task.ctx.configuracion.split('__')[0]} | "
                f"mode={task.ctx.mode} | llm={task.ctx.llm} | "
                f"temp={task.ctx.temperatura} | method={task.ctx.generation_method}"
            )
            try:
                new_rows = future.result()
            except Exception as err:
                new_rows = [_error_row(task.ctx, err)]
                print(f"  ERROR: {err}")

            combined_writer.write_rows(new_rows)
            if task.ctx.llm in model_writers:
                model_writers[task.ctx.llm].write_rows(new_rows)

    print("\nDone.")
    print(f"Combined CSV:  {combined_writer.csv_path}")
    print(f"Combined JSONL: {combined_writer.jsonl_path}")
    print(f"Rows written: {combined_writer.row_count} (expected ~{expected_rows})")
    for llm, writer in model_writers.items():
        print(f"  [{llm}] CSV: {writer.csv_path} ({writer.row_count} rows)")


if __name__ == "__main__":
    main()

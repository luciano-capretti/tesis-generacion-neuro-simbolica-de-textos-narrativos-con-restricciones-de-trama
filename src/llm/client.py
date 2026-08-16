import logging
import time
from typing import Any

from google import genai
from google.genai.types import HttpOptions
from openai import OpenAI

from src.core.config import settings

from .base import SUPPORTED_PROVIDERS, BaseLLMProvider, ChatMessage, LLMCompletion, ProviderName, build_messages
from .gemini_client import GeminiProvider
from .openai_client import OpenAIProvider
from .utils import DEFAULT_LOCAL_BASE_URL

# ──────────────────────────────────────────────────────────────────────────────
# LLM CLIENT · facade multi-proveedor (OpenAI / Gemini / local)
# ──────────────────────────────────────────────────────────────────────────────

logger = logging.getLogger(__name__)

# Etiqueta legible por provider para el cabezal de los logs ([Gemini], etc.).
_PROVIDER_LABEL = {"openai": "OpenAI", "gemini": "Gemini", "local": "Local"}


class ClientLLM:
    """Facade cliente para distintos proveedores de LLM.

    La implementación concreta de cada proveedor está separada en módulos
    """

    def __init__(
        self,
        *,
        provider: ProviderName,
        model: str,
        api_key: str | None = None,
        base_url: str | None = None,
    ):
        if provider not in SUPPORTED_PROVIDERS:
            raise ValueError(f"Proveedor no soportado: {provider}")

        self.provider = provider
        self.model = model
        self.provider_impl = self._resolve_provider(provider=provider, model=model, api_key=api_key, base_url=base_url)

    def generate(
        self,
        prompt: str,
        *,
        system_prompt: str | None = None,
        temperature: float = 0.7,
        max_tokens: int | None = None,
        stream: bool = False,
    ) -> str:
        messages = build_messages(prompt, system_prompt)
        res = self._generate_logged(messages, temperature=temperature, max_tokens=max_tokens, stream=stream)
        return res["text"] or ""

    def generate_completion(
        self,
        prompt: str,
        *,
        system_prompt: str | None = None,
        temperature: float = 0.7,
        max_tokens: int | None = None,
        stream: bool = False,
    ) -> dict[str, Any]:
        """Devuelve LLMCompletion (text + usage + finish_reason)."""
        messages = build_messages(prompt, system_prompt)
        res = self._generate_logged(messages, temperature=temperature, max_tokens=max_tokens, stream=stream)
        # Normalizar a dict mutable (TypedDict puede ser sólo lectura conceptualmente).
        return {
            k: res.get(k)
            for k in ("text", "finish_reason", "prompt_tokens", "completion_tokens", "total_tokens", "raw")
        }

    # ── Logging: UNA línea por llamada (ok/error). El prompt solo en DEBUG. ───

    def _generate_logged(
        self,
        messages: list[ChatMessage],
        *,
        temperature: float,
        max_tokens: int | None,
        stream: bool,
    ) -> LLMCompletion:
        """Llama al provider midiendo latencia y logueando una sola línea (ok/error)."""
        self._log_prompt_debug(messages)
        start = time.perf_counter()
        try:
            res = self.provider_impl.generate(messages, temperature=temperature, max_tokens=max_tokens, stream=stream)
        except Exception as exc:  # noqa: BLE001 — solo para loguear; se re-levanta intacta
            self._log_error(exc, time.perf_counter() - start)
            raise
        self._log_ok(res, time.perf_counter() - start)
        return res

    @property
    def _label(self) -> str:
        return _PROVIDER_LABEL.get(self.provider, self.provider)

    def _log_prompt_debug(self, messages: list[ChatMessage]) -> None:
        # El prompt literal (incluye el cuento) NO se loguea salvo LOG_LEVEL=DEBUG.
        # El guard evita construir el string gigante cuando no se va a emitir.
        if logger.isEnabledFor(logging.DEBUG):
            dump = "\n".join(f"--- {m['role']} ---\n{m['content']}" for m in messages)
            logger.debug("[%s] prompt literal:\n%s", self._label, dump)

    def _log_ok(self, res: LLMCompletion, elapsed: float) -> None:
        tok = res.get("total_tokens")
        finish = res.get("finish_reason")
        logger.info(
            "[%s] %s · ok · %s tok · finish=%s · %.1fs",
            self._label,
            self.model,
            tok if tok is not None else "?",
            finish if finish is not None else "?",
            elapsed,
        )

    def _log_error(self, exc: Exception, elapsed: float) -> None:
        logger.warning("[%s] %s · error · %.1fs · %s", self._label, self.model, elapsed, type(exc).__name__)

    def _resolve_provider(
        self,
        *,
        provider: ProviderName,
        model: str,
        api_key: str | None,
        base_url: str | None,
    ) -> BaseLLMProvider:
        timeout_s = settings.llm_timeout_seconds

        if provider == "openai":
            key = api_key or settings.openai_api_key
            if not key:
                raise RuntimeError("Falta OPENAI_API_KEY")

            resolved_base = base_url or settings.openai_base_url
            if resolved_base:
                openai_client = OpenAI(api_key=key, timeout=float(timeout_s), base_url=resolved_base)
            else:
                openai_client = OpenAI(api_key=key, timeout=float(timeout_s))
            return OpenAIProvider(openai_client, model)

        if provider == "local":
            resolved_base = base_url or settings.local_base_url or DEFAULT_LOCAL_BASE_URL
            token = api_key or settings.local_api_key or "lm-studio"

            local_client = OpenAI(api_key=token, base_url=resolved_base, timeout=float(timeout_s))
            return OpenAIProvider(local_client, model)

        if provider == "gemini":
            key = api_key or settings.gemini_api_key
            if not key:
                raise RuntimeError("Falta GEMINI_API_KEY o GOOGLE_API_KEY")
            # genai usa milisegundos en HttpOptions.timeout.
            gemini_client = genai.Client(
                api_key=key,
                http_options=HttpOptions(timeout=timeout_s * 1000),
            )
            return GeminiProvider(gemini_client, model)

        raise ValueError(f"Proveedor no soportado: {provider}")

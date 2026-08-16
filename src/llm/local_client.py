"""Local/LMStudio provider adapter (alias del OpenAIProvider)."""

from .openai_client import OpenAIProvider as LocalProvider

__all__ = ["LocalProvider"]

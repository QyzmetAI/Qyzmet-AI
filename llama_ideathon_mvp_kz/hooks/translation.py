# -*- coding: utf-8 -*-

"""
Kazakh translation helpers using KazLLM.

Provides a thin wrapper that uses LlamaInfer with a configurable
`models.translator_model` (defaults to `models.llama_model`).
"""
from __future__ import annotations

from typing import Optional

from .utils import load_config
from .llama_infer import LlamaInfer


TRANSLATE_SYSTEM_PROMPT = (
    "Сен кәсіби аудармашысың. Тек қазақ тіліне аудар. Маркдаун құрылымын, нөмірлерді,"
    " маркерлерді және пунктуацияны сақта. Қосымша түсініктеме немесе мәтін қоспа."
)


def translate_to_kazakh(cfg_path: str, text: str, temperature: float = 0.0, top_p: float = 0.9) -> str:
    """Translate arbitrary text to Kazakh using the configured translator model.

    The translator model is taken from `models.translator_model` if present;
    otherwise falls back to `models.llama_model`.
    """
    cfg = load_config(cfg_path)
    translator_model = (
        cfg.get("models", {}).get("translator_model")
        or cfg.get("models", {}).get("llama_model")
    )
    try:
        llm = LlamaInfer(cfg_path, model_id_override=translator_model, logger_name="kazllm_translator")
    except TypeError:
        # Backward-compat: older class without new args
        llm = LlamaInfer(cfg_path)
    prompt = (
        "Төмендегі мәтінді қазақ тіліне аудар. Маркдаун пішімін сақта.\n\n"
        "Мәтін:\n" + text
    )
    out = llm.generate(
        system_prompt=TRANSLATE_SYSTEM_PROMPT,
        user_prompt=prompt,
        max_new_tokens=int(cfg.get("generation", {}).get("max_new_tokens", 1024)),
        temperature=float(temperature),
        top_p=float(top_p),
    )
    return out.strip()


TRANSLATE_TO_RU_SYSTEM_PROMPT = (
    "Ты профессиональный переводчик. Переводи строго на русский язык. Сохраняй структуру"
    " Markdown, нумерацию, маркеры и пунктуацию. Никаких пояснений, только перевод."
)


def translate_to_russian(cfg_path: str, text: str, temperature: float = 0.0, top_p: float = 0.9) -> str:
    """Translate arbitrary text to Russian using the configured translator model (KazLLM)."""
    cfg = load_config(cfg_path)
    translator_model = (
        cfg.get("models", {}).get("translator_model")
        or cfg.get("models", {}).get("llama_model")
    )
    try:
        llm = LlamaInfer(cfg_path, model_id_override=translator_model, logger_name="kazllm_translator")
    except TypeError:
        llm = LlamaInfer(cfg_path)
    prompt = (
        "Переведи следующий текст на русский язык. Сохрани Markdown-разметку.\n\n"
        "Текст:\n" + text
    )
    out = llm.generate(
        system_prompt=TRANSLATE_TO_RU_SYSTEM_PROMPT,
        user_prompt=prompt,
        max_new_tokens=int(cfg.get("generation", {}).get("max_new_tokens", 1024)),
        temperature=float(temperature),
        top_p=float(top_p),
    )
    return out.strip()

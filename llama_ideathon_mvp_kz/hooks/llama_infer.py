
# -*- coding: utf-8 -*-

"""
Инференс Llama (Meta Llama 3 8B Instruct по умолчанию) с 4-bit quantization через bitsandbytes.
"""
from __future__ import annotations

from typing import Dict, Any, Optional
import os
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from .utils import (
    load_config,
    project_paths,
    get_logger,
    detect_device,
    get_local_snapshot_path,
    hf_offline_mode,
)
from .embeddings import _setup_model_caches

try:
    # Optional import; only needed if we have a token to use
    from huggingface_hub import login as hf_login
except Exception:  # pragma: no cover
    hf_login = None


class LlamaInfer:
    def __init__(self, cfg_path: str = "./configs/default.yaml", model_id_override: Optional[str] = None, logger_name: str = "kazllm"):
        self.cfg = load_config(cfg_path)
        self.paths = project_paths(self.cfg)
        # Use a dedicated logger name; default to 'kazllm'
        self.logger = get_logger(logger_name, self.paths.logs_dir)
        self.device = detect_device(self.cfg["runtime"].get("use_gpu", True))
        # Prefer explicit override, then models.answer_model, then legacy models.llama_model
        model_id = (
            model_id_override
            or self.cfg.get("models", {}).get("answer_model")
            or self.cfg.get("models", {}).get("llama_model")
        )

        load_in_4bit = bool(self.cfg["models"].get("llama_load_in_4bit", True))
        quant_config = None
        if load_in_4bit:
            quant_config = BitsAndBytesConfig(
                load_in_4bit=True,
                bnb_4bit_use_double_quant=True,
                bnb_4bit_compute_dtype=torch.bfloat16 if self.device=="cuda" else torch.float32,
                bnb_4bit_quant_type="nf4",
            )
        # Configure local caches so downloads stay under project folder
        cache_paths = _setup_model_caches(self.paths.root)

        # Resolve HF token from env or config
        token = (
            os.environ.get("HF_TOKEN")
            or os.environ.get("HUGGINGFACE_HUB_TOKEN")
            or self.cfg.get("huggingface", {}).get("token")
            or self.cfg.get("runtime", {}).get("hf_token")
            or self.cfg.get("models", {}).get("huggingface_token")
        )

        if token and hf_login is not None:
            try:
                hf_login(token=token)
                self.logger.info("Аутентификация Hugging Face выполнена через предоставленный токен.")
            except Exception:
                # Continue without failing hard; we'll still try to pass token to loaders below
                self.logger.warning("Не удалось выполнить вход в Hugging Face через API. Попытаемся загрузить с токеном.")

        self.logger.info(f"Загрузка модели KazLLM: {model_id} (4bit={load_in_4bit}) на {self.device}")

        def _load_components(local_only: bool) -> None:
            cache_dir = cache_paths["base"]
            model_source = model_id
            tokenizer_source = model_id

            load_kwargs: Dict[str, Any] = {
                "cache_dir": cache_dir,
                "local_files_only": local_only,
            }
            model_kwargs: Dict[str, Any] = {
                "cache_dir": cache_dir,
                "device_map": "auto" if self.device == "cuda" else None,
                "torch_dtype": torch.bfloat16 if self.device == "cuda" else torch.float32,
                "quantization_config": quant_config,
                "local_files_only": local_only,
            }

            if local_only:
                snapshot_path = get_local_snapshot_path(model_id, cache_dir)
                if not snapshot_path:
                    raise FileNotFoundError(
                        f"Локальный снапшот модели {model_id} не найден в {cache_dir}. "
                        "Скачайте модель при наличии сети хотя бы один раз."
                    )
                model_source = snapshot_path
                tokenizer_source = snapshot_path
                load_kwargs.pop("cache_dir", None)
                model_kwargs.pop("cache_dir", None)
                load_kwargs.pop("token", None)
                model_kwargs.pop("token", None)
            else:
                if token:
                    load_kwargs["token"] = token
                    model_kwargs["token"] = token

            with hf_offline_mode(local_only):
                tokenizer_kwargs = dict(load_kwargs)
                model_loader_kwargs = dict(model_kwargs)

                if tokenizer_source != model_id:
                    tokenizer_kwargs.pop("cache_dir", None)
                    tokenizer_kwargs.pop("token", None)
                if model_source != model_id:
                    model_loader_kwargs.pop("cache_dir", None)
                    model_loader_kwargs.pop("token", None)

                try:
                    self.tokenizer = AutoTokenizer.from_pretrained(
                        tokenizer_source,
                        use_fast=True,
                        **tokenizer_kwargs,
                    )
                except TypeError:
                    if token and tokenizer_source == model_id and "token" in tokenizer_kwargs:
                        tokenizer_kwargs.pop("token", None)
                        tokenizer_kwargs["use_auth_token"] = token
                    self.tokenizer = AutoTokenizer.from_pretrained(
                        tokenizer_source,
                        use_fast=True,
                        **tokenizer_kwargs,
                    )

                try:
                    self.model = AutoModelForCausalLM.from_pretrained(
                        model_source,
                        **model_loader_kwargs,
                    )
                except TypeError:
                    if token and model_source == model_id and "token" in model_loader_kwargs:
                        model_loader_kwargs.pop("token", None)
                        model_loader_kwargs["use_auth_token"] = token
                    self.model = AutoModelForCausalLM.from_pretrained(
                        model_source,
                        **model_loader_kwargs,
                    )

        try:
            _load_components(local_only=False)
        except Exception as first_error:
            self.logger.warning(
                "Удалённая загрузка модели не удалась (%s). Пробуем использовать локальный кеш.",
                first_error,
            )
            try:
                _load_components(local_only=True)
                self.logger.info("Модель успешно загружена из локального кеша.")
            except Exception:
                help_msg = (
                    "Не удалось загрузить модель. Убедитесь, что у вашей учетной записи есть доступ к gated-репозиторию "
                    f"{model_id} и выполнена аутентификация.\n"
                    "Варианты аутентификации: \n"
                    "- Выполнить `huggingface-cli login` в терминале\n"
                    "- Установить переменную окружения `HF_TOKEN` со значением вашего токена\n"
                    "- Добавить в configs/default.yaml секцию `huggingface: { token: YOUR_TOKEN }`\n"
                )
                self.logger.error(help_msg)
                raise
        if self.device == "cpu":
            self.model = self.model.to("cpu")

    @torch.no_grad()
    def generate(self, system_prompt: str, user_prompt: str, max_new_tokens: int = 700, temperature: float = 0.2, top_p: float = 0.95) -> str:
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]
        # ChatTemplates поддерживаются у Llama 3; добавляем запасной вариант
        try:
            input_ids = self.tokenizer.apply_chat_template(
                messages, add_generation_prompt=True, return_tensors="pt"
            )
        except Exception:
            # Fallback: simple concatenation if no chat template is present
            prompt_text = (
                f"System:\n{system_prompt}\n\nUser:\n{user_prompt}\n\nAssistant:"
            )
            input_ids = self.tokenizer(prompt_text, return_tensors="pt")["input_ids"]
        input_ids = input_ids.to(self.model.device)
        # Ensure pad_token_id is set to avoid warnings
        if self.tokenizer.pad_token_id is None:
            self.tokenizer.pad_token_id = self.tokenizer.eos_token_id
        if getattr(self.model.config, "pad_token_id", None) is None:
            try:
                self.model.config.pad_token_id = self.tokenizer.pad_token_id
            except Exception:
                pass
        # Compute a safe max_new_tokens based on configured context window
        try:
            ctx_window = int(self.cfg["models"].get("llama_context_window", 8192))
        except Exception:
            ctx_window = 8192
        input_len = int(input_ids.shape[-1])
        budget = max(16, ctx_window - input_len - 8)
        safe_max_new = min(int(max_new_tokens), int(budget))
        # Build attention mask (no padding before generation)
        attention_mask = (input_ids != self.tokenizer.pad_token_id).long()
        out = self.model.generate(
            input_ids=input_ids,
            attention_mask=attention_mask,
            max_new_tokens=safe_max_new,
            do_sample=temperature > 0,
            temperature=temperature,
            top_p=top_p,
            eos_token_id=self.tokenizer.eos_token_id,
            pad_token_id=self.tokenizer.pad_token_id,
        )
        # Decode only generated continuation
        gen_tokens = out[0, input_len:]
        text = self.tokenizer.decode(gen_tokens, skip_special_tokens=True)
        # Fallback: if nothing was generated (can happen if EOS encountered immediately),
        # try a simpler prompt formatting and/or decode the full sequence.
        if not text.strip():
            try:
                prompt_text = (
                    f"System:\n{system_prompt}\n\nUser:\n{user_prompt}\n\nAssistant:"
                )
                fb_input = self.tokenizer(prompt_text, return_tensors="pt")
                fb_ids = fb_input["input_ids"].to(self.model.device)
                fb_mask = fb_input.get("attention_mask")
                if fb_mask is not None:
                    fb_mask = fb_mask.to(self.model.device)
                fb_out = self.model.generate(
                    input_ids=fb_ids,
                    attention_mask=fb_mask,
                    max_new_tokens=max(64, min(512, safe_max_new)),
                    do_sample=temperature > 0,
                    temperature=temperature,
                    top_p=top_p,
                    eos_token_id=self.tokenizer.eos_token_id,
                    pad_token_id=self.tokenizer.pad_token_id,
                )
                fb_text = self.tokenizer.decode(fb_out[0, fb_ids.shape[-1]:], skip_special_tokens=True)
                if fb_text.strip():
                    return fb_text
                # As a last resort, decode full sequence once
                return self.tokenizer.decode(fb_out[0], skip_special_tokens=True)
            except Exception:
                # Decode the full original sequence as a last resort
                try:
                    return self.tokenizer.decode(out[0], skip_special_tokens=True)
                except Exception:
                    return ""
        return text


# -*- coding: utf-8 -*-

"""
Реранкер (BAAI/bge-reranker-v2-m3) на основе cross-encoder.
"""
from __future__ import annotations

from typing import List, Dict, Any, Tuple
import os
import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification
import numpy as np
from .utils import (
    load_config,
    detect_device,
    get_logger,
    project_paths,
    get_local_snapshot_path,
    hf_offline_mode,
)
from .embeddings import _setup_model_caches

class BGEReranker:
    def __init__(self, cfg_path: str = "./configs/default.yaml"):
        cfg = load_config(cfg_path)
        self.cfg = cfg
        self.paths = project_paths(cfg)
        self.device = detect_device(cfg["runtime"].get("use_gpu", True))
        self.logger = get_logger("reranker", self.paths.logs_dir)
        model_id = cfg["models"]["reranker_model"]
        self.logger.info(f"Загрузка реранкера: {model_id} на {self.device}")
        # Ensure caches are in a writable project folder
        cache_paths = _setup_model_caches(self.paths.root)

        token = (
            os.environ.get("HF_TOKEN")
            or os.environ.get("HUGGINGFACE_HUB_TOKEN")
            or cfg.get("huggingface", {}).get("token")
            or cfg.get("runtime", {}).get("hf_token")
            or cfg.get("models", {}).get("huggingface_token")
        )

        snapshot_path = get_local_snapshot_path(model_id, cache_paths["base"])
        local_only = snapshot_path is not None
        source = snapshot_path or model_id

        tokenizer_kwargs: Dict[str, Any] = {"use_fast": True}
        model_kwargs: Dict[str, Any] = {
            "torch_dtype": torch.float16 if self.device == "cuda" else torch.float32,
            # Избегаем meta-тензоров при офлайн-загрузке
            "low_cpu_mem_usage": False,
        }

        if local_only:
            tokenizer_kwargs["cache_dir"] = None
            model_kwargs["cache_dir"] = None
        else:
            tokenizer_kwargs["cache_dir"] = cache_paths["base"]
            model_kwargs["cache_dir"] = cache_paths["base"]
            if token:
                tokenizer_kwargs["token"] = token
                model_kwargs["token"] = token

        with hf_offline_mode(local_only):
            self.tokenizer = AutoTokenizer.from_pretrained(source, **tokenizer_kwargs)
            try:
                self.model = AutoModelForSequenceClassification.from_pretrained(
                    source,
                    **model_kwargs,
                )
            except TypeError:
                if token and not local_only and "token" in model_kwargs:
                    model_kwargs.pop("token", None)
                    model_kwargs["use_auth_token"] = token
                self.model = AutoModelForSequenceClassification.from_pretrained(
                    source,
                    **model_kwargs,
                )
        if local_only and token:
            tokenizer_kwargs.pop("token", None)
            model_kwargs.pop("token", None)
        self.model.to(self.device)
        self.model.eval()

    @torch.no_grad()
    def score(self, query: str, passages: List[str], batch_size: int = 16) -> np.ndarray:
        scores = []
        for i in range(0, len(passages), batch_size):
            batch = passages[i:i+batch_size]
            pairs = [[query, p] for p in batch]
            enc = self.tokenizer(pairs, padding=True, truncation=True, max_length=512, return_tensors="pt")
            enc = {k: v.to(self.device) for k, v in enc.items()}
            out = self.model(**enc).logits.squeeze(-1)
            scores.append(out.detach().float().cpu().numpy())
        return np.concatenate(scores, axis=0)

def rerank_results(query: str, items: List[Dict[str, Any]], text_key: str = "chunk_text", top_k: int = 10, cfg_path: str = "./configs/default.yaml") -> List[Dict[str, Any]]:
    rr = BGEReranker(cfg_path)
    passages = [it[text_key] for it in items]
    sc = rr.score(query, passages)
    for i, s in enumerate(sc):
        items[i]["rerank_score"] = float(s)
    items = sorted(items, key=lambda x: x["rerank_score"], reverse=True)
    return items[:top_k]

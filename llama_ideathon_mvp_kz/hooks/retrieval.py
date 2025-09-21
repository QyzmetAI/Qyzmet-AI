
# -*- coding: utf-8 -*-

"""
Комбинированный ретривер: FAISS (bge-m3) + cross-encoder reranker (bge-reranker-v2-m3).
"""
from __future__ import annotations

from typing import Dict, Any, List
import pandas as pd
from .utils import load_config, project_paths, get_logger
from .embeddings import _setup_model_caches
from .embeddings import search as embed_search, load_index
from .reranker import rerank_results

def retrieve(cfg_path: str, query: str, top_k_embed: int = None, top_k_rerank: int = None) -> List[Dict[str, Any]]:
    cfg = load_config(cfg_path)
    paths = project_paths(cfg)
    logger = get_logger("retrieval", paths.logs_dir)
    # Ensure HF caches point to the writable notebooks/data/models_cache
    _setup_model_caches(paths.root)

    k1 = top_k_embed or int(cfg["retrieval"]["top_k_embed"])
    k2 = top_k_rerank or int(cfg["retrieval"]["top_k_rerank"])

    try:
        # эмбеддинговый поиск
        res_df = embed_search(cfg_path, query, top_k=k1)
    except Exception as exc:
        logger.warning("Ретривер недоступен (%s). Продолжаем без контекста.", exc)
        return []

    items = res_df.to_dict("records")
    
    # реранк
    try:
        reranked = rerank_results(query, items, text_key="chunk_text", top_k=k2, cfg_path=cfg_path)
    except Exception as exc:
        logger.warning("Реранкер недоступен (%s). Используем немедленно найденные сниппеты.", exc)
        reranked = items
    # Дедуп по (doc_code, article_num) с сохранением порядка
    seen = set()
    deduped = []
    for it in reranked:
        key = (str(it.get("doc_code")), str(it.get("article_num")))
        if key in seen:
            continue
        seen.add(key)
        deduped.append(it)
    return deduped

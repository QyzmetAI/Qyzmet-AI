
# -*- coding: utf-8 -*-

"""
Генерация эмбеддингов (BAAI/bge-m3), построение FAISS-индекса и поиск.
"""
from __future__ import annotations

import os
import json
import faiss
import gc
import numpy as np
import pandas as pd
from typing import List, Dict, Any, Tuple

from tqdm.auto import tqdm

from .utils import (
    load_config,
    project_paths,
    get_logger,
    ensure_dir,
    detect_device,
    get_local_snapshot_path,
    hf_offline_mode,
)


def _setup_model_caches(root_dir: str) -> dict:
    """Configure all Hugging Face/Transformers/SentenceTransformers caches inside the project.

    Preference order (first hit wins):
    1. `HF_CACHE_DIR` env var if set (explicit override)
    2. `MODELS_CACHE_DIR` env var if set (legacy override)
    3. `<root_dir>/hf_cache` (e.g. `./data/hf_cache`)
    4. Fallback: `<repo_root>/notebooks/data/models_cache`

    Also disables optional `hf_transfer` fast downloader to avoid requiring
    the extra package when the env variable is enabled upstream.
    """
    # Determine repo root from this file
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

    # Choose base dir
    base = os.environ.get("HF_CACHE_DIR") or os.environ.get("MODELS_CACHE_DIR")
    if not base:
        # Prefer project data folder by default
        base = os.path.join(os.path.abspath(root_dir), "hf_cache")
        # As a last resort, fallback to historical notebooks cache path
        if not base:
            base = os.path.join(repo_root, "notebooks", "data", "models_cache")
    base = os.path.abspath(base)
    hf_home = os.path.join(base, "huggingface")
    hub_cache = os.path.join(hf_home, "hub")
    tr_cache = os.path.join(base, "transformers")
    st_home = os.path.join(base, "sentence-transformers")
    ds_cache = os.path.join(base, "datasets")

    # Ensure directories exist
    for d in (base, hf_home, hub_cache, tr_cache, st_home, ds_cache):
        ensure_dir(d)

    # Set env vars to keep all libraries aligned
    os.environ["HF_HOME"] = hf_home
    os.environ["HUGGINGFACE_HUB_CACHE"] = hub_cache
    os.environ["TRANSFORMERS_CACHE"] = tr_cache
    os.environ["SENTENCE_TRANSFORMERS_HOME"] = st_home
    os.environ["HF_DATASETS_CACHE"] = ds_cache
    # Avoid requiring `hf_transfer` even if enabled upstream
    os.environ["HF_HUB_ENABLE_HF_TRANSFER"] = "0"

    return {
        "base": base,
        "hf_home": hf_home,
        "hub_cache": hub_cache,
        "transformers_cache": tr_cache,
        "sentence_transformers_home": st_home,
        "datasets_cache": ds_cache,
    }

def load_articles_df(parsed_dir: str) -> pd.DataFrame:
    rows = []
    for fn in os.listdir(parsed_dir):
        if not fn.endswith(".articles.jsonl"):
            continue
        doc_code = fn.split(".")[0]
        with open(os.path.join(parsed_dir, fn), "r", encoding="utf-8") as f:
            for line in f:
                a = json.loads(line)
                a["doc_code"] = doc_code
                rows.append(a)
    df = pd.DataFrame(rows)
    # Нормализуем текст для эмбеддинга
    df["chunk_text"] = df["text"].astype(str)
    df["title"] = df["article_title"].fillna("").astype(str)
    df["id"] = np.arange(len(df), dtype=np.int64)
    return df


def _free_cuda_memory() -> None:
    """Best-effort Python and CUDA memory cleanup.

    Safe to call multiple times; ignores errors if CUDA is unavailable.
    """
    try:
        gc.collect()
        import torch  # local import to avoid hard dep at import time
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
            # Collect inter-process handles that can pin memory in rare cases
            try:
                torch.cuda.ipc_collect()
            except Exception:
                pass
    except Exception:
        pass

 

def build_embeddings(cfg_path: str = "./configs/default.yaml") -> Dict[str, Any]:
    cfg = load_config(cfg_path)
    paths = project_paths(cfg)
    logger = get_logger("embeddings", paths.logs_dir)

    df = load_articles_df(paths.parsed_dir)
    logger.info(f"Статей для эмбеддинга: {len(df)}")

    # Setup caches before model initialization
    cache_paths = _setup_model_caches(paths.root)
    # Proactively clear any leftover CUDA memory from previous runs
    _free_cuda_memory()
    device = detect_device(cfg["runtime"].get("use_gpu", True))
    model_name = cfg["models"]["embed_model"]
    batch_size = int(cfg["runtime"].get("batch_size_embed", 128))
    logger.info(f"Загрузка эмбеддинг-модели: {model_name} на {device}")

    token = (
        os.environ.get("HF_TOKEN")
        or os.environ.get("HUGGINGFACE_HUB_TOKEN")
        or cfg.get("huggingface", {}).get("token")
        or cfg.get("runtime", {}).get("hf_token")
        or cfg.get("models", {}).get("huggingface_token")
    )

    snapshot_path = get_local_snapshot_path(model_name, cache_paths["base"])
    if not snapshot_path:
        raise FileNotFoundError(
            f"Локальный снапшот модели эмбеддингов {model_name} не найден в {cache_paths['base']}. "
            "Скачайте модель при наличии сети перед офлайн-запуском."
        )

    from sentence_transformers import SentenceTransformer

    st_kwargs: Dict[str, Any] = {"device": device, "cache_folder": None}
    if token:
        st_kwargs["use_auth_token"] = token

    with hf_offline_mode(True):
        model = SentenceTransformer(snapshot_path, **st_kwargs)
    # Cap sequence length to avoid excessive attention memory (defaults vary)
    try:
        if getattr(model, "max_seq_length", None) is not None:
            model.max_seq_length = 512
    except Exception:
        pass
    # Рекомендация BGE: нормализовать
    texts = df["chunk_text"].tolist()
    vecs = []
    for i in tqdm(range(0, len(texts), batch_size), desc="Encoding"):
        batch = texts[i:i+batch_size]
        emb = model.encode(batch, normalize_embeddings=True, show_progress_bar=False)
        vecs.append(emb.astype("float32"))
        # Cleanup temporaries and clear caches to avoid memory buildup
        del emb, batch
        gc.collect()
        if device == "cuda":
            try:
                import torch
                torch.cuda.empty_cache()
            except Exception:
                pass
    X = np.vstack(vecs)  # (N, D)
    logger.info(f"Матрица эмбеддингов: {X.shape}")

    # FAISS index IP (cosine через нормализацию)
    dim = X.shape[1]
    index = faiss.IndexFlatIP(dim)
    index.add(X)

    ensure_dir(paths.embeddings_dir)
    ensure_dir(paths.index_dir)

    # Сохраняем
    emb_path = os.path.join(paths.embeddings_dir, "articles.parquet")
    df_out = df[["id", "doc_code", "section", "chapter", "article_num", "article_title", "chunk_text", "page_start", "page_end"]]
    # Write parquet via pyarrow directly to avoid pandas/pyarrow engine issues
    try:
        import pyarrow as pa
        import pyarrow.parquet as pq
        table = pa.Table.from_pandas(df_out, preserve_index=False)
        pq.write_table(table, emb_path)
    except Exception:
        # Fallback to pandas if pyarrow write fails for any reason
        df_out.to_parquet(emb_path, index=False)

    faiss_path = os.path.join(paths.index_dir, "bge_m3.faiss")
    faiss.write_index(index, faiss_path)

    meta = {
        "embeddings_path": emb_path,
        "faiss_index_path": faiss_path,
        "model": model_name,
        "rows": int(len(df)),
        "dim": int(dim),
    }
    with open(os.path.join(paths.index_dir, "index_meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    logger.info(f"Индекс сохранен: {faiss_path}")
    # Explicitly release model and clear CUDA cache
    try:
        del model
    except Exception:
        pass
    _free_cuda_memory()
    return meta

def load_index(paths) -> Tuple[faiss.Index, pd.DataFrame, Dict[str, Any]]:
    index = faiss.read_index(os.path.join(paths.index_dir, "bge_m3.faiss"))
    # Read parquet via pyarrow to avoid pandas parquet engine import path
    emb_fp = os.path.join(paths.embeddings_dir, "articles.parquet")
    try:
        import pyarrow.parquet as pq
        df = pq.read_table(emb_fp).to_pandas()
    except Exception:
        df = pd.read_parquet(emb_fp)
    with open(os.path.join(paths.index_dir, "index_meta.json"), "r", encoding="utf-8") as f:
        meta = json.load(f)
    return index, df, meta

def search(cfg_path: str, query: str, top_k: int = 50) -> pd.DataFrame:
    cfg = load_config(cfg_path)
    paths = project_paths(cfg)
    logger = get_logger("embeddings", paths.logs_dir)

    try:
        index, df, meta = load_index(paths)
    except Exception:
        logger.warning("FAISS индекс не найден или повреждён. Запускаю пересборку эмбеддингов.")
        build_embeddings(cfg_path)
        index, df, meta = load_index(paths)

    # Setup caches first; then detect device and encoder model
    cache_paths = _setup_model_caches(paths.root)
    _free_cuda_memory()
    device = detect_device(cfg["runtime"].get("use_gpu", True))
    from sentence_transformers import SentenceTransformer

    token = (
        os.environ.get("HF_TOKEN")
        or os.environ.get("HUGGINGFACE_HUB_TOKEN")
        or cfg.get("huggingface", {}).get("token")
        or cfg.get("runtime", {}).get("hf_token")
        or cfg.get("models", {}).get("huggingface_token")
    )

    snapshot_path = get_local_snapshot_path(cfg["models"]["embed_model"], cache_paths["base"])
    if not snapshot_path:
        raise FileNotFoundError(
            f"Локальный снапшот модели эмбеддингов {cfg['models']['embed_model']} отсутствует."
        )

    st_kwargs: Dict[str, Any] = {"device": device, "cache_folder": None}
    if token:
        st_kwargs["use_auth_token"] = token

    with hf_offline_mode(True):
        model = SentenceTransformer(snapshot_path, **st_kwargs)
    try:
        if getattr(model, "max_seq_length", None) is not None:
            model.max_seq_length = 512
    except Exception:
        pass
    q_vec = model.encode([query], normalize_embeddings=True).astype("float32")
    scores, idxs = index.search(q_vec, top_k)  # cosine sim из-за нормализации
    idxs = idxs[0]
    scores = scores[0]

    res = df.iloc[idxs].copy()
    res["score"] = scores
    try:
        del model
    except Exception:
        pass
    _free_cuda_memory()
    return res

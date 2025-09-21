
# -*- coding: utf-8 -*-

"""
Вспомогательные утилиты: конфиг, логирование, путь хранения, детекция GPU.
"""
from __future__ import annotations

import os
import re
import sys
import json
import yaml
import time
import math
import shutil
import logging
from logging.handlers import RotatingFileHandler
from dataclasses import dataclass
from typing import Any, Dict, Optional

from contextlib import contextmanager

import huggingface_hub.constants as hf_constants
import transformers.utils.hub as tr_hub

import pathlib

__all__ = [
    "load_config",
    "ensure_dir",
    "slugify",
    "get_logger",
    "project_paths",
    "detect_device",
    "get_local_snapshot_path",
    "hf_offline_mode",
]

def get_local_snapshot_path(model_id: str, cache_base: str) -> Optional[str]:
    safe_id = model_id.replace('/', '--')
    model_root = os.path.join(os.path.abspath(cache_base), f"models--{safe_id}")
    snapshots_dir = os.path.join(model_root, "snapshots")

    if not os.path.isdir(snapshots_dir):
        return None

    commit: Optional[str] = None
    ref_path = os.path.join(model_root, "refs", "main")
    try:
        if os.path.isfile(ref_path):
            with open(ref_path, "r", encoding="utf-8") as ref_file:
                commit = ref_file.read().strip()
    except Exception:
        commit = None

    candidates = []
    if commit:
        candidates.append(commit)

    try:
        for entry in sorted(os.listdir(snapshots_dir)):
            if entry not in candidates:
                candidates.append(entry)
    except Exception:
        pass

    for candidate in candidates:
        candidate_path = os.path.join(snapshots_dir, candidate)
        if os.path.isdir(candidate_path):
            return candidate_path

    return None


@contextmanager
def hf_offline_mode(enabled: bool):
    if not enabled:
        yield
        return

    snapshot_env: Dict[str, Optional[str]] = {}
    for var in ("TRANSFORMERS_OFFLINE", "HF_HUB_OFFLINE"):
        snapshot_env[var] = os.environ.get(var)
        os.environ[var] = "1"

    snapshot_flags = hf_constants.HF_HUB_OFFLINE, tr_hub._is_offline_mode
    hf_constants.HF_HUB_OFFLINE = True
    tr_hub._is_offline_mode = True

    try:
        yield
    finally:
        hf_constants.HF_HUB_OFFLINE, tr_hub._is_offline_mode = snapshot_flags
        for var, value in snapshot_env.items():
            if value is None:
                os.environ.pop(var, None)
            else:
                os.environ[var] = value

def load_config(path: str = "./configs/default.yaml") -> Dict[str, Any]:
    with open(path, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)

def ensure_dir(d: str) -> None:
    os.makedirs(d, exist_ok=True)

def slugify(text: str, delim: str = "_") -> str:
    """
    Примитивный слагаифай: латиница, цифры, дефис/нижнее подчеркивание.
    """
    text = text.strip().lower()
    text = re.sub(r"\s+", delim, text)
    text = re.sub(r"[^a-z0-9_\-]+", "", text)
    return text

def get_logger(name: str, log_dir: str = "./data/logs", level=logging.INFO) -> logging.Logger:
    ensure_dir(log_dir)
    logger = logging.getLogger(name)
    logger.setLevel(level)
    if not logger.handlers:
        log_path = os.path.join(log_dir, f"{name}.log")
        handler = RotatingFileHandler(log_path, maxBytes=5_000_000, backupCount=2, encoding="utf-8")
        fmt = logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s")
        handler.setFormatter(fmt)
        logger.addHandler(handler)
        # консоль
        sh = logging.StreamHandler(sys.stdout)
        sh.setFormatter(fmt)
        logger.addHandler(sh)
    return logger

@dataclass
class ProjectPaths:
    root: str
    pdf_dir: str
    parsed_dir: str
    embeddings_dir: str
    index_dir: str
    logs_dir: str

def project_paths(cfg: Dict[str, Any]) -> ProjectPaths:
    root = cfg["storage"]["root_dir"]
    pp = ProjectPaths(
        root=root,
        pdf_dir=os.path.abspath(cfg["storage"]["pdf_dir"]),
        parsed_dir=os.path.abspath(cfg["storage"]["parsed_dir"]),
        embeddings_dir=os.path.abspath(cfg["storage"]["embeddings_dir"]),
        index_dir=os.path.abspath(cfg["storage"]["index_dir"]),
        logs_dir=os.path.abspath(cfg["storage"]["logs_dir"]),
    )
    for p in [pp.pdf_dir, pp.parsed_dir, pp.embeddings_dir, pp.index_dir, pp.logs_dir]:
        ensure_dir(p)
    return pp

def detect_device(use_gpu: bool = True) -> str:
    if not use_gpu:
        return "cpu"
    try:
        import torch
        if torch.cuda.is_available():
            return "cuda"
    except Exception:
        pass
    return "cpu"

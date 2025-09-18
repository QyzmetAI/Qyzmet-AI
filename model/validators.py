"""Базовые валидации входных данных для сайдкара."""
from __future__ import annotations

import re
from typing import Dict, List, Sequence

LANG_CHOICES = {"ru", "kz"}
_MARKER_PATTERN = re.compile(r"^\[[A-Z]+(?::\d+)?\]$")


def validate_lang(value: str) -> str:
    if value not in LANG_CHOICES:
        raise ValueError("Недопустимый язык")
    return value


def normalize_markers(markers: Sequence[str]) -> List[str]:
    seen = set()
    ordered: List[str] = []
    for marker in markers:
        if not _MARKER_PATTERN.match(marker):
            raise ValueError("Недопустимый маркер")
        if marker in seen:
            continue
        seen.add(marker)
        ordered.append(marker)
    return ordered


def ensure_schema_matches(expected: Dict[str, object], actual: Dict[str, object]) -> Dict[str, object]:
    if actual.get("$schema") != expected.get("$schema"):
        raise ValueError("Неверный $schema")
    for key in ("type", "required", "properties"):
        if actual.get(key) != expected.get(key):
            raise ValueError(f"Неверное поле схемы: {key}")
    return actual

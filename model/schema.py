"""JSON схемы для ответов модели."""
from __future__ import annotations

import copy
from typing import Any, Dict

RESPONSE_JSON_SCHEMA: Dict[str, Any] = {
    "$schema": "http://json-schema.org/draft-07/schema#",
    "type": "object",
    "required": ["answer_markdown", "citations"],
    "additionalProperties": False,
    "properties": {
        "answer_markdown": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40000,
        },
        "citations": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["doc_code", "doc_name"],
                "additionalProperties": False,
                "properties": {
                    "doc_code": {"type": "string", "maxLength": 128},
                    "doc_name": {"type": "string", "maxLength": 512},
                    "effective_from": {"type": "string"},
                    "article_num": {"type": "string"},
                    "article_title": {"type": "string"},
                    "pages": {
                        "type": "array",
                        "items": {
                            "type": "integer",
                            "minimum": 0,
                        },
                        "minItems": 0,
                        "maxItems": 2,
                    },
                    "score": {"type": "number", "minimum": 0},
                },
            },
        },
    },
}


def get_response_schema() -> Dict[str, Any]:
    """Возвращает копию схемы для изоляции модификаций."""
    return copy.deepcopy(RESPONSE_JSON_SCHEMA)

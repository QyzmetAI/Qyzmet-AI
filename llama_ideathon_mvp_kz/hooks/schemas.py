# -*- coding: utf-8 -*-

"""
Pydantic schemas for generation results and citations.
"""
from __future__ import annotations

from typing import List, Optional
from pydantic import BaseModel, Field, validator


class Citation(BaseModel):
    doc_code: str = Field(..., description="Document code from Adilet, e.g., K2000000350")
    article_num: str = Field(..., description="Article number as string")
    pages: List[int] = Field(..., min_items=2, max_items=2, description="[start, end] page numbers")
    score: Optional[float] = Field(None, description="Reranker or retrieval score")
    doc_name: Optional[str] = Field(None, description="Human-readable document title")
    effective_from: Optional[str] = Field(None, description="Date the document became effective")
    article_title: Optional[str] = Field(None, description="Article title if available")

    @validator("pages", pre=True)
    def _ensure_two_ints(cls, v):  # noqa: N805
        if isinstance(v, (list, tuple)):
            if len(v) >= 2:
                a, b = v[0], v[1]
                try:
                    return [int(a), int(b)]
                except Exception:
                    pass
        # Fallback to [0,0]
        return [0, 0]


class Answer(BaseModel):
    answer_markdown: str
    citations: List[Citation]
    # Optional Kazakh translation of the answer text
    answer_markdown_kk: Optional[str] = None

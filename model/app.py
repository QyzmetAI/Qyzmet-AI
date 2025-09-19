"""FastAPI приложение для модельного сайдкара."""
from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel, Field, conlist, constr, validator

from schema import get_response_schema
from schema import RESPONSE_JSON_SCHEMA
from validators import ensure_schema_matches, normalize_markers, validate_lang

INFER_TIMEOUT_SECONDS = 55.0

app = FastAPI(title="QyzmetAI Model Sidecar", version="0.1.0")

# Телеметрия (не падает при отсутствии зависимостей)
try:
    from telemetry import setup as telemetry_setup

    telemetry_setup(app)
except Exception:
    pass


class TemplateSpec(BaseModel):
    front_matter: Optional[Dict[str, Any]] = None
    markdown: Optional[str] = Field(default=None, max_length=40000)

    @validator("markdown")
    def _strip_markdown(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Пустой markdown")
        return cleaned


class InferenceRequest(BaseModel):
    prompt: constr(strip_whitespace=True, min_length=1, max_length=40000)
    lang: str
    template_spec: Optional[TemplateSpec] = None
    mentor_mode: bool = False
    max_tokens: int = Field(default=2048, ge=16, le=4096)
    temperature: float = Field(default=0.2, ge=0.0, le=1.0)
    response_schema: Dict[str, Any] = Field(default_factory=get_response_schema)
    markers_allowed: List[str] = Field(default_factory=list)

    _validate_lang = validator("lang", allow_reuse=True)(validate_lang)

    @validator("markers_allowed", allow_reuse=True)
    def _normalize_markers(cls, markers: List[str]) -> List[str]:
        return normalize_markers(markers)

    @validator("response_schema", allow_reuse=True)
    def _ensure_schema(cls, value: Dict[str, Any]) -> Dict[str, Any]:
        ensure_schema_matches(RESPONSE_JSON_SCHEMA, value)
        return value


class Citation(BaseModel):
    doc_code: constr(strip_whitespace=True, min_length=1, max_length=128)
    doc_name: constr(strip_whitespace=True, min_length=1, max_length=512)
    effective_from: Optional[str] = None
    article_num: Optional[str] = None
    article_title: Optional[str] = None
    pages: Optional[conlist(int, min_items=0, max_items=2)] = None
    score: Optional[float] = Field(default=None, ge=0)


class InferenceResponse(BaseModel):
    answer_markdown: constr(strip_whitespace=True, min_length=1, max_length=40000)
    citations: List[Citation] = Field(default_factory=list)


async def _simulate_generation(payload: InferenceRequest) -> InferenceResponse:
    reply_lines = [
        "Демонстрационный ответ модели.",
        "Эндпоинт /infer готов к интеграции.",
    ]
    return InferenceResponse(answer_markdown="\n\n".join(reply_lines), citations=[])


@app.post("/infer", response_model=InferenceResponse, response_model_exclude_none=True)
async def infer(payload: InferenceRequest) -> InferenceResponse:
    try:
        return await asyncio.wait_for(_simulate_generation(payload), timeout=INFER_TIMEOUT_SECONDS)
    except asyncio.TimeoutError as exc:
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail="Превышено время генерации") from exc


@app.get("/healthz")
async def healthz() -> Dict[str, str]:
    return {"status": "ok"}

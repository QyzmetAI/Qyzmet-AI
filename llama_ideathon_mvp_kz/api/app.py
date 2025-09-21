# -*- coding: utf-8 -*-

from threading import Lock
from typing import Any, Dict, List, Optional

from fastapi import FastAPI
from pydantic import BaseModel, Field, validator

from hooks.embeddings import build_embeddings
from hooks.generation import answer, SYSTEM_PROMPT_RU
from hooks.llama_infer import LlamaInfer
from hooks.pdf_structures import parse_all_pdfs
from hooks.retrieval import retrieve
from hooks.schemas import Answer as AnswerModel

CONFIG_PATH = "./configs/default.yaml"


class AskRequest(BaseModel):
    question: str
    top_k_embed: Optional[int] = None
    top_k_rerank: Optional[int] = None


class TemplateSpecPayload(BaseModel):
    front_matter: Optional[Dict[str, Any]] = None
    markdown: Optional[str] = None


class InferRequest(BaseModel):
    prompt: str
    lang: str
    template_spec: Optional[TemplateSpecPayload] = None
    mentor_mode: bool = False
    max_tokens: Optional[int] = None
    temperature: Optional[float] = None
    response_schema: Optional[Dict[str, Any]] = None
    markers_allowed: Optional[List[str]] = None
    top_k_embed: Optional[int] = None
    top_k_rerank: Optional[int] = None

    @validator("lang")
    def _normalize_lang(cls, value: str) -> str:  # noqa: N805
        normalized = value.strip().lower()
        if normalized not in {"ru", "kz"}:
            raise ValueError("lang must be 'ru' or 'kz'")
        return normalized


class CitationPayload(BaseModel):
    doc_code: str
    doc_name: str
    effective_from: Optional[str] = None
    article_num: Optional[str] = None
    article_title: Optional[str] = None
    pages: List[int] = Field(default_factory=lambda: [0, 0])
    score: Optional[float] = None


class InferResponse(BaseModel):
  answer_markdown: str
  citations: List[CitationPayload]


class SimpleInferRequest(BaseModel):
    prompt: str
    lang: str


class SimpleInferResponse(BaseModel):
    answer_markdown: str


class LlamaEngine:
    _lock = Lock()
    _instance: Optional[LlamaInfer] = None

    @classmethod
    def get(cls) -> LlamaInfer:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    try:
                        cls._instance = LlamaInfer(CONFIG_PATH, logger_name="llama_answer")
                    except TypeError:
                        cls._instance = LlamaInfer(CONFIG_PATH)
        return cls._instance


app = FastAPI(title="KazLLM RAG API", version="0.4.0")


def _clean_str(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def _clean_optional_str(value: Any) -> Optional[str]:
    if value is None:
        return None
    text = str(value).strip()
    return text if text else None


def _normalize_pages(raw: Any) -> List[int]:
    if isinstance(raw, (list, tuple)) and len(raw) >= 2:
        try:
            return [int(raw[0]), int(raw[1])]
        except Exception:
            return [0, 0]
    return [0, 0]


def normalize_answer_payload(raw: Dict[str, Any]) -> Dict[str, Any]:
    answer_text = _clean_str(raw.get("answer_markdown"))
    citations_raw = raw.get("citations") or []
    citations: List[Dict[str, Any]] = []

    for item in citations_raw:
        doc_code = _clean_str(item.get("doc_code"))
        doc_name = _clean_str(item.get("doc_name"))

        if not doc_code or not doc_name:
            continue

        payload: Dict[str, Any] = {
            "doc_code": doc_code,
            "doc_name": doc_name,
        }

        article_num = _clean_optional_str(item.get("article_num"))
        if article_num:
            payload["article_num"] = article_num

        article_title = _clean_optional_str(item.get("article_title"))
        if article_title:
            payload["article_title"] = article_title

        effective_from = _clean_optional_str(item.get("effective_from"))
        if effective_from:
            payload["effective_from"] = effective_from

        pages_source = item.get("pages")
        if isinstance(pages_source, (list, tuple)) and len(pages_source) >= 2:
            pages = _normalize_pages(pages_source)
            payload["pages"] = pages

        score = item.get("score")
        if isinstance(score, (int, float)) and score >= 0:
            payload["score"] = float(score)

        citations.append(payload)

    return {
        "answer_markdown": answer_text,
        "citations": citations,
    }


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.post("/ingest/parse")
def ingest_parse() -> Dict[str, Any]:
    out = parse_all_pdfs(CONFIG_PATH)
    return {"parsed": out}


@app.post("/ingest/embed")
def ingest_embed() -> Dict[str, Any]:
    meta = build_embeddings(CONFIG_PATH)
    return {"meta": meta}


@app.post("/retrieval")
def api_retrieval(req: AskRequest) -> Dict[str, Any]:
    items = retrieve(CONFIG_PATH, req.question, req.top_k_embed, req.top_k_rerank)
    return {"items": items}


@app.post("/generate", response_model=AnswerModel)
def api_generate(req: AskRequest) -> AnswerModel:
    raw = answer(CONFIG_PATH, req.question, req.top_k_embed, req.top_k_rerank, llm=LlamaEngine.get())
    payload = normalize_answer_payload(raw)
    return AnswerModel(**payload)


@app.post("/infer", response_model=InferResponse)
def api_infer(req: InferRequest) -> InferResponse:
    template_spec = req.template_spec.dict(exclude_none=True) if req.template_spec else None
    raw = answer(
        CONFIG_PATH,
        req.prompt,
        req.top_k_embed,
        req.top_k_rerank,
        target_lang=req.lang,
        template_spec=template_spec,
        mentor_mode=req.mentor_mode,
        markers_allowed=req.markers_allowed,
        max_new_tokens=req.max_tokens,
        temperature=req.temperature,
        llm=LlamaEngine.get(),
    )
    payload = normalize_answer_payload(raw)
    return InferResponse(**payload)


@app.post("/infer/simple", response_model=SimpleInferResponse)
def api_infer_simple(req: SimpleInferRequest) -> SimpleInferResponse:
    llm = LlamaEngine.get()
    text = llm.generate(
        system_prompt=SYSTEM_PROMPT_RU,
        user_prompt=req.prompt,
        max_new_tokens=700,
        temperature=0.2,
        top_p=0.95,
    )
    return SimpleInferResponse(answer_markdown=text.strip())

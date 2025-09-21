
# -*- coding: utf-8 -*-

"""
Сборка промпта и генерация ответа с цитированием.
"""
from __future__ import annotations

from typing import List, Dict, Any, Optional, Tuple
import os
import re
import json
import textwrap

from .utils import load_config, project_paths
from .embeddings import _setup_model_caches
from .llama_infer import LlamaInfer
from .translation import translate_to_kazakh, translate_to_russian
from .retrieval import retrieve
from .schemas import Answer as AnswerModel, Citation as CitationModel

SYSTEM_PROMPT_RU = """Ты — «Цифровой наставник акимата Астаны». Отвечай на языке запроса (русский),
вежливо, кратко и по делу. Всегда опирайся на нормы из предоставленных источников и
показывай цитаты (с указанием: КОДЕКС, статья, диапазон страниц). Если уверенности
недостаточно — явно укажи, что требуется проверка у юриста/HR. Не придумывай нормы."""

SYSTEM_PROMPT_KK = """Сен — «Астана әкімі аппаратының цифрлық кеңесшісісің». Сұрау тіліне сай (қазақша)
әдепті, нақты әрі қысқа жауап бер. Әрдайым берілген дереккөздердегі нормаларға сүйеніп,
дәйексөздер көрсет (КОДЕКС, бап, бет ауқымы). Егер сенімді емес болсаң — заңгерге/HR-ға
жүгіну керегін анық жаз. Нормаларды ойдан шығарып жазба."""

def format_context(snippets: List[Dict[str, Any]], max_chars: int = 8000, lang: str = "ru") -> str:
    """
    Собирает контекст из ранжированных сниппетов для RAG.
    """
    blocks = []
    used = 0
    for it in snippets:
        doc_name = (it.get('doc_name') or '').strip()
        header_left = doc_name if doc_name else it.get('doc_code', '')
        art_num = it.get('article_num', '?')
        art_title = (it.get('article_title') or '').strip()
        p_start = it.get('page_start', '?')
        p_end = it.get('page_end', '?')
        if lang == "kk":
            header = f"{header_left}, Бап {art_num}: {art_title} (бет {p_start}-{p_end})"
        else:
            header = f"{header_left}, Статья {art_num}: {art_title} (стр. {p_start}-{p_end})"
        text = it.get("chunk_text","").strip()
        block = f"### {header}\n{text}\n"
        if used + len(block) <= max_chars:
            blocks.append(block)
            used += len(block)
        else:
            break
    return "\n".join(blocks)

def build_user_prompt(
    question: str,
    snippets: List[Dict[str, Any]],
    lang: str = "ru",
    extra_instructions: Optional[str] = None,
) -> str:
    ctx = format_context(snippets, lang=lang)
    if lang == "kk":
        prompt = f"""Пайдаланушы сұрағы:
{question}

Нормативтік контекст:
{ctx}

Нұсқаулық:
- Мәтіннен нақты баптарға сілтемелерді көрсетіп, нұсқа жауап құрастыр.
- ТЕК ҚАНА JSON нысанын қайтар (түсіндірмесіз, Markdown код блоктарынсыз, алды/соңында артық мәтінсіз).
- JSON форматы дәл осылай:
  {{
    "answer_markdown": "... маркерленген элементтері бар жауап және баптарға сілтемелер ...",
    "citations": [
      {{
        "doc_code": "K2000000350",
        "doc_name": "ҚАЗАҚСТАН РЕСПУБЛИКАСЫНЫҢ ӘКІМШІЛІК ӘРЕКЕТТЕРІ КОДЕКСІ",
        "effective_from": "2021 жылғы 1 шілде",
        "article_num": "76",
        "article_title": "Әкімшілік рәсім мерзімдері ...",
        "pages": [59, 59],
        "score": 1.23
      }}
    ]
  }}
- Барлық кілттер мен жолдар қос тырнақшада болсын.
- Егер қандай да бір өріс жоқ болса, бос жолды немесе null мәнін қой, бірақ кілтті сақта.
"""
    else:
        prompt = f"""Вопрос пользователя:
{question}

Нормативный контекст:
{ctx}

Инструкция:
- Сформируй ответ по шагам с явными ссылками на статьи.
- Верни ТОЛЬКО JSON-объект (без пояснений, без Markdown-кодовых блоков, без текста до/после).
- Формат JSON строго:
  {{
    "answer_markdown": "... ответ с маркированными пунктами и ссылками на статьи ...",
    "citations": [
      {{
        "doc_code": "K2000000350",
        "doc_name": "АДМИНИСТРАТИВНЫЙ ПРОЦЕДУРНО-ПРОЦЕССУАЛЬНЫЙ КОДЕКС РЕСПУБЛИКИ КАЗАХСТАН",
        "effective_from": "1 июля 2021 года",
        "article_num": "76",
        "article_title": "Сроки административной процедуры ...",
        "pages": [59, 59],
        "score": 1.23
      }}
    ]
  }}
- Все ключи и строки — в двойных кавычках.
- Если какого-то поля нет, укажи пустую строку или null, но сохрани ключ.
"""
    if extra_instructions:
        header = "Қосымша нұсқаулар:" if lang == "kk" else "Дополнительные указания:"
        prompt = f"{prompt}\n{header}\n{extra_instructions}\n"
    return prompt


def _normalize_str(value: Any) -> Optional[str]:
    if isinstance(value, str):
        stripped = value.strip()
        return stripped if stripped else None
    if value is None:
        return None
    try:
        return str(value).strip() or None
    except Exception:
        return None


def _normalize_list(value: Any) -> List[str]:
    if isinstance(value, (list, tuple)):
        out: List[str] = []
        for item in value:
            normalized = _normalize_str(item)
            if normalized:
                out.append(normalized)
        return out
    normalized = _normalize_str(value)
    return [normalized] if normalized else []


def _front_matter_guidelines(front_matter: Dict[str, Any]) -> List[str]:
    guidelines: List[str] = []

    tone = _normalize_str(front_matter.get("tone"))
    if tone:
        guidelines.append(f"Тон ответа: {tone}.")

    voice = _normalize_str(front_matter.get("voice"))
    if voice:
        guidelines.append(f"Соблюдай манеру повествования: {voice}.")

    audience = _normalize_str(front_matter.get("audience"))
    if audience:
        guidelines.append(f"Учитывай аудиторию: {audience}.")

    required_sections = _normalize_list(front_matter.get("requiredSections"))
    if required_sections:
        guidelines.append(
            "Обязательные разделы (добавь явные подзаголовки): "
            + ", ".join(required_sections)
            + "."
        )

    closing_formula = _normalize_str(front_matter.get("closingFormula"))
    if closing_formula:
        guidelines.append(f"Заверши текст формулой: {closing_formula}.")

    signature_block = _normalize_str(front_matter.get("signatureBlock"))
    if signature_block:
        guidelines.append(f"В конце добавь блок подписи: {signature_block}.")

    bullets_style = _normalize_str(front_matter.get("bulletsStyle"))
    if bullets_style:
        guidelines.append(f"Используй стиль списков: {bullets_style}.")

    placeholders = _normalize_list(front_matter.get("placeholders"))
    if placeholders:
        guidelines.append(
            "Сохрани плейсхолдеры без изменений: " + ", ".join(placeholders) + "."
        )

    banned_phrases = _normalize_list(front_matter.get("bannedPhrases"))
    if banned_phrases:
        guidelines.append("Не используй фразы: " + ", ".join(banned_phrases) + ".")

    citations_required = front_matter.get("citationsRequired")
    if isinstance(citations_required, bool):
        if citations_required:
            guidelines.append("Обязательно ссылайся на нормативные акты в тексте ответа.")
        else:
            guidelines.append("Допустимо приводить аналитическое объяснение без явных цитат при необходимости.")

    max_length = front_matter.get("maxLength")
    if isinstance(max_length, (int, float)) and max_length > 0:
        guidelines.append(f"Максимальная длина текста — {int(max_length)} символов.")

    return guidelines


def compose_additional_instructions(
    template_spec: Optional[Dict[str, Any]],
    mentor_mode: bool,
    markers_allowed: Optional[List[str]],
) -> str:
    bullet_points: List[str] = []
    blocks: List[str] = []

    if template_spec:
        if isinstance(template_spec, dict):
            front_matter = template_spec.get("front_matter")
            if isinstance(front_matter, dict):
                bullet_points.extend(_front_matter_guidelines(front_matter))

            markdown = template_spec.get("markdown")
            if isinstance(markdown, str):
                block = textwrap.dedent(markdown).strip()
                if block:
                    blocks.append(f"```markdown\n{block}\n```")

    if mentor_mode:
        bullet_points.append(
            "Объясняй как наставник: приводи пошаговые рекомендации, раскрывай логику и возможные риски."
        )

    if markers_allowed:
        allowed = ", ".join(markers_allowed)
        bullet_points.append(
            f"Разрешённые специальные маркеры в тексте: {allowed}. Не используй другие спецобозначения."
        )

    parts: List[str] = []
    if bullet_points:
        parts.append("\n".join(f"- {item}" for item in bullet_points))
    parts.extend(blocks)

    return "\n".join(parts)


def _extract_json_str(text: str) -> Optional[str]:
    """Extract a top-level JSON object string from model output.

    Tries fenced ```json blocks first, then falls back to bracket balancing.
    Returns None if nothing valid is found.
    """
    # 1) Try fenced code block
    m = re.search(r"```\s*json\s*(\{[\s\S]*?\})\s*```", text, flags=re.IGNORECASE)
    if m:
        candidate = m.group(1)
        try:
            json.loads(candidate)
            return candidate
        except Exception:
            pass
    # 2) Bracket balancing from first '{'
    start = text.find('{')
    while start != -1:
        i = start
        depth = 0
        in_str = False
        esc = False
        while i < len(text):
            ch = text[i]
            if in_str:
                if esc:
                    esc = False
                elif ch == '\\':
                    esc = True
                elif ch == '"':
                    in_str = False
            else:
                if ch == '"':
                    in_str = True
                elif ch == '{':
                    depth += 1
                elif ch == '}':
                    depth -= 1
                    if depth == 0:
                        candidate = text[start:i+1]
                        try:
                            json.loads(candidate)
                            return candidate
                        except Exception:
                            break
            i += 1
        start = text.find('{', start + 1)
    return None


def _parse_pages(value: Any) -> Optional[List[int]]:
    if isinstance(value, (list, tuple)) and len(value) >= 2:
        try:
            return [int(value[0]), int(value[1])]
        except Exception:
            return None
    if isinstance(value, str):
        m = re.findall(r"\d+", value)
        if len(m) >= 2:
            return [int(m[0]), int(m[1])]
    return None


def _load_meta_for_codes(parsed_dir: str, codes: List[str]) -> Dict[str, Dict[str, Any]]:
    out: Dict[str, Dict[str, Any]] = {}
    for code in set(codes):
        meta_fp = os.path.join(parsed_dir, f"{code}.meta.json")
        try:
            with open(meta_fp, "r", encoding="utf-8") as f:
                out[code] = json.load(f)
        except Exception:
            out[code] = {}
    return out


def _enrich_and_validate_answer(raw: Dict[str, Any], snippets: List[Dict[str, Any]], parsed_dir: str) -> Dict[str, Any]:
    # Build lookup maps from snippets
    sn_by_key: Dict[Tuple[str, str], Dict[str, Any]] = {}
    codes: List[str] = []
    for s in snippets:
        key = (str(s.get("doc_code")), str(s.get("article_num")))
        sn_by_key[key] = s
        if s.get("doc_code"):
            codes.append(str(s.get("doc_code")))
    meta_map = _load_meta_for_codes(parsed_dir, codes)

    # Ensure base structure
    answer_md = raw.get("answer_markdown") or ""
    cit_in = raw.get("citations") or []
    norm_cits: List[Dict[str, Any]] = []
    for c in cit_in:
        try:
            doc_code = str(c.get("doc_code") or "").strip()
            art_num = str(c.get("article_num") or "").strip()
            pages = _parse_pages(c.get("pages"))
            score = c.get("score")
            # enrich from meta and snippet
            meta = meta_map.get(doc_code, {})
            sn = sn_by_key.get((doc_code, art_num))
            if pages is None and sn is not None:
                pages = [int(sn.get("page_start", 0)), int(sn.get("page_end", 0))]
            norm_cits.append({
                "doc_code": doc_code,
                "article_num": art_num,
                "pages": pages or [0, 0],
                "score": float(score) if isinstance(score, (int, float)) else (sn.get("rerank_score") if sn else None),
                "doc_name": c.get("doc_name") or meta.get("title"),
                "effective_from": c.get("effective_from") or meta.get("effective_from"),
                "article_title": c.get("article_title") or (sn.get("article_title") if sn else None),
            })
        except Exception:
            continue

    # Deduplicate by (doc_code, article_num), keep first
    seen = set()
    deduped: List[Dict[str, Any]] = []
    for x in norm_cits:
        doc_code = str(x.get("doc_code") or "").strip()
        doc_name = str(x.get("doc_name") or "").strip()
        if not doc_code or not doc_name:
            continue
        key = (doc_code, str(x.get("article_num") or "").strip())
        if key in seen:
            continue
        seen.add(key)
        sanitized = {
            "doc_code": doc_code,
            "doc_name": doc_name,
        }
        if x.get("effective_from"):
            sanitized["effective_from"] = str(x["effective_from"])
        if x.get("article_num"):
            sanitized["article_num"] = str(x["article_num"])
        if x.get("article_title"):
            sanitized["article_title"] = str(x["article_title"])
        pages = x.get("pages")
        if isinstance(pages, list) and len(pages) >= 2:
            sanitized["pages"] = [int(pages[0]), int(pages[1])]
        score = x.get("score")
        if isinstance(score, (int, float)) and score >= 0:
            sanitized["score"] = float(score)
        deduped.append(sanitized)

    # Validate with Pydantic
    try:
        validated = AnswerModel(answer_markdown=str(answer_md), citations=[CitationModel(**ci) for ci in deduped])
        return validated.dict(include={"answer_markdown", "citations"})
    except Exception:
        # Best-effort minimal payload (only allowed keys)
        minimal_citations = []
        for ci in deduped:
            doc_code = str(ci.get("doc_code", "")).strip()
            doc_name = str(ci.get("doc_name", "")).strip()
            if not doc_code or not doc_name:
                continue
            item: Dict[str, Any] = {
                "doc_code": doc_code,
                "doc_name": doc_name,
            }
            if ci.get("effective_from"):
                item["effective_from"] = str(ci["effective_from"])
            if ci.get("article_num"):
                item["article_num"] = str(ci["article_num"])
            if ci.get("article_title"):
                item["article_title"] = str(ci["article_title"])
            pages = ci.get("pages")
            if isinstance(pages, list) and len(pages) >= 2:
                item["pages"] = [int(pages[0]), int(pages[1])]
            score = ci.get("score")
            if isinstance(score, (int, float)) and score >= 0:
                item["score"] = float(score)
            minimal_citations.append(item)
        return {
            "answer_markdown": str(answer_md),
            "citations": minimal_citations,
        }

def _detect_language(question: str) -> str:
    """Определение языка вопроса: 'kk' для казахского, иначе 'ru'.
    Пытается использовать langdetect, иначе — эвристика по казахским символам.
    """
    try:
        from langdetect import detect
        code = detect(question)
        if code in ("kk", "kk-KZ"):
            return "kk"
        if code.startswith("ru"):
            return "ru"
    except Exception:
        pass
    # Heuristic: specific Kazakh Cyrillic letters
    kz_chars = set("әғқңөұүһіӘҒҚҢӨҰҮҺІ")
    if any(ch in kz_chars for ch in question):
        return "kk"
    return "ru"


def answer(
    cfg_path: str,
    question: str,
    top_k_embed: Optional[int] = None,
    top_k_rerank: Optional[int] = None,
    *,
    target_lang: Optional[str] = None,
    template_spec: Optional[Dict[str, Any]] = None,
    mentor_mode: bool = False,
    markers_allowed: Optional[List[str]] = None,
    max_new_tokens: Optional[int] = None,
    temperature: Optional[float] = None,
    llm: Optional[LlamaInfer] = None,
) -> Dict[str, Any]:
    cfg = load_config(cfg_path)
    # Ensure HF caches are configured under the project data folder
    paths = project_paths(cfg)
    _setup_model_caches(paths.root)

    retrieval_cfg = cfg["retrieval"]
    top_k_embed = top_k_embed or retrieval_cfg["top_k_embed"]
    top_k_rerank = top_k_rerank or retrieval_cfg["top_k_rerank"]

    detected_lang = _detect_language(question)
    answer_lang = (target_lang or detected_lang or "ru").lower()
    if answer_lang not in ("ru", "kk"):
        answer_lang = "ru"

    if detected_lang == "kk":
        try:
            question_for_answer = translate_to_russian(cfg_path, question)
        except Exception:
            question_for_answer = question
    else:
        question_for_answer = question

    retrieval_query = question_for_answer if detected_lang == "kk" else question
    snippets = retrieve(cfg_path, retrieval_query, top_k_embed=top_k_embed, top_k_rerank=top_k_rerank)

    codes = [str(it.get("doc_code")) for it in snippets if it.get("doc_code")]
    meta_map = _load_meta_for_codes(paths.parsed_dir, codes)
    for it in snippets:
        code = str(it.get("doc_code")) if it.get("doc_code") else None
        if code and code in meta_map:
            it["doc_name"] = meta_map[code].get("title")
            it["effective_from"] = meta_map[code].get("effective_from")

    extra_guidelines = compose_additional_instructions(template_spec, mentor_mode, markers_allowed)
    user_prompt = build_user_prompt(question_for_answer, snippets, lang="ru", extra_instructions=extra_guidelines or None)

    generation_cfg = cfg.get("generation", {})
    default_max_tokens = int(generation_cfg.get("max_new_tokens", 700))
    context_limit = int(cfg.get("models", {}).get("llama_context_window", 8192))
    safe_context = max(64, context_limit - 512)
    max_tokens = min(default_max_tokens, safe_context)
    if max_new_tokens is not None:
        try:
            requested = int(max_new_tokens)
            if requested > 0:
                max_tokens = min(requested, safe_context)
        except Exception:
            pass
    max_tokens = max(64, max_tokens)

    default_temperature = float(generation_cfg.get("temperature", 0.2))
    try:
        temp = float(temperature) if temperature is not None else default_temperature
    except Exception:
        temp = default_temperature
    temp = max(0.0, min(temp, 2.0))

    top_p = float(generation_cfg.get("top_p", 0.95))

    llm_instance = llm
    if llm_instance is None:
        try:
            llm_instance = LlamaInfer(cfg_path, logger_name="llama_answer")
        except TypeError:
            llm_instance = LlamaInfer(cfg_path)

    system_prompt = SYSTEM_PROMPT_RU
    if mentor_mode:
        system_prompt = (
            SYSTEM_PROMPT_RU
            + "\n\nВсегда объясняй ход рассуждений и давай практические советы сотруднику."
        )

    text = llm_instance.generate(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        max_new_tokens=max_tokens,
        temperature=temp,
        top_p=top_p,
    )

    def _finalize_answer(raw_payload: Dict[str, Any]) -> Dict[str, Any]:
        enriched = _enrich_and_validate_answer(raw_payload, snippets, paths.parsed_dir)
        answer_text = str(enriched.get("answer_markdown", ""))
        if not answer_text.strip():
            answer_text = text
        enriched["answer_markdown"] = answer_text
        return enriched

    js_str = _extract_json_str(text)
    if js_str is not None:
        try:
            raw = json.loads(js_str)
            result = _finalize_answer(raw)
            return _ensure_target_language(cfg_path, result, answer_lang)
        except Exception:
            pass

    fallback = {
        "answer_markdown": text,
        "citations": [
            {
                "doc_code": it.get("doc_code"),
                "article_num": it.get("article_num"),
                "pages": [it.get("page_start"), it.get("page_end")],
                "score": it.get("rerank_score", it.get("score")),
                "doc_name": it.get("doc_name"),
                "effective_from": it.get("effective_from"),
                "article_title": it.get("article_title"),
            }
            for it in snippets
        ],
    }
    result = _finalize_answer(fallback)
    return _ensure_target_language(cfg_path, result, answer_lang)


def _ensure_target_language(cfg_path: str, payload: Dict[str, Any], answer_lang: str) -> Dict[str, Any]:
    if answer_lang == "kk":
        text = str(payload.get("answer_markdown", ""))
        if text.strip():
            try:
                translated = translate_to_kazakh(cfg_path, text)
                if translated and translated.strip():
                    payload["answer_markdown"] = translated.strip()
            except Exception:
                pass
    return payload


# -*- coding: utf-8 -*-

"""
Парсинг PDF правовых актов (чтение текста, извлечение метаданных и разбиение на статьи).
Основа: PyMuPDF (fitz), регулярные выражения (ru).
"""
from __future__ import annotations

import os
import re
import json
from typing import List, Dict, Any, Optional, Tuple
import fitz  # PyMuPDF
from dataclasses import dataclass, asdict

from .utils import load_config, project_paths, ensure_dir, get_logger

ARTICLE_PAT = re.compile(r"(?mi)^\s*Статья\s+(\d+(?:-\d+)?)\.?\s*(.*)$")
CHAPTER_PAT = re.compile(r"(?mi)^\s*Глава\s+(\d+(?:-\d+)?)\.?\s*(.*)$")
SECTION_PAT = re.compile(r"(?mi)^\s*РАЗДЕЛ\s+(\d+(?:-\d+)?)\.?\s*(.*)$")
EFFECTIVE_PAT = re.compile(r"(?mi)\bвводится\s+в\s+действие\s+с\s+(\d{1,2}\s+\S+\s+\d{4}\s*года)")

@dataclass
class DocMeta:
    doc_code: str
    title: str
    act_type: str
    adopted_at: Optional[str]
    law_number: Optional[str]
    effective_from: Optional[str]

@dataclass
class Article:
    doc_code: str
    section: Optional[str]
    chapter: Optional[str]
    article_num: str
    article_title: str
    text: str
    page_start: int
    page_end: int

def _extract_first_lines(text_pages: List[str], n_pages: int = 3) -> str:
    return "\n".join(text_pages[:n_pages])

def _clean_text(s: str) -> str:
    # убираем лишние пробелы, переносы, мягкие переносы
    s = s.replace("\uf0b7", " ").replace("\xad", "")  # bullets/hyphen soft
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()

def read_pdf_text(pdf_path: str) -> List[str]:
    """
    Возвращает список текстов по страницам.
    """
    doc = fitz.open(pdf_path)
    pages = []
    for i, page in enumerate(doc):
        txt = page.get_text("text")
        pages.append(_clean_text(txt))
    return pages

def extract_meta(text_pages: List[str], doc_code: str) -> DocMeta:
    head = _extract_first_lines(text_pages, n_pages=4)
    # Заголовок: первая значимая строка в верхних страницах
    # Попробуем выделить строку с "Кодекс Республики Казахстан"
    title = ""
    act_type = ""
    adopted_at = None
    law_number = None

    # кандидат на титул — ищем строку с "Кодекс Республики Казахстан"
    m = re.search(r"(?mi)^\s*(.*КОДЕКС.*РЕСПУБЛИКИ.*КАЗАХСТАН.*)$", head)
    if not m:
        m = re.search(r"(?mi)^\s*(.*Кодекс.*Республики.*Казахстан.*)$", head)
    if m:
        title = m.group(1).strip()

    # форма акта из заголовка
    if re.search(r"(?i)кодекс", title):
        act_type = "Кодекс"
    elif re.search(r"(?i)закон", head):
        act_type = "Закон"
    else:
        act_type = "НПА"

    # "Кодекс Республики Казахстан от 29 июня 2020 года № 350-VI."
    m2 = re.search(r"(?mi)от\s+(\d{1,2}\s+\S+\s+\d{4}\s*года)\s+№\s*([0-9A-Z\-]+)", head)
    if m2:
        adopted_at = m2.group(1).strip()
        law_number = m2.group(2).strip()

    eff = None
    m3 = EFFECTIVE_PAT.search("\n".join(text_pages[:6]))
    if m3:
        eff = m3.group(1).strip()

    return DocMeta(
        doc_code=doc_code, title=title or "Неизвестно",
        act_type=act_type, adopted_at=adopted_at, law_number=law_number,
        effective_from=eff
    )

def split_into_articles(text_pages: List[str], doc_code: str) -> List[Article]:
    """
    Грубое, но практичное разбиение по "РАЗДЕЛ/Глава/Статья".
    """
    # Объединяем с маркерами страниц для привязки диапазонов
    page_markers = []
    for i, t in enumerate(text_pages):
        page_markers.append(f"\n<<<PAGE:{i+1}>>>\n{t}")
    full = "\n".join(page_markers)

    # Ищем контекстные заголовки
    sections = list(SECTION_PAT.finditer(full))
    chapters = list(CHAPTER_PAT.finditer(full))
    articles = list(ARTICLE_PAT.finditer(full))

    # Для быстрого поиска "в какой секции/главе находится статья" — собираем позиции
    sec_positions = [(m.start(), m.group(0)) for m in sections]
    ch_positions = [(m.start(), m.group(0)) for m in chapters]

    # Размечаем границы статей
    spans: List[Tuple[int, int, re.Match]] = []
    for i, m in enumerate(articles):
        start = m.start()
        end = articles[i+1].start() if i+1 < len(articles) else len(full)
        spans.append((start, end, m))

    results: List[Article] = []
    for start, end, m in spans:
        # Определяем секцию/главу по ближайшему предшествующему заголовку
        sec = None
        ch = None
        for s_pos, s_txt in sec_positions:
            if s_pos < start:
                sec = s_txt
            else:
                break
        for c_pos, c_txt in ch_positions:
            if c_pos < start:
                ch = c_txt
            else:
                break
        # Парсим номер/заголовок статьи
        art_num = m.group(1).strip()
        art_title = (m.group(2) or "").strip()

        body = full[start:end]
        # Определяем диапазон страниц
        page_nums = re.findall(r"<<<PAGE:(\d+)>>>", body)
        if page_nums:
            p_start = int(page_nums[0])
            p_end = int(page_nums[-1])
        else:
            p_start = 1
            p_end = 1
        # Убираем служебные маркеры
        body_clean = re.sub(r"<<<PAGE:\d+>>>", "", body).strip()

        # В некоторых PDF заголовок статьи переносится на следующие строки
        # (например: "Статья\n6.\nОсуществление\nправ ..."). В таких случаях
        # m.group(2) содержит только первую часть. Дособираем заголовок,
        # считывая последующие строки до конца заголовка (точка / пустая строка / начало нумерации).
        try:
            # Сдвиг конца совпадения m относительно начала текущего body
            local_offset = m.end() - start
            remainder = body[local_offset:]
            remainder = re.sub(r"<<<PAGE:\d+>>>", "", remainder)
            # Если заголовок пустой или не заканчивается на точку,
            # пытаемся собрать продолжение из следующих строк
            need_more = not art_title or not re.search(r"\.[\)\]]?$", art_title)
            if need_more:
                title_lines: List[str] = []
                # Начальное значение — то, что уже поймали на строке со "Статья N"
                if art_title:
                    title_lines.append(art_title)
                # Просматриваем первые несколько (до 10) непустых строк
                # до признаков начала основного текста
                limit_lines = 10
                for raw_line in remainder.splitlines():
                    if limit_lines <= 0:
                        break
                    line = raw_line.strip()
                    # Пустая строка после заголовка — вероятный разделитель
                    if not line:
                        if title_lines:
                            break
                        else:
                            continue
                    # Признаки начала основного текста/пунктов
                    if re.match(r"^\s*(?:\d+[\.)]|-\s|•\s)", line):
                        break
                    if re.match(r"^(?:Статья|Глава|РАЗДЕЛ)\b", line, flags=re.I):
                        break
                    title_lines.append(line)
                    limit_lines -= 1
                    # Если встретили отдельную точку или строку, оканчивающуюся точкой — завершаем
                    if line == "." or line.endswith("."):
                        break
                if title_lines:
                    # Склеиваем и аккуратно чистим пробелы вокруг знаков
                    merged = " ".join(title_lines)
                    merged = re.sub(r"\s+", " ", merged)
                    merged = re.sub(r"\s*\)\s*", ") ", merged)
                    merged = re.sub(r"\s*\(\s*", " (", merged)
                    merged = re.sub(r"\s+\.", ".", merged)
                    merged = merged.strip()
                    # Иногда последняя точка отдельной строкой — нормализуем финальный пробел
                    if merged.endswith(" ."):
                        merged = merged[:-2] + "."
                    art_title = merged
        except Exception:
            # В случае любых ошибок оставляем изначально извлеченный заголовок
            pass

        results.append(Article(
            doc_code=doc_code,
            section=sec,
            chapter=ch,
            article_num=art_num,
            article_title=art_title,
            text=body_clean,
            page_start=p_start,
            page_end=p_end,
        ))
    return results

def parse_pdf(pdf_path: str, doc_code: Optional[str] = None) -> Dict[str, Any]:
    """
    Возвращает словарь: {"meta": DocMeta, "articles": [Article, ...]}
    """
    if not doc_code:
        m = re.search(r"/([A-Z0-9]+)\.pdf$", pdf_path)
        doc_code = m.group(1) if m else os.path.splitext(os.path.basename(pdf_path))[0]
    pages = read_pdf_text(pdf_path)
    meta = extract_meta(pages, doc_code)
    arts = split_into_articles(pages, doc_code)
    return {
        "meta": asdict(meta),
        "articles": [asdict(a) for a in arts]
    }

def save_parsed(parsed: Dict[str, Any], parsed_dir: str, doc_code: str) -> Tuple[str, str]:
    """
    Сохранение результата парсинга в JSON.
    """
    ensure_dir(parsed_dir)
    meta_path = os.path.join(parsed_dir, f"{doc_code}.meta.json")
    art_path = os.path.join(parsed_dir, f"{doc_code}.articles.jsonl")
    # meta
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(parsed["meta"], f, ensure_ascii=False, indent=2)
    # articles
    with open(art_path, "w", encoding="utf-8") as f:
        for a in parsed["articles"]:
            f.write(json.dumps(a, ensure_ascii=False) + "\n")
    return meta_path, art_path

# Высокоуровневый хук для блокнотов
def parse_all_pdfs(cfg_path: str = "./configs/default.yaml") -> Dict[str, Any]:
    cfg = load_config(cfg_path)
    paths = project_paths(cfg)
    logger = get_logger("pdf_parse", paths.logs_dir)

    pdf_files = [os.path.join(paths.pdf_dir, p) for p in os.listdir(paths.pdf_dir) if p.lower().endswith(".pdf")]
    out = {}
    for pdf in pdf_files:
        doc_code = os.path.splitext(os.path.basename(pdf))[0]
        logger.info(f"Parsing: {doc_code}")
        parsed = parse_pdf(pdf, doc_code=doc_code)
        meta_path, art_path = save_parsed(parsed, paths.parsed_dir, doc_code)
        out[doc_code] = {"meta": meta_path, "articles": art_path}
    return out


# -*- coding: utf-8 -*-

"""
Парсер сайта adilet.zan.kz для выгрузки правовых документов (MVP).
Опорные шаги:
 - получить список категорий "Форма акта"
 - выбрать категорию (например, Кодекс)
 - пройтись по списку документов и собрать ссылки doc_code
 - скачивать PDF напрямую по /rus/docs/{code}/download

Особенности:
 - Асинхронная закачка через httpx + ограничение concurrency
 - Повторы/ретраи на сетевые ошибки
 - ВНИМАНИЕ: проверка SSL отключена (verify=False)

Важно: запускать на машине с интернетом. В этом репозитории приведен код,
но в интерактивной среде он не исполняется.
"""
from __future__ import annotations

import os
import re
import asyncio
from typing import List, Dict, Optional, Tuple
from urllib.parse import urljoin, quote
from bs4 import BeautifulSoup

import httpx
from .utils import load_config, project_paths, get_logger, ensure_dir

BASE_PATH = os.path.dirname(os.path.abspath(__file__))

class AdiletClient:
    def __init__(self, cfg_path: str = "./configs/default.yaml"):
        self.cfg = load_config(cfg_path)
        self.paths = project_paths(self.cfg)
        self.base_url = self.cfg["adilet"]["base_url"]
        self.lang = self.cfg["adilet"]["lang"]
        self.ua = self.cfg["adilet"]["user_agent"]
        self.timeout = self.cfg["adilet"]["timeout_sec"]
        self.concurrency = int(self.cfg["adilet"]["concurrency"])
        self.max_pages = self.cfg["adilet"]["max_pages"]
        self.form_va = self.cfg["adilet"]["form_va"]  # напр. 'КОД'
        # Дополнительно можно указать несколько категорий в form_va_list
        self.form_va_list = self.cfg["adilet"].get("form_va_list")
        if isinstance(self.form_va_list, str):
            self.form_va_list = [self.form_va_list]
        self.logger = get_logger("adilet_parser", self.paths.logs_dir)

    def _sanitize_text(self, text: str) -> str:
        """Убирает из текста URL-параметры сессии вида ";jsessionid=..." для чистых логов."""
        try:
            clean = re.sub(r";jsessionid=[^\s'\"]+", "", text, flags=re.IGNORECASE)
            # Убираем хвосты вида "For more information..." и переводы строк
            clean = re.sub(r"\s*For more information.*", "", clean, flags=re.IGNORECASE | re.DOTALL)
            return clean.splitlines()[0] if "\n" in clean else clean
        except Exception:
            return text

    def _headers(self) -> Dict[str, str]:
        return {
            "User-Agent": self.ua,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "ru-RU,ru;q=0.9",
            "Connection": "keep-alive",
        }

    async def _fetch(self, client: httpx.AsyncClient, url: str) -> httpx.Response:
        for attempt in range(5):
            try:
                r = await client.get(url, headers=self._headers(), timeout=self.timeout)
                if r.status_code == 200:
                    return r
            except Exception:
                pass
            await asyncio.sleep(1.5 * (attempt + 1))
        self.logger.error(f"Failed to GET {url} after retries")
        raise RuntimeError(f"Failed to GET {url} after retries")

    async def _download(self, client: httpx.AsyncClient, url: str, out_path: str, doc_code: Optional[str] = None) -> None:
        for attempt in range(5):
            try:
                async with client.stream("GET", url, headers=self._headers(), timeout=self.timeout) as r:
                    r.raise_for_status()
                    with open(out_path, "wb") as f:
                        async for chunk in r.aiter_bytes():
                            f.write(chunk)
                return
            except httpx.HTTPStatusError as e:
                status = e.response.status_code if e.response is not None else None
                # Если 404 по прямому /download, пробуем найти реальную ссылку на PDF на странице документа
                if status == 404:
                    fallback = await self._resolve_pdf_url(client, url)
                    if fallback and fallback != url:
                        url = fallback
                        await asyncio.sleep(1.0)
                        continue
                # попытка не удалась — пробуем снова
                await asyncio.sleep(1.5 * (attempt + 1))
            except Exception as e:
                # попытка не удалась — пробуем снова
                await asyncio.sleep(1.5 * (attempt + 1))
        # Диагностика перед финальным фейлом
        reason = await self._diagnose_missing_pdf(client, url)
        if doc_code:
            self._log_missing_pdf(doc_code, url, reason)
        self.logger.error(f"Failed to download {url}")
        raise RuntimeError(f"Failed to download {url}")

    async def _resolve_pdf_url(self, client: httpx.AsyncClient, download_url: str) -> Optional[str]:
        """
        Если /docs/{code}/download отдает 404, открываем страницу документа и ищем прямую ссылку на PDF.
        Возвращает абсолютный URL или None.
        """
        try:
            # Извлекаем код документа из URL вида .../docs/{code}/download
            m = re.search(r"/docs/([A-Z0-9_]+)/download", download_url)
            if not m:
                return None
            code = m.group(1)
            # пробуем две версии страницы: без подчёркивания и с подчёркиванием
            for candidate_code in (code, code if code.endswith('_') else f"{code}_"):
                doc_page = urljoin(self.base_url, f"/{self.lang}/docs/{candidate_code}")
                r = await client.get(doc_page, headers=self._headers(), timeout=self.timeout)
                if r.status_code != 200:
                    continue
                soup = BeautifulSoup(r.text, "html.parser")
                # 1) Прямая ссылка на PDF
                a = soup.find("a", href=re.compile(r"/files/pdf/.+\.pdf", re.IGNORECASE))
                if a and a.get("href"):
                    return urljoin(self.base_url, a.get("href"))
                # 2) Альтернативная ссылка /download на странице
                a2 = soup.find("a", href=re.compile(r"/docs/[A-Z0-9_]+/download", re.IGNORECASE))
                if a2 and a2.get("href"):
                    return urljoin(self.base_url, a2.get("href"))
            # 3) Если ничего не нашли, а код без подчёркивания — попробуем прямой /download с подчёркиванием
            if not code.endswith('_'):
                alt = urljoin(self.base_url, f"/{self.lang}/docs/{code}_/download")
                return alt
        except Exception:
            return None
        return None

    async def get_form_list(self) -> List[Dict]:
        """
        Возвращает список форм актов из раздела /{lang}
        """
        start_url = urljoin(self.base_url, f"/{self.lang}")
        async with httpx.AsyncClient(follow_redirects=True, verify=False) as client:
            r = await self._fetch(client, start_url)
        soup = BeautifulSoup(r.text, "html.parser")
        block = soup.find("h3", string=re.compile("Форма"))
        res = []
        if block:
            ul = block.find_next("ul")
            if ul:
                for li in ul.find_all("li"):
                    a = li.find("a")
                    if not a: 
                        continue
                    href = a.get("href", "")
                    title = a.get("title") or a.text.strip()
                    m = re.search(r"va=([^&]+)", href)
                    va = m.group(1) if m else ""
                    count_m = re.search(r"\((\d+)\)", li.text)
                    count = int(count_m.group(1)) if count_m else None
                    res.append({"title": title, "va": va, "href": urljoin(self.base_url, href), "count": count})
        return res

    def _parse_status_counts(self, soup: BeautifulSoup) -> Dict[str, Optional[int]]:
        """Извлекает из бокового блока фасета количества по статусу (действующие/прекратившие).
        Возвращает словарь: {"active": int|None, "inactive": int|None, "total": int|None}
        """
        try:
            h = soup.find("h3", class_=re.compile("widgettitle"), string=re.compile("Статус", re.I))
            if not h:
                return {"active": None, "inactive": None, "total": None}
            ul = h.find_next("ul")
            if not ul:
                return {"active": None, "inactive": None, "total": None}
            active = inactive = None
            for li in ul.find_all("li"):
                text = li.get_text(" ", strip=True)
                m = re.search(r"\((\d+)\)", text)
                cnt = int(m.group(1)) if m else None
                if re.search(r"действующ", text, re.I):
                    active = cnt
                elif re.search(r"прекрат|утрат", text, re.I):
                    inactive = cnt
            total = None
            if active is not None and inactive is not None:
                total = active + inactive
            return {"active": active, "inactive": inactive, "total": total}
        except Exception:
            return {"active": None, "inactive": None, "total": None}

    async def list_docs_in_category(self, va: Optional[str] = None, max_pages: Optional[int] = None, limit: Optional[int] = None, active_only: bool = True) -> Tuple[List[Dict], Dict[str, Optional[int]]]:
        """
        Собирает документы в выбранной категории (например, va='КОД' для кодексов).
        При active_only=True парсит только действующие (эквивалентно фильтру st=new|upd).
        Возвращает (docs, status_counts).
        """
        va = va or self.form_va
        max_pages = max_pages or self.max_pages
        page = 1
        out = []
        status_counts: Dict[str, Optional[int]] = {"active": None, "inactive": None, "total": None}
        async with httpx.AsyncClient(follow_redirects=True, verify=False) as client:
            while page <= max_pages:
                enc_va = quote(va, safe="")
                # Верная пагинация на Adilet и фильтр по статусу
                if active_only:
                    enc_st = quote("new|upd", safe="")
                    # Порядок параметров важен для некоторых представлений сайта: page -> st -> va
                    url = urljoin(self.base_url, f"/{self.lang}/search/docs/page={page}&st={enc_st}&va={enc_va}")
                else:
                    url = urljoin(self.base_url, f"/{self.lang}/search/docs/page={page}&va={enc_va}")
                resp = await self._fetch(client, url)
                soup = BeautifulSoup(resp.text, "html.parser")
                # Парсер SERP
                items = soup.select("div.serp div.post_holder")
                if not items:
                    break
                before = len(out)
                # Считываем сводку по статусам с первой страницы
                if page == 1:
                    status_counts = self._parse_status_counts(soup)
                for ph in items:
                    h = ph.find("h4", class_="post_header")
                    if not h:
                        continue
                    a = h.find("a")
                    if not a:
                        continue
                    href = a.get("href", "")
                    title = a.text.strip()
                    doc_url = urljoin(self.base_url, href)
                    # doc code (включая варианtы с подчёркиванием)
                    mcode = re.search(r"/docs/([A-Z0-9_]+)", href)
                    doc_code = mcode.group(1) if mcode else None
                    status_el = ph.find("span", class_=re.compile("status"))
                    status = status_el.text.strip() if status_el else ""
                    p = ph.find("p")
                    desc = p.text.strip() if p else ""
                    # Фильтруем на уровне карточки только явные неактивные статусы
                    if active_only and status and re.search(r"прекрат|утрат|недейств|утратив", status, re.I):
                        continue
                    out.append({
                        "doc_code": doc_code,
                        "title": title,
                        "status": status,
                        "desc": desc,
                        "doc_url": doc_url
                    })
                    if limit and len(out) >= limit:
                        # Даже при лимите вернем собранные документы и подсчеты статусов
                        return out, status_counts
                # Если на странице не нашлось новых элементов — выходим (защита от повторов)
                if len(out) == before:
                    break
                page += 1
        return out, status_counts

    async def download_pdfs(self, docs: List[Dict]) -> List[str]:
        """
        Скачивает PDF по списку документов.
        """
        ensure_dir(self.paths.pdf_dir)
        # Убираем дубликаты
        uniq = {}
        for d in docs:
            uniq[d["doc_code"]] = d
        docs = list(uniq.values())

        sem = asyncio.Semaphore(self.concurrency)
        saved_paths = []

        async def worker(doc: Dict, client: httpx.AsyncClient):
            doc_code = doc["doc_code"]
            if not doc_code:
                return None
            out_path = os.path.join(self.paths.pdf_dir, f"{doc_code}.pdf")
            if os.path.exists(out_path):
                self.logger.info(f"Exists: {out_path}")
                return out_path
            download_url = urljoin(self.base_url, f"/{self.lang}/docs/{doc_code}/download")
            async with sem:
                await self._download(client, download_url, out_path, doc_code=doc_code)
                self.logger.info(f"Saved: {out_path}")
                return out_path

        # Используем один общий клиент для всех скачиваний (куки/сессия общие)
        async with httpx.AsyncClient(follow_redirects=True, verify=False) as shared_client:
            tasks = []
            task_to_code = {}
            for d in docs:
                t = asyncio.create_task(worker(d, shared_client))
                tasks.append(t)
                task_to_code[t] = d.get("doc_code")
            failed_codes = []
            for t in asyncio.as_completed(tasks):
                try:
                    p = await t
                    if p:
                        saved_paths.append(p)
                except Exception as e:
                    code = task_to_code.get(t)
                    if code:
                        failed_codes.append(code)
                    msg = self._sanitize_text(str(e))
                    self.logger.error(f"Download failed: {msg}")
            if failed_codes:
                self.logger.info(f"Без PDF или недоступно: {len(failed_codes)} шт: {', '.join(failed_codes[:20])}{' ...' if len(failed_codes)>20 else ''}")
        return saved_paths

    async def _diagnose_missing_pdf(self, client: httpx.AsyncClient, final_url: str) -> str:
        """Возвращает краткую причину, почему не удалось скачать PDF для лога/отчёта."""
        try:
            # 1) Проверим конечный URL напрямую (GET без стрима)
            r = await client.get(final_url, headers=self._headers(), timeout=self.timeout)
            status = r.status_code
        except Exception as e:
            return f"HTTP error on final URL: {self._sanitize_text(str(e))}"
        if status == 404:
            # Попробуем открыть страницу документа и поискать ссылки
            m = re.search(r"/docs/([A-Z0-9_]+)/", final_url)
            code = m.group(1) if m else None
            if not code:
                return "404 and no doc code extracted"
            doc_page = urljoin(self.base_url, f"/{self.lang}/docs/{code}")
            try:
                rp = await client.get(doc_page, headers=self._headers(), timeout=self.timeout)
            except Exception as e:
                return f"404 on download; doc page error: {self._sanitize_text(str(e))}"
            if rp.status_code != 200:
                return f"404 on download; doc page status {rp.status_code}"
            soup = BeautifulSoup(rp.text, "html.parser")
            a_pdf = soup.find("a", href=re.compile(r"/files/pdf/.+\\.pdf", re.IGNORECASE))
            a_dl = soup.find("a", href=re.compile(r"/docs/[A-Z0-9_]+/download", re.IGNORECASE))
            if not a_pdf and not a_dl:
                return "doc page has no PDF/download link"
            return "download still 404 despite links present"
        return f"unexpected status {status} on final URL"

    def _log_missing_pdf(self, doc_code: str, url: str, reason: str) -> None:
        """Пишет CSV-строку в логи с причинами пропуска PDF."""
        try:
            import csv, os
            ensure_dir(self.paths.logs_dir)
            path = os.path.join(self.paths.logs_dir, "missing_pdfs.csv")
            exists = os.path.exists(path)
            with open(path, "a", newline="", encoding="utf-8") as f:
                w = csv.writer(f)
                if not exists:
                    w.writerow(["doc_code", "url", "reason"])
                w.writerow([doc_code, url, reason])
        except Exception:
            pass

# Утилиты высокого уровня для блокнотов
async def crawl_and_download(cfg_path: str = "./configs/default.yaml", limit: Optional[int] = None) -> List[str]:
    client = AdiletClient(cfg_path)
    forms = await client.get_form_list()
    client.logger.info(f"Найдено форм актов: {len(forms)}")
    # Список целевых форм va: либо из form_va_list, либо один из form_va
    target_vas = client.form_va_list or [client.form_va]
    all_docs = []
    for va in target_vas:
        docs, counts = await client.list_docs_in_category(va=va, limit=limit, active_only=True)
        total = None
        if counts:
            if counts.get("total") is not None:
                total = counts.get("total")
            elif counts.get("active") is not None or counts.get("inactive") is not None:
                a = counts.get("active") or 0
                i = counts.get("inactive") or 0
                total = a + i if (a or i) else None
        active = counts.get("active") if counts else None
        # Фоллбек: если total неизвестно — используем фактическое число собранных действующих
        total_s = str(total) if total is not None else str(len(docs))
        active_s = str(active) if active is not None else str(len(docs))
        client.logger.info(f"Категория {va}: всего {total_s}, действующих {active_s}")
        all_docs.extend(docs)
    pdfs = await client.download_pdfs(all_docs)
    client.logger.info(f"Скачано PDF: {len(pdfs)}")
    return pdfs

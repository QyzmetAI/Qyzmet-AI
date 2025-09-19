"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AxiosError } from "axios";
import { useTranslation } from "react-i18next";

import { apiClient } from "../../lib/apiClient";
import { useLanguage } from "../providers";
import { ResultList, type SearchResultItem } from "../../features/search/ResultList";

const mainStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "2rem",
  padding: "4rem 3rem",
} as const;

const cardStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "1rem",
  padding: "2.5rem",
  borderRadius: "24px",
  backgroundColor: "#ffffff",
  boxShadow: "0 18px 48px rgba(15, 23, 42, 0.08)",
} as const;

const controlsStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr",
  rowGap: "1rem",
};

const filtersRowStyle: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "0.5rem",
  alignItems: "center",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "0.9rem 1rem",
  borderRadius: 12,
  border: "1px solid #e5e7eb",
  outline: "none",
  fontSize: "1rem",
};

const chipStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "0.4rem",
  padding: "0.4rem 0.7rem",
  borderRadius: 999,
  border: "1px solid #e5e7eb",
  cursor: "pointer",
  userSelect: "none",
  backgroundColor: "#ffffff",
};

const chipActiveStyle: React.CSSProperties = {
  ...chipStyle,
  backgroundColor: "#eef2ff",
  borderColor: "#c7d2fe",
  color: "#3730a3",
};

const smallBtn: React.CSSProperties = {
  padding: "0.5rem 0.8rem",
  borderRadius: 10,
  border: "1px solid #e5e7eb",
  backgroundColor: "#fff",
  cursor: "pointer",
};

const footerRow: React.CSSProperties = {
  display: "flex",
  gap: "0.6rem",
  alignItems: "center",
};

type ErrorPayload = {
  messageRu?: string;
  messageKk?: string;
  message?: string;
};

const SEARCH_DEBOUNCE_MS = 280;

const isAxiosError = (error: unknown): error is AxiosError<ErrorPayload> => {
  return typeof error === "object" && error !== null && "isAxiosError" in error;
};

export default function SearchPage(): JSX.Element {
  const router = useRouter();
  const { language } = useLanguage();
  const { t } = useTranslation();

  const copy = useMemo(
    () => ({
      ru: {
        title: "Поиск",
        subtitle: "Глобальный поиск по чатам, сообщениям, документам и шаблонам",
        placeholder: "Найдите сообщения, документы, шаблоны...",
        types: {
          chat: "Чат",
          im: "Сообщения",
          template: "Шаблоны",
          canvas: "Документы",
          case: "Дела",
        },
        dateFrom: "С даты",
        dateTo: "По дату",
        reset: "Сброс",
        empty: "Ничего не найдено. Уточните запрос.",
        typeToSearch: "Введите запрос (минимум 2 символа)",
        error: "Ошибка загрузки результатов",
        prev: "Назад",
        next: "Вперёд",
      },
      kz: {
        title: "Іздеу",
        subtitle: "Чаттар, хабарламалар, құжаттар және үлгілер бойынша іздеу",
        placeholder: "Хабарламаларды, құжаттарды, үлгілерді табыңыз...",
        types: {
          chat: "Чат",
          im: "Хабарламалар",
          template: "Үлгілер",
          canvas: "Құжаттар",
          case: "Істер",
        },
        dateFrom: "Бастап",
        dateTo: "Дейін",
        reset: "Тазарту",
        empty: "Ештеңе табылмады. Сұранысты нақтылаңыз.",
        typeToSearch: "Сұраныс енгізіңіз (кемі 2 таңба)",
        error: "Нәтижелерді жүктеу қатесі",
        prev: "Артқа",
        next: "Алға",
      },
    }),
    [],
  );

  const translate = useCallback(
    (suffix: string, fallback: string): string => t(`search.${suffix}`, { defaultValue: fallback }),
    [t],
  );

  const [q, setQ] = useState("");
  const [types, setTypes] = useState<Set<"chat" | "im" | "template" | "canvas" | "case">>(new Set());
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [pageSize] = useState<number>(20);
  const [items, setItems] = useState<SearchResultItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [didSearch, setDidSearch] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();

    if (q.trim().length < 2) {
      setItems([]);
      setDidSearch(false);
      setError(null);
      return () => {
        controller.abort();
      };
    }

    const timeout = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await apiClient.get<SearchResultItem[]>("/v1/search", {
          params: {
            q: q.trim(),
            types: Array.from(types).join(",") || undefined,
            from: from || undefined,
            to: to || undefined,
            page: page || 1,
            pageSize,
          },
          signal: controller.signal,
        });

        if (isCancelled) return;
        setItems(response.data ?? []);
        setDidSearch(true);
      } catch (e) {
        if (isCancelled) return;
        if (isAxiosError(e) && e.code === "ERR_CANCELED") return;

        const fallback = translate("error", copy[language].error);
        const payload = (e as AxiosError<ErrorPayload>).response?.data;
        const message =
          language === "kz"
            ? payload?.messageKk ?? payload?.messageRu ?? payload?.message ?? fallback
            : payload?.messageRu ?? payload?.messageKk ?? payload?.message ?? fallback;
        setError(message);
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      isCancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [q, types, from, to, page, pageSize, language, t, translate]);

  const toggleType = useCallback((name: "chat" | "im" | "template" | "canvas" | "case") => {
    setTypes((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
    setPage(1);
  }, []);

  const resetFilters = useCallback(() => {
    setQ("");
    setTypes(new Set());
    setFrom("");
    setTo("");
    setPage(1);
    setItems([]);
    setError(null);
    setDidSearch(false);
  }, []);

  const handleOpen = useCallback(
    (href: string) => {
      router.push(href);
    },
    [router],
  );

  return (
    <main style={mainStyle}>
      <section style={cardStyle}>
        <h1 style={{ margin: 0, fontSize: "1.75rem", fontWeight: 600 }}>{translate("title", copy[language].title)}</h1>
        <p style={{ margin: 0, color: "#4b5563" }}>{translate("subtitle", copy[language].subtitle)}</p>
      </section>

      <section style={cardStyle}>
        <div style={controlsStyle}>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={translate("placeholder", copy[language].placeholder)}
            style={inputStyle}
          />

          <div style={filtersRowStyle}>
            {(["chat", "im", "template", "canvas", "case"] as const).map((name) => (
              <span
                key={name}
                style={types.has(name) ? chipActiveStyle : chipStyle}
                onClick={() => toggleType(name)}
                role="button"
                aria-pressed={types.has(name)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") toggleType(name);
                }}
              >
                {copy[language].types[name]}
              </span>
            ))}

            <div style={{ marginLeft: "auto", display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", color: "#6b7280" }}>
                <span>{translate("dateFrom", copy[language].dateFrom)}</span>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPage(1);
                  }}
                  style={{ ...inputStyle, width: 180, padding: "0.4rem 0.6rem" }}
                />
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", color: "#6b7280" }}>
                <span>{translate("dateTo", copy[language].dateTo)}</span>
                <input
                  type="date"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setPage(1);
                  }}
                  style={{ ...inputStyle, width: 180, padding: "0.4rem 0.6rem" }}
                />
              </label>
              <button type="button" onClick={resetFilters} style={smallBtn}>
                {translate("reset", copy[language].reset)}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section style={cardStyle}>
        {error ? (
          <div style={{ color: "#ef4444" }}>{error}</div>
        ) : q.trim().length < 2 ? (
          <div style={{ color: "#6b7280" }}>{translate("typeToSearch", copy[language].typeToSearch)}</div>
        ) : isLoading ? (
          <div style={{ color: "#6b7280" }}>…</div>
        ) : items.length === 0 && didSearch ? (
          <div style={{ color: "#6b7280" }}>{translate("empty", copy[language].empty)}</div>
        ) : (
          <ResultList items={items} language={language} onOpen={handleOpen} />
        )}

        {didSearch && items.length > 0 ? (
          <div style={{ ...footerRow, marginTop: "0.75rem" }}>
            <button
              type="button"
              style={smallBtn}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              {translate("prev", copy[language].prev)}
            </button>
            <span style={{ color: "#6b7280" }}>{page}</span>
            <button type="button" style={smallBtn} onClick={() => setPage((p) => p + 1)}>
              {translate("next", copy[language].next)}
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}


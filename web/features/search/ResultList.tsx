"use client";

import { useCallback, useMemo } from "react";

export type SearchResultItem = {
  id: string;
  source: "chat" | "im" | "template" | "canvas" | "case";
  title: string | null;
  snippet: string | null;
  createdAt: string;
};

type Props = {
  items: SearchResultItem[];
  language: "ru" | "kz";
  onOpen: (href: string) => void;
};

// короткая утилита — разрешаем только <b> из Postgres ts_headline
const sanitizeSnippet = (html: string): string => {
  const OPEN = "__B_OPEN__";
  const CLOSE = "__B_CLOSE__";
  let s = html.replaceAll("<b>", OPEN).replaceAll("</b>", CLOSE);
  s = s.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  s = s.replaceAll(OPEN, "<b>").replaceAll(CLOSE, "</b>");
  return s;
};

const containerStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.75rem",
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.35rem",
  padding: "0.9rem 1.1rem",
  borderRadius: 14,
  backgroundColor: "#ffffff",
  boxShadow: "0 8px 22px rgba(15, 23, 42, 0.06)",
  cursor: "pointer",
};

const titleStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "0.6rem",
  fontSize: "1rem",
  fontWeight: 600,
  margin: 0,
};

const metaStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "0.6rem",
  color: "#6b7280",
  fontSize: "0.85rem",
};

const snippetStyle: React.CSSProperties = {
  color: "#374151",
  fontSize: "0.95rem",
  lineHeight: 1.5,
};

const badgeStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "0.4rem",
  fontSize: "0.75rem",
  fontWeight: 600,
  padding: "0.25rem 0.5rem",
  borderRadius: 999,
  backgroundColor: "#eef2ff",
  color: "#3730a3",
};

const typeIcon = (type: SearchResultItem["source"]): string => {
  switch (type) {
    case "chat":
      return "💬";
    case "im":
      return "🗨️";
    case "template":
      return "📄";
    case "canvas":
      return "🧩";
    case "case":
      return "📁";
    default:
      return "🔎";
  }
};

const mapHref = (item: SearchResultItem): string => {
  switch (item.source) {
    case "template":
      return `/library/preview/${encodeURIComponent(item.id)}`;
    case "chat":
      return "/chats";
    case "im":
      return "/messages";
    case "canvas":
      return "/canvas";
    case "case":
      return "/journal";
    default:
      return "/search";
  }
};

export function ResultList({ items, language, onOpen }: Props): JSX.Element {
  const copy = useMemo(
    () => ({
      ru: {
        untitled: "Без заголовка",
      },
      kz: {
        untitled: "Атаусыз",
      },
    }),
    [],
  );

  const handleOpen = useCallback(
    (item: SearchResultItem) => {
      onOpen(mapHref(item));
    },
    [onOpen],
  );

  return (
    <div style={containerStyle}>
      {items.map((item) => (
        <article key={`${item.source}:${item.id}`} style={rowStyle} onClick={() => handleOpen(item)}>
          <h3 style={titleStyle}>
            <span style={badgeStyle}>
              <span>{typeIcon(item.source)}</span>
              <span>{item.source}</span>
            </span>
            <span>{item.title?.trim() || copy[language].untitled}</span>
          </h3>
          {item.snippet ? (
            <div
              style={snippetStyle}
              // безопасно: сохраняем только <b> из ts_headline
              dangerouslySetInnerHTML={{ __html: sanitizeSnippet(item.snippet) }}
            />
          ) : null}
          <div style={metaStyle}>
            <span>{new Date(item.createdAt).toLocaleString(language === "ru" ? "ru-RU" : "kk-KZ")}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

export default ResultList;


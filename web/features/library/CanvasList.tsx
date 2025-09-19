"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { AppLanguage } from "@qyzmet/i18n";

import { apiClient } from "../../lib/apiClient";
import type { LibraryText } from "./copy";

export type CanvasItem = {
  objectName: string;
  fileName: string;
  sizeBytes: number;
  updatedAt: string;
  url: string;
  urlExpiresAt: string;
};

export type CanvasListProps = {
  language: AppLanguage;
  copy: LibraryText;
};

const dateFormatters: Record<AppLanguage, Intl.DateTimeFormat> = {
  ru: new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }),
  kz: new Intl.DateTimeFormat("kk-KZ", { dateStyle: "medium", timeStyle: "short" }),
};

function formatSize(bytes: number): string {
  // краткий RU-комментарий: человеко-читаемый размер
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

export function CanvasList(props: CanvasListProps): JSX.Element {
  const { language, copy } = props;
  const { t } = useTranslation();

  const translate = (suffix: string, fallback: string): string =>
    t(`library.${suffix}`, { defaultValue: fallback });

  const [items, setItems] = useState<CanvasItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formatter = useMemo(() => dateFormatters[language], [language]);

  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const response = await apiClient.get<CanvasItem[]>("/v1/files/canvas", { signal: controller.signal });
        if (isCancelled) return;
        setItems(response.data ?? []);
      } catch (e) {
        if (isCancelled) return;
        setError(translate("state.error", copy.state.error));
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [copy.state.error, t]);

  if (isLoading) {
    return (
      <div className="flex w-full items-center justify-center rounded-2xl border border-border-subtle bg-white py-16">
        <div className="flex items-center gap-3 text-text-muted">
          <span className="inline-flex h-6 w-6 animate-spin rounded-full border-2 border-primary/20 border-t-primary" aria-hidden />
          <span>{translate("state.loading", copy.state.loading)}</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex w-full flex-col items-center justify-center gap-4 rounded-2xl border border-danger/30 bg-danger/10 px-8 py-12 text-center text-danger">
        <p className="text-base font-medium">{error}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg bg-danger text-white px-4 py-2 text-sm font-semibold shadow-sm transition hover:bg-danger-emphasis focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
        >
          {translate("actions.retry", copy.actions.retry)}
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex w-full flex-col items-center justify-center gap-3 rounded-2xl border border-border-subtle bg-white px-8 py-14 text-center text-text-muted">
        <span className="text-4xl" aria-hidden>
          📄
        </span>
        <h3 className="text-lg font-semibold text-text-primary">{translate("state.emptyTitle", copy.state.emptyTitle)}</h3>
        <p className="max-w-xl text-sm text-text-muted">{translate("canvases.placeholderBody", copy.canvases.placeholderBody)}</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {items.map((item) => (
        <article
          key={item.objectName}
          className="rounded-2xl border border-border-subtle bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <header className="flex items-start justify-between gap-6">
            <div className="flex flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-2xl" aria-hidden>📄</span>
                <h3 className="text-lg font-semibold text-text-primary break-all">{item.fileName}</h3>
              </div>
              <div className="text-xs text-text-muted">
                <span className="mr-3">{formatSize(item.sizeBytes)}</span>
                <span>{formatter.format(new Date(item.updatedAt))}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-emphasis focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span aria-hidden>⬇️</span>
                <span>{translate("actions.download", copy.actions.download)}</span>
              </a>
            </div>
          </header>
        </article>
      ))}
    </div>
  );
}


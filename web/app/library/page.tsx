"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AxiosError } from "axios";
import { useTranslation } from "react-i18next";

import type { AppLanguage } from "@qyzmet/i18n";

import { apiClient } from "../../lib/apiClient";
import { useLanguage } from "../providers";
import { FiltersBar } from "../../features/library/FiltersBar";
import {
  TemplateList,
  type LibraryTemplate,
  type TemplateStatus,
} from "../../features/library/TemplateList";
import { CanvasList } from "../../features/library/CanvasList";
import { LIBRARY_COPY, type LibraryText } from "../../features/library/copy";

type LibraryTab = "templates" | "canvases";

type TemplateApiView = {
  id: string;
  titleRu: string;
  titleKz: string;
  descriptionRu: string | null;
  descriptionKz: string | null;
  tags: string[];
  status: TemplateStatus;
  version: number;
  updatedAt: string;
};

type ErrorPayload = {
  messageRu?: string;
  messageKk?: string;
  message?: string;
};

const SEARCH_DEBOUNCE_MS = 280;

const mapTemplate = (item: TemplateApiView): LibraryTemplate => ({
  id: item.id,
  version: item.version,
  titles: {
    ru: item.titleRu,
    kz: item.titleKz,
  },
  descriptions: {
    ru: item.descriptionRu,
    kz: item.descriptionKz,
  },
  tags: item.tags ?? [],
  status: item.status,
  updatedAt: item.updatedAt,
});

const normalizeSearch = (value: string): string | undefined => {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const isAxiosError = (error: unknown): error is AxiosError<ErrorPayload> => {
  return typeof error === "object" && error !== null && "isAxiosError" in error;
};

const deriveErrorMessage = (error: unknown, language: AppLanguage, fallback: string): string => {
  if (isAxiosError(error)) {
    const payload = error.response?.data;
    if (language === "kz") {
      return payload?.messageKk ?? payload?.messageRu ?? payload?.message ?? fallback;
    }
    return payload?.messageRu ?? payload?.messageKk ?? payload?.message ?? fallback;
  }

  return fallback;
};

export default function LibraryPage(): JSX.Element {
  const router = useRouter();
  const { language } = useLanguage();
  const { t } = useTranslation();

  const copy = useMemo<LibraryText>(() => LIBRARY_COPY[language], [language]);
  const translate = useCallback(
    (suffix: string, fallback: string): string => t(`library.${suffix}`, { defaultValue: fallback }),
    [t],
  );

  const [activeTab, setActiveTab] = useState<LibraryTab>("templates");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<TemplateStatus | "all">("all");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [templates, setTemplates] = useState<LibraryTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();

    const timeout = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await apiClient.get<TemplateApiView[]>("/v1/templates", {
          params: {
            status: status === "all" ? undefined : status,
            search: normalizeSearch(search),
          },
          signal: controller.signal,
        });

        if (isCancelled) {
          return;
        }

        setTemplates(response.data.map(mapTemplate));
      } catch (requestError) {
        if (isCancelled || (isAxiosError(requestError) && requestError.code === "ERR_CANCELED")) {
          return;
        }

        const message = deriveErrorMessage(requestError, language, translate("state.error", copy.state.error));
        setError(message);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      isCancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [copy.state.error, language, search, status, reloadToken, translate]);

  const availableTags = useMemo(() => {
    const bucket = new Set<string>();
    for (const template of templates) {
      for (const tag of template.tags) {
        bucket.add(tag);
      }
    }

    return Array.from(bucket).sort();
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    if (selectedTags.length === 0) {
      return templates;
    }

    return templates.filter((template) =>
      selectedTags.every((tag) => template.tags.includes(tag)),
    );
  }, [templates, selectedTags]);

  const handleToggleTag = useCallback((tag: string) => {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) {
        return prev.filter((item) => item !== tag);
      }
      return [...prev, tag];
    });
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearch("");
    setStatus("all");
    setSelectedTags([]);
    setActiveTab("templates");
    setReloadToken((token) => token + 1);
  }, []);

  const handleRetry = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const handleGenerate = useCallback(
    (templateId: string) => {
      router.push(`/chats?templateId=${encodeURIComponent(templateId)}`);
    },
    [router],
  );

  const handleDownload = useCallback(
    (templateId: string) => {
      console.info("Download blank template placeholder", { templateId });
      setInfoMessage(translate("state.downloadInfo", copy.state.downloadInfo));
      window.setTimeout(() => {
        setInfoMessage(null);
      }, 4000);
    },
    [copy.state.downloadInfo, translate],
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10">
      <section className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold text-text-primary">{translate("title", copy.title)}</h1>
        <p className="max-w-3xl text-base text-text-secondary">{translate("subtitle", copy.subtitle)}</p>
      </section>

      {infoMessage ? (
        <div className="relative overflow-hidden rounded-2xl border border-info/30 bg-info/10 px-6 py-4 text-sm text-info" role="status">
          <span className="font-semibold">{translate("state.downloadTitle", copy.state.downloadTitle)}</span>
          <span className="ml-2">{infoMessage}</span>
        </div>
      ) : null}

      <FiltersBar
        search={search}
        onSearchChange={setSearch}
        status={status}
        onStatusChange={setStatus}
        availableTags={availableTags}
        selectedTags={selectedTags}
        onToggleTag={handleToggleTag}
        onReset={handleResetFilters}
        isResetDisabled={
          search.trim().length === 0 && status === "all" && selectedTags.length === 0 && activeTab === "templates"
        }
        activeTab={activeTab}
        onTabChange={setActiveTab}
        copy={copy}
      />

      {activeTab === "templates" ? (
        <TemplateList
          language={language}
          templates={filteredTemplates}
          isLoading={isLoading}
          error={error}
          onRetry={handleRetry}
          onGenerate={handleGenerate}
          onDownload={handleDownload}
          activeTags={selectedTags}
          copy={copy}
        />
      ) : (
        <>
          <CanvasList language={language} copy={copy} />
          <section className="hidden flex flex-col items-center justify-center gap-4 rounded-2xl border border-border-subtle bg-white px-10 py-20 text-center shadow-sm">
          <span className="text-5xl" aria-hidden>
            🗂️
          </span>
          <h2 className="text-xl font-semibold text-text-primary">{translate("canvases.placeholderTitle", copy.canvases.placeholderTitle)}</h2>
          <p className="max-w-xl text-sm text-text-secondary">{translate("canvases.placeholderBody", copy.canvases.placeholderBody)}</p>
          </section>
        </>
      )}
    </main>
  );
}

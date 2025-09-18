"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { AppLanguage } from "@qyzmet/i18n";

import type { LibraryText } from "./copy";

export type TemplateStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export type LibraryTemplate = {
  id: string;
  version: number;
  titles: Record<AppLanguage, string>;
  descriptions: Record<AppLanguage, string | null>;
  tags: string[];
  status: TemplateStatus;
  updatedAt: string;
};

export type TemplateListProps = {
  language: AppLanguage;
  templates: LibraryTemplate[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onGenerate: (templateId: string) => void;
  onDownload: (templateId: string) => void;
  activeTags: string[];
  copy: LibraryText;
};

type StatusVisual = {
  label: string;
  className: string;
};

const statusVariant: Record<TemplateStatus, { icon: string }> = {
  DRAFT: { icon: "📝" },
  PUBLISHED: { icon: "✅" },
  ARCHIVED: { icon: "📦" },
};

const dateFormatters: Record<AppLanguage, Intl.DateTimeFormat> = {
  ru: new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }),
  kz: new Intl.DateTimeFormat("kk-KZ", { dateStyle: "medium", timeStyle: "short" }),
};

export function TemplateList(props: TemplateListProps): JSX.Element {
  const { templates, isLoading, error, onRetry, onGenerate, onDownload, language, activeTags, copy } = props;
  const { t } = useTranslation();

  const translate = (suffix: string, fallback: string): string =>
    t(`library.${suffix}`, { defaultValue: fallback });

  const statusLabels = useMemo<Record<TemplateStatus, StatusVisual>>(
    () => ({
      DRAFT: {
        label: translate("status.draft", copy.status.draft),
        className: "bg-warning-muted text-warning",
      },
      PUBLISHED: {
        label: translate("status.published", copy.status.published),
        className: "bg-success-muted text-success",
      },
      ARCHIVED: {
        label: translate("status.archived", copy.status.archived),
        className: "bg-text-muted/10 text-text-muted",
      },
    }),
    [copy.status, t],
  );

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
          onClick={onRetry}
          className="rounded-lg bg-danger text-white px-4 py-2 text-sm font-semibold shadow-sm transition hover:bg-danger-emphasis focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
        >
          {translate("actions.retry", copy.actions.retry)}
        </button>
      </div>
    );
  }

  if (templates.length === 0) {
    const hasActiveFilters = activeTags.length > 0;
    return (
      <div className="flex w-full flex-col items-center justify-center gap-3 rounded-2xl border border-border-subtle bg-white px-8 py-14 text-center text-text-muted">
        <span className="text-4xl" aria-hidden>
          {hasActiveFilters ? "🔍" : "📁"}
        </span>
        <h3 className="text-lg font-semibold text-text-primary">{translate("state.emptyTitle", copy.state.emptyTitle)}</h3>
        <p className="max-w-xl text-sm text-text-muted">
          {hasActiveFilters ? translate("state.emptyFiltered", copy.state.emptyFiltered) : translate("state.empty", copy.state.empty)}
        </p>
      </div>
    );
  }

  const formatter = dateFormatters[language];

  return (
    <div className="grid gap-4">
      {templates.map((template) => {
        const title = template.titles[language] || template.titles.ru;
        const description = template.descriptions[language] || template.descriptions.ru;
        const status = statusLabels[template.status];
        const icon = statusVariant[template.status].icon;
        const formattedDate = formatter.format(new Date(template.updatedAt));

        return (
          <article
            key={template.id}
            className="rounded-2xl border border-border-subtle bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <header className="flex items-start justify-between gap-6">
              <div className="flex flex-1 flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-2xl" aria-hidden>{icon}</span>
                  <h3 className="text-xl font-semibold text-text-primary">{title}</h3>
                </div>
                {description ? <p className="text-sm text-text-secondary">{description}</p> : null}
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${status.className}`}>
                  {status.label}
                </span>
                <span className="text-xs text-text-muted">
                  {translate("fields.version", copy.fields.version).replace("{{version}}", String(template.version))}
                </span>
                <span className="text-xs text-text-muted">
                  {translate("fields.updatedAt", copy.fields.updatedAt).replace("{{date}}", formattedDate)}
                </span>
              </div>
            </header>

            <div className="mt-4 flex flex-wrap gap-2">
              {template.tags.length ? (
                template.tags.map((tag) => (
                  <span key={tag} className="chip bg-surface-subtle text-xs text-text-secondary">
                    #{tag}
                  </span>
                ))
              ) : (
                <span className="text-xs text-text-muted">{translate("fields.noTags", copy.fields.noTags)}</span>
              )}
            </div>

            <footer className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onGenerate(template.id)}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-emphasis focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span aria-hidden>✨</span>
                <span>{translate("actions.generate", copy.actions.generate)}</span>
              </button>
              <button
                type="button"
                onClick={() => onDownload(template.id)}
                className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-white px-4 py-2 text-sm font-semibold text-text-primary shadow-sm transition hover:border-primary hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span aria-hidden>⬇️</span>
                <span>{translate("actions.download", copy.actions.download)}</span>
              </button>
            </footer>
          </article>
        );
      })}
    </div>
  );
}

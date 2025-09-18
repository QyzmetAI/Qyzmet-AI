"use client";

import { useMemo, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";

import type { LibraryText } from "./copy";
import type { TemplateStatus } from "./TemplateList";

type LibraryTab = "templates" | "canvases";

type FiltersBarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  status: TemplateStatus | "all";
  onStatusChange: (value: TemplateStatus | "all") => void;
  availableTags: string[];
  selectedTags: string[];
  onToggleTag: (tag: string) => void;
  onReset: () => void;
  isResetDisabled: boolean;
  activeTab: LibraryTab;
  onTabChange: (tab: LibraryTab) => void;
  copy: LibraryText;
};

const tabOrder: LibraryTab[] = ["templates", "canvases"];

export function FiltersBar(props: FiltersBarProps): JSX.Element {
  const {
    search,
    onSearchChange,
    status,
    onStatusChange,
    availableTags,
    selectedTags,
    onToggleTag,
    onReset,
    isResetDisabled,
    activeTab,
    onTabChange,
    copy,
  } = props;

  const { t } = useTranslation();

  const translate = (suffix: string, fallback: string): string =>
    t(`library.${suffix}`, { defaultValue: fallback });

  const statusOptions = useMemo(
    () => [
      { value: "all" as const, label: translate("filters.status.all", copy.filters.status.all) },
      { value: "PUBLISHED" as const, label: translate("filters.status.published", copy.filters.status.published) },
      { value: "DRAFT" as const, label: translate("filters.status.draft", copy.filters.status.draft) },
      { value: "ARCHIVED" as const, label: translate("filters.status.archived", copy.filters.status.archived) },
    ],
    [copy.filters.status, t],
  );

  const onSearchInput = (event: ChangeEvent<HTMLInputElement>) => {
    onSearchChange(event.target.value);
  };

  const onStatusSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    onStatusChange(event.target.value as TemplateStatus | "all");
  };

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-white p-6 shadow-sm">
      <header className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-full bg-surface-subtle p-1">
          {tabOrder.map((tab) => {
            const isActive = tab === activeTab;
            const label = translate(`tabs.${tab}`, copy.tabs[tab]);
            return (
              <button
                key={tab}
                type="button"
                className={`rounded-full px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isActive ? "bg-white text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"
                }`}
                onClick={() => onTabChange(tab)}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-white px-3 py-2 text-xs font-semibold text-text-secondary shadow-sm transition hover:border-primary hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
            onClick={onReset}
            disabled={isResetDisabled}
          >
            <span aria-hidden>↺</span>
            <span>{translate("filters.reset", copy.filters.reset)}</span>
          </button>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:items-center">
        <label className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface-subtle px-4 py-2.5 text-sm text-text-secondary focus-within:border-primary focus-within:bg-white focus-within:text-text-primary focus-within:shadow-sm">
          <span aria-hidden>🔎</span>
          <input
            type="search"
            value={search}
            onChange={onSearchInput}
            placeholder={translate("filters.searchPlaceholder", copy.filters.searchPlaceholder)}
            className="w-full bg-transparent text-base text-text-primary placeholder:text-text-muted focus:outline-none"
          />
        </label>

        <label className="flex items-center gap-3 text-sm text-text-secondary">
          <span className="font-medium text-text-primary">{translate("filters.status.label", copy.filters.status.label)}</span>
          <select
            value={status}
            onChange={onStatusSelect}
            className="w-full rounded-lg border border-border-subtle bg-white px-3 py-2 text-sm font-medium text-text-primary shadow-xs transition focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary-muted/40"
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
          {translate("filters.tags", copy.filters.tags)}
        </span>
        {availableTags.length === 0 ? (
          <span className="text-xs text-text-muted">{translate("filters.noTags", copy.filters.noTags)}</span>
        ) : (
          availableTags.map((tag) => {
            const isActive = selectedTags.includes(tag);
            return (
              <button
                type="button"
                key={tag}
                onClick={() => onToggleTag(tag)}
                className={`chip text-xs font-semibold transition ${
                  isActive ? "bg-primary text-white" : "bg-surface-subtle text-text-secondary hover:bg-white"
                }`}
              >
                #{tag}
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

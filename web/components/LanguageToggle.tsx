"use client";

import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { SUPPORTED_LANGUAGES, type AppLanguage } from "@qyzmet/i18n";

import { useLanguage } from "../app/providers";

const LANGUAGE_CODES: AppLanguage[] = Array.from(SUPPORTED_LANGUAGES);

export function LanguageToggle(): JSX.Element {
  const { language, setLanguage } = useLanguage();
  const { t } = useTranslation();

  const handleSelect = useCallback(
    (next: AppLanguage) => {
      if (next === language) {
        return;
      }
      setLanguage(next);
    },
    [language, setLanguage],
  );

  return (
    <div className="flex w-full max-w-xs items-center justify-between gap-3 rounded-2xl bg-surface-elevated px-4 py-3 shadow-sm">
      <span className="text-sm font-medium text-text-secondary">{t("language.toggleLabel")}</span>
      <div className="flex items-center gap-2 rounded-xl bg-surface px-1 py-1">
        {LANGUAGE_CODES.map((code) => {
          const isActive = code === language;
          return (
            <button
              key={code}
              type="button"
              aria-pressed={isActive}
              className={`rounded-xl px-3 py-1 text-sm font-semibold transition-colors ${
                isActive
                  ? "bg-primary text-white shadow"
                  : "text-text-secondary hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              }`}
              onClick={() => handleSelect(code)}
            >
              {t(`language.options.${code}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

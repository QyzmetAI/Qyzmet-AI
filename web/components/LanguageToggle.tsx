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
    <div className="inline-flex items-center gap-3 rounded-full bg-surface-elevated/80 px-3 py-2 ring-1 ring-border-subtle backdrop-blur-sm shadow-xs">
      <span className="text-xs font-medium text-text-secondary">{t("language.toggleLabel")}</span>
      <div className="flex items-center gap-1 rounded-full bg-surface-subtle p-0.5">
        {LANGUAGE_CODES.map((code) => {
          const isActive = code === language;
          return (
            <button
              key={code}
              type="button"
              aria-pressed={isActive}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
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

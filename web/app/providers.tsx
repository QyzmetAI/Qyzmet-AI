"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { I18nextProvider } from "react-i18next";

import { FALLBACK_LANGUAGE, SUPPORTED_LANGUAGES, type AppLanguage } from "@qyzmet/i18n";
import { createI18nClient } from "@qyzmet/i18n/react";
import { initWebTelemetry } from "../lib/telemetry"; // легкая инициализация OTEL

const STORAGE_KEY = "qyzmet:language";

type LanguageContextValue = {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
};

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

const isAppLanguage = (value: unknown): value is AppLanguage =>
  typeof value === "string" && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);

const readStoredLanguage = (): AppLanguage | null => {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isAppLanguage(stored)) {
      return stored;
    }
  } catch {
    return null;
  }

  return null;
};

const persistLanguage = (value: AppLanguage): void => {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* ignore */
  }
};

export function I18nProvider({ children }: PropsWithChildren): JSX.Element {
  const [i18n] = useState(() => createI18nClient());
  const [language, setLanguageState] = useState<AppLanguage>(FALLBACK_LANGUAGE);

  useEffect(() => {
    // Запуск клиентской телеметрии (не падает при отсутствии пакетов)
    void initWebTelemetry();

    const stored = readStoredLanguage();

    if (stored) {
      void i18n.changeLanguage(stored);
      setLanguageState(stored);
      return;
    }

    void i18n.changeLanguage(FALLBACK_LANGUAGE);
    persistLanguage(FALLBACK_LANGUAGE);
  }, [i18n]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = language;
    }
  }, [language]);

  const setLanguage = useCallback(
    (next: AppLanguage) => {
      if (!SUPPORTED_LANGUAGES.includes(next)) {
        return;
      }

      setLanguageState(next);
      persistLanguage(next);
      void i18n.changeLanguage(next);
    },
    [i18n],
  );

  const contextValue = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
    }),
    [language, setLanguage],
  );

  return (
    <LanguageContext.Provider value={contextValue}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error("useLanguage должен вызываться внутри I18nProvider");
  }

  return context;
}

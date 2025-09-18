import { createInstance, type Resource, type i18n } from "i18next";
import { initReactI18next } from "react-i18next";

import kz from "./kz.json";
import ru from "./ru.json";

export type AppLanguage = "ru" | "kz";

export const FALLBACK_LANGUAGE: AppLanguage = "ru";
export const SUPPORTED_LANGUAGES = ["ru", "kz"] as const satisfies Readonly<AppLanguage[]>;

export const resources = {
  ru: {
    translation: ru,
  },
  kz: {
    translation: kz,
  },
} satisfies Resource;

export function createI18nClient(): i18n {
  const instance = createInstance();

  instance.use(initReactI18next).init({
    resources,
    lng: FALLBACK_LANGUAGE,
    fallbackLng: FALLBACK_LANGUAGE,
    supportedLngs: Array.from(SUPPORTED_LANGUAGES),
    defaultNS: "translation",
    ns: ["translation"],
    interpolation: { escapeValue: false },
    initImmediate: false,
    returnNull: false,
  });

  return instance;
}

export type AppTranslationResources = typeof resources;
export type AppI18n = ReturnType<typeof createI18nClient>;

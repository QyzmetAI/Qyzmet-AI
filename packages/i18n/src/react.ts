"use client";

import { createInstance, type i18n } from "i18next";
import { initReactI18next } from "react-i18next";

import { FALLBACK_LANGUAGE, resources, SUPPORTED_LANGUAGES } from "./index";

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

export type AppI18n = ReturnType<typeof createI18nClient>;

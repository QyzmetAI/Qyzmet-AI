import { type Resource } from "i18next";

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
export type AppTranslationResources = typeof resources;

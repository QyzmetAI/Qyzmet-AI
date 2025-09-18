"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AxiosError } from "axios";

import type { AppLanguage } from "@qyzmet/i18n";

import { apiClient } from "../../../../lib/apiClient";
import { useLanguage } from "../../../providers";

type TemplatePreviewPlaceholder = {
  token: string;
  sample: string;
  status: "ok" | "unknown";
  descriptionRu: string;
  descriptionKk: string;
};

type TemplatePreviewWarning = {
  code: "UNKNOWN_PLACEHOLDER";
  placeholder?: string;
  messageRu: string;
  messageKk: string;
};

type TemplateFrontMatter = {
  tone: string;
  voice: string;
  audience: string;
  requiredSections: string[];
  closingFormula?: string;
  signatureBlock?: string;
  bulletsStyle?: string;
  citationsRequired?: boolean;
  maxLength?: number;
  bannedPhrases?: string[];
  placeholders?: string[];
};

type TemplatePreviewResponse = {
  templateId: string;
  templateVersion: number;
  titles: Record<"ru" | "kz", string>;
  descriptions: Record<"ru" | "kz", string | null>;
  language: "RU" | "KZ";
  metadata: TemplateFrontMatter;
  placeholders: TemplatePreviewPlaceholder[];
  warnings: TemplatePreviewWarning[];
  previewMarkdown: string;
  generatedAt: string;
};

type PreviewCache = {
  data: TemplatePreviewResponse | null;
  isLoading: boolean;
  error: string | null;
};

type ErrorPayload = {
  message?: string;
  messageRu?: string;
  messageKk?: string;
};

type PreviewCopy = {
  header: {
    title: string;
    subtitle: string;
    back: string;
    version: string;
    generatedAt: string;
  };
  toggles: {
    ru: string;
    kz: string;
  };
  actions: {
    retry: string;
  };
  state: {
    loading: string;
    error: string;
    noTemplate: string;
  };
  warnings: {
    title: string;
    unknownPlaceholder: string;
  };
  metadata: {
    title: string;
    tone: string;
    voice: string;
    audience: string;
    required: string;
    closingFormula: string;
    signatureBlock: string;
    bulletsStyle: string;
    citationsRequired: string;
    citationsYes: string;
    citationsNo: string;
    maxLength: string;
    bannedPhrases: string;
    placeholders: string;
    empty: string;
  };
  placeholders: {
    title: string;
    columns: {
      token: string;
      sample: string;
      description: string;
      status: string;
    };
    empty: string;
    statusOk: string;
    statusUnknown: string;
  };
  preview: {
    title: string;
  };
};

const PREVIEW_COPY: Record<AppLanguage, PreviewCopy> = {
  ru: {
    header: {
      title: "Предпросмотр шаблона",
      subtitle: "Посмотрите, как шаблон будет вести себя в Canvas до публикации или генерации.",
      back: "Назад в библиотеку",
      version: "Версия {{version}}",
      generatedAt: "Сформировано {{date}}",
    },
    toggles: {
      ru: "Русская версия",
      kz: "Казахская версия",
    },
    actions: {
      retry: "Повторить",
    },
    state: {
      loading: "Готовим предпросмотр…",
      error: "Не удалось загрузить предпросмотр. Попробуйте еще раз.",
      noTemplate: "Шаблон не найден. Вернитесь в библиотеку и выберите элемент заново.",
    },
    warnings: {
      title: "Внимание",
      unknownPlaceholder:
        "В предпросмотре есть плейсхолдеры, которые система не распознала. Уточните шаблон перед публикацией.",
    },
    metadata: {
      title: "Настройки шаблона",
      tone: "Тон",
      voice: "Голос",
      audience: "Аудитория",
      required: "Обязательные разделы",
      closingFormula: "Форма завершения",
      signatureBlock: "Блок подписи",
      bulletsStyle: "Стиль списков",
      citationsRequired: "Требуются цитаты",
      citationsYes: "Да",
      citationsNo: "Нет",
      maxLength: "Максимальная длина (символы)",
      bannedPhrases: "Запрещенные фразы",
      placeholders: "Оригинальные плейсхолдеры",
      empty: "Не указано",
    },
    placeholders: {
      title: "Заполненные плейсхолдеры",
      columns: {
        token: "Плейсхолдер",
        sample: "Пример значения",
        description: "Описание",
        status: "Статус",
      },
      empty: "Плейсхолдеров нет.",
      statusOk: "готово",
      statusUnknown: "проверить",
    },
    preview: {
      title: "Содержимое предпросмотра",
    },
  },
  kz: {
    header: {
      title: "Шаблонды алдын ала қарау",
      subtitle: "Жариялаудан немесе генерациядан бұрын шаблон Canvas-та қалай көрінетінін тексеріңіз.",
      back: "Кітапханаға оралу",
      version: "{{version}}-нұсқа",
      generatedAt: "{{date}} қалыптастырылды",
    },
    toggles: {
      ru: "Орысша нұсқа",
      kz: "Қазақша нұсқа",
    },
    actions: {
      retry: "Қайта көру",
    },
    state: {
      loading: "Алдын ала қарау дайындалуда…",
      error: "Алдын ала қарауды жүктеу мүмкін болмады. Кейінірек қайталап көріңіз.",
      noTemplate: "Шаблон идентификаторы табылмады. Кітапханаға оралып, элементті қайта таңдаңыз.",
    },
    warnings: {
      title: "Назар аударыңыз",
      unknownPlaceholder:
        "Алдын ала қарауда жүйе танымаған плейсхолдерлер бар. Жариялаудан бұрын шаблонды тексеріңіз.",
    },
    metadata: {
      title: "Шаблон параметрлері",
      tone: "Тон",
      voice: "Дауыс",
      audience: "Аудитория",
      required: "Міндетті бөлімдер",
      closingFormula: "Аяқтау формасы",
      signatureBlock: "Қол қою блогы",
      bulletsStyle: "Тізім стилі",
      citationsRequired: "Дереккөздер қажет",
      citationsYes: "Иә",
      citationsNo: "Жоқ",
      maxLength: "Максимал ұзындық (таңба)",
      bannedPhrases: "Тыйым салынған сөздер",
      placeholders: "Бастапқы плейсхолдерлер",
      empty: "Көрсетілмеген",
    },
    placeholders: {
      title: "Толтырылған плейсхолдерлер",
      columns: {
        token: "Плейсхолдер",
        sample: "Мысал мәні",
        description: "Сипаттама",
        status: "Күйі",
      },
      empty: "Плейсхолдерлер жоқ.",
      statusOk: "дайын",
      statusUnknown: "тексеру",
    },
    preview: {
      title: "Алдын ала қараудың мазмұны",
    },
  },
};

const previewDateFormatters: Record<AppLanguage, Intl.DateTimeFormat> = {
  ru: new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }),
  kz: new Intl.DateTimeFormat("kk-KZ", { dateStyle: "medium", timeStyle: "short" }),
};

const isAxiosError = (error: unknown): error is AxiosError<ErrorPayload> => {
  return typeof error === "object" && error !== null && "isAxiosError" in error;
};

const deriveErrorMessage = (error: unknown, lang: AppLanguage, fallback: string): string => {
  if (isAxiosError(error)) {
    const payload = error.response?.data;
    if (lang === "kz") {
      return payload?.messageKk ?? payload?.messageRu ?? payload?.message ?? fallback;
    }
    return payload?.messageRu ?? payload?.messageKk ?? payload?.message ?? fallback;
  }
  return fallback;
};


export default function TemplatePreviewPage(): JSX.Element {
  const router = useRouter();
  const params = useParams();
  const rawTemplateId = params?.id;
  const templateId = Array.isArray(rawTemplateId) ? rawTemplateId[0] : rawTemplateId;
  const { language: uiLanguage } = useLanguage();
  const copy = useMemo(() => PREVIEW_COPY[uiLanguage], [uiLanguage]);
  const [activeLang, setActiveLang] = useState<AppLanguage>(uiLanguage);
  const [previewState, setPreviewState] = useState<Record<AppLanguage, PreviewCache>>({
    ru: { data: null, isLoading: false, error: null },
    kz: { data: null, isLoading: false, error: null },
  });

  useEffect(() => {
    setActiveLang(uiLanguage);
  }, [uiLanguage]);

  const isTemplateIdValid = typeof templateId === "string" && templateId.trim().length > 0;

  useEffect(() => {
    if (!isTemplateIdValid) {
      return;
    }

    const cache = previewState[activeLang];
    if (cache.data || cache.isLoading) {
      return;
    }

    const langForRequest = activeLang;
    const controller = new AbortController();

    setPreviewState((state) => ({
      ...state,
      [langForRequest]: { ...state[langForRequest], isLoading: true, error: null },
    }));

    apiClient
      .get<TemplatePreviewResponse>(`/v1/templates/${templateId}/preview`, {
        params: { lang: langForRequest },
        signal: controller.signal,
      })
      .then((response) => {
        setPreviewState((state) => ({
          ...state,
          [langForRequest]: { data: response.data, isLoading: false, error: null },
        }));
      })
      .catch((error) => {
        if (isAxiosError(error) && error.code === "ERR_CANCELED") {
          setPreviewState((state) => ({
            ...state,
            [langForRequest]: { ...state[langForRequest], isLoading: false },
          }));
          return;
        }

        setPreviewState((state) => ({
          ...state,
          [langForRequest]: {
            ...state[langForRequest],
            isLoading: false,
            error: deriveErrorMessage(error, uiLanguage, copy.state.error),
          },
        }));
      });

    return () => {
      controller.abort();
    };
  }, [activeLang, copy.state.error, isTemplateIdValid, previewState, templateId, uiLanguage]);

  const handleGoBack = useCallback(() => {
    router.push("/library");
  }, [router]);

  const handleRetry = useCallback(() => {
    setPreviewState((state) => ({
      ...state,
      [activeLang]: { data: null, isLoading: false, error: null },
    }));
  }, [activeLang]);

  const currentPreview = previewState[activeLang];
  const templateData = currentPreview.data;

  const templateTitle = templateData
    ? templateData.titles[activeLang] || templateData.titles[uiLanguage] || templateData.titles.ru
    : "";
  const templateDescription = templateData
    ? templateData.descriptions[activeLang] ??
      templateData.descriptions[uiLanguage] ??
      templateData.descriptions.ru ??
      ""
    : "";
  const formattedGeneratedAt =
    templateData !== null
      ? previewDateFormatters[uiLanguage].format(new Date(templateData.generatedAt))
      : "";

  const metadata = templateData?.metadata;
  const requiredSections = metadata?.requiredSections ?? [];
  const bannedPhrases = metadata?.bannedPhrases ?? [];
  const originalPlaceholders = metadata?.placeholders ?? [];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10">
      <button
        type="button"
        onClick={handleGoBack}
        className="inline-flex w-fit items-center gap-2 rounded-lg border border-border-subtle bg-white px-4 py-2 text-sm font-semibold text-text-primary shadow-sm transition hover:border-primary hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span aria-hidden>←</span>
        <span>{copy.header.back}</span>
      </button>

      <section className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold uppercase tracking-wide text-primary">
            {copy.header.title}
          </span>
          <h1 className="text-3xl font-semibold text-text-primary">{templateTitle || "—"}</h1>
          {templateDescription ? (
            <p className="max-w-3xl text-sm text-text-secondary">{templateDescription}</p>
          ) : null}
        </div>

        {templateData ? (
          <div className="flex flex-wrap items-center gap-4 text-sm text-text-muted">
            <span>
              {copy.header.version.replace("{{version}}", String(templateData.templateVersion))}
            </span>
            <span>•</span>
            <span>{copy.header.generatedAt.replace("{{date}}", formattedGeneratedAt)}</span>
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap gap-3">
        {(["ru", "kz"] as AppLanguage[]).map((lang) => (
          <button
            key={lang}
            type="button"
            onClick={() => setActiveLang(lang)}
            className={
              lang === activeLang
                ? "inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                : "inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-white px-4 py-2 text-sm font-semibold text-text-primary shadow-sm transition hover:border-primary hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            }
          >
            <span aria-hidden>{lang === "ru" ? "🇷🇺" : "🇰🇿"}</span>
            <span>{copy.toggles[lang]}</span>
          </button>
        ))}
      </div>

      {!isTemplateIdValid ? (
        <div className="rounded-2xl border border-danger/30 bg-danger/10 px-6 py-5 text-sm text-danger">
          {copy.state.noTemplate}
        </div>
      ) : currentPreview.isLoading && !templateData ? (
        <div className="flex w-full items-center justify-center rounded-2xl border border-border-subtle bg-white py-16">
          <div className="flex items-center gap-3 text-text-muted">
            <span
              className="inline-flex h-6 w-6 animate-spin rounded-full border-2 border-primary/20 border-t-primary"
              aria-hidden
            />
            <span>{copy.state.loading}</span>
          </div>
        </div>
      ) : currentPreview.error ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-danger/30 bg-danger/10 px-6 py-5 text-sm text-danger">
          <span className="font-semibold">{currentPreview.error}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-2 rounded-lg bg-danger px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-danger-emphasis focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
          >
            <span aria-hidden>↻</span>
            <span>{copy.actions.retry}</span>
          </button>
        </div>
      ) : templateData ? (
        <>
          {templateData.warnings.length ? (
            <section className="rounded-2xl border border-warning/30 bg-warning/10 px-6 py-5 text-sm text-warning">
              <h2 className="mb-2 flex items-center gap-2 text-base font-semibold">
                <span aria-hidden>⚠️</span>
                <span>{copy.warnings.title}</span>
              </h2>
              <p className="text-sm text-warning">{copy.warnings.unknownPlaceholder}</p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-warning">
                {templateData.warnings.map((warning) => (
                  <li key={warning.placeholder ?? warning.code}>
                    {activeLang === "kz" ? warning.messageKk : warning.messageRu}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="grid gap-6 md:grid-cols-2">
            <article className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-text-primary">{copy.metadata.title}</h2>
              <dl className="grid gap-3">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-text-muted">
                    {copy.metadata.tone}
                  </dt>
                  <dd className="text-sm text-text-primary">{metadata?.tone ?? copy.metadata.empty}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-text-muted">
                    {copy.metadata.voice}
                  </dt>
                  <dd className="text-sm text-text-primary">
                    {metadata?.voice ?? copy.metadata.empty}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-text-muted">
                    {copy.metadata.audience}
                  </dt>
                  <dd className="text-sm text-text-primary">
                    {metadata?.audience ?? copy.metadata.empty}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-text-muted">
                    {copy.metadata.citationsRequired}
                  </dt>
                  <dd className="text-sm text-text-primary">
                    {metadata?.citationsRequired ? copy.metadata.citationsYes : copy.metadata.citationsNo}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-text-muted">
                    {copy.metadata.maxLength}
                  </dt>
                  <dd className="text-sm text-text-primary">
                    {metadata?.maxLength ?? copy.metadata.empty}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-wide text-text-muted">
                  {copy.metadata.required}
                </span>
                {requiredSections.length ? (
                  <div className="flex flex-wrap gap-2">
                    {requiredSections.map((section) => (
                      <span
                        key={section}
                        className="rounded-full bg-surface-subtle px-3 py-1 text-xs font-medium text-text-secondary"
                      >
                        {section}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-sm text-text-secondary">{copy.metadata.empty}</span>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-wide text-text-muted">
                  {copy.metadata.closingFormula}
                </span>
                <span className="text-sm text-text-primary">
                  {metadata?.closingFormula ?? copy.metadata.empty}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-wide text-text-muted">
                  {copy.metadata.signatureBlock}
                </span>
                <span className="text-sm text-text-primary">
                  {metadata?.signatureBlock ?? copy.metadata.empty}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-wide text-text-muted">
                  {copy.metadata.bulletsStyle}
                </span>
                <span className="text-sm text-text-primary">
                  {metadata?.bulletsStyle ?? copy.metadata.empty}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-wide text-text-muted">
                  {copy.metadata.bannedPhrases}
                </span>
                {bannedPhrases.length ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm text-text-primary">
                    {bannedPhrases.map((phrase) => (
                      <li key={phrase}>{phrase}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-sm text-text-secondary">{copy.metadata.empty}</span>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-wide text-text-muted">
                  {copy.metadata.placeholders}
                </span>
                {originalPlaceholders.length ? (
                  <div className="flex flex-wrap gap-2">
                    {originalPlaceholders.map((placeholder) => (
                      <span
                        key={placeholder}
                        className="rounded border border-border-subtle bg-surface-subtle px-2 py-1 text-xs text-text-secondary"
                      >
                        {placeholder}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-sm text-text-secondary">{copy.metadata.empty}</span>
                )}
              </div>
            </article>

            <article className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-text-primary">{copy.placeholders.title}</h2>
              {templateData.placeholders.length ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-border-subtle text-left text-sm">
                    <thead className="bg-surface-subtle text-xs uppercase tracking-wide text-text-muted">
                      <tr>
                        <th className="px-4 py-3">{copy.placeholders.columns.token}</th>
                        <th className="px-4 py-3">{copy.placeholders.columns.sample}</th>
                        <th className="px-4 py-3">{copy.placeholders.columns.description}</th>
                        <th className="px-4 py-3">{copy.placeholders.columns.status}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle bg-white text-sm text-text-primary">
                      {templateData.placeholders.map((placeholder) => (
                        <tr key={placeholder.token}>
                          <td className="px-4 py-3 font-mono text-xs text-text-secondary">
                            {placeholder.token}
                          </td>
                          <td className="px-4 py-3">{placeholder.sample}</td>
                          <td className="px-4 py-3">
                            {activeLang === "kz"
                              ? placeholder.descriptionKk
                              : placeholder.descriptionRu}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={
                                placeholder.status === "ok"
                                  ? "inline-flex rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success"
                                  : "inline-flex rounded-full bg-warning/10 px-3 py-1 text-xs font-semibold text-warning"
                              }
                            >
                              {placeholder.status === "ok"
                                ? copy.placeholders.statusOk
                                : copy.placeholders.statusUnknown}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-text-secondary">{copy.placeholders.empty}</p>
              )}
            </article>
          </section>

          <section className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-text-primary">{copy.preview.title}</h2>
            <div className="max-h-[480px] overflow-y-auto rounded-2xl border border-border-subtle bg-surface-subtle px-4 py-4 text-sm text-text-primary">
              <pre className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                {templateData.previewMarkdown}
              </pre>
            </div>
          </section>
        </>
      ) : null}
    </main>
  );
}

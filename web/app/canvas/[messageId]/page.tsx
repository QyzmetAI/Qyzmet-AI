"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AxiosError } from "axios";
import { useTranslation } from "react-i18next";

import { Button } from "@qyzmet/ui";

import { apiClient } from "../../../lib/apiClient";
import { CanvasEditor } from "../../../features/canvas/Editor";

type CanvasMessageResponse = {
  id: string;
  chatId: string;
  role: string;
  contentMarkdown: string;
  meta?: Record<string, unknown> | null;
  createdAt: string;
};

type MessageMeta = {
  archived?: boolean;
  reported?: boolean;
};

type PageProps = {
  params: {
    messageId: string;
  };
};

const parseMeta = (input: unknown): MessageMeta => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }

  const raw = input as Record<string, unknown>;

  return {
    archived: raw.archived === true,
    reported: raw.reported === true || typeof raw.reportedAt === "string",
  };
};

export default function CanvasMessagePage({ params }: PageProps): JSX.Element {
  const { messageId } = params;
  const { t, i18n } = useTranslation();
  const router = useRouter();

  const [message, setMessage] = useState<CanvasMessageResponse | null>(null);
  const [meta, setMeta] = useState<MessageMeta>({});
  const [content, setContent] = useState<string>("");
  const [initialContent, setInitialContent] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const locale = useMemo(() => (i18n.language === "kz" ? "kk-KZ" : "ru-RU"), [i18n.language]);

  const fetchMessage = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiClient.get<CanvasMessageResponse>(`/v1/chats/messages/${messageId}`);
      const data = response.data;
      const role = (data.role ?? "").toString().toLowerCase();

      if (role !== "assistant") {
        setMessage(null);
        setMeta({});
        setInitialContent("");
        setContent("");
        setError(
          t("canvas.page.state.notAssistant", {
            defaultValue: "Редактировать можно только ответы наставника.",
          }),
        );
        return;
      }

      const normalizedContent = data.contentMarkdown ?? "";

      setMessage(data);
      setMeta(parseMeta(data.meta));
      setInitialContent(normalizedContent);
      setContent(normalizedContent);
    } catch (unknownError) {
      let messageText = t("canvas.page.state.error", { defaultValue: "Не удалось загрузить сообщение" });

      if (unknownError instanceof AxiosError) {
        const status = unknownError.response?.status ?? null;
        if (status === 404) {
          messageText = t("canvas.page.state.notFound", { defaultValue: "Сообщение не найдено или удалено." });
        } else if (typeof (unknownError.response?.data as any)?.message === "string") {
          messageText = (unknownError.response!.data as any).message as string;
        }
      }

      setMessage(null);
      setMeta({});
      setInitialContent("");
      setContent("");
      setError(messageText);
    } finally {
      setIsLoading(false);
    }
  }, [messageId, t]);

  useEffect(() => {
    void fetchMessage();
  }, [fetchMessage]);

  const handleBack = useCallback(() => {
    router.push("/chats");
  }, [router]);

  const handleReset = useCallback(() => {
    setContent(initialContent);
  }, [initialContent]);

  const isDirty = content !== initialContent;

  const formattedDate = useMemo(() => {
    if (!message) {
      return null;
    }

    const timestamp = new Date(message.createdAt);

    if (Number.isNaN(timestamp.getTime())) {
      return null;
    }

    return new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
      timeStyle: "short",
    }).format(timestamp);
  }, [locale, message]);

  const title = t("canvas.page.title", { defaultValue: "Canvas" });
  const subtitle = t("canvas.page.subtitle", {
    defaultValue: "Редактируйте ответ наставника, добавляйте маркеры и стили перед экспортом.",
  });

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold text-text-primary">{title}</h1>
          <p className="max-w-3xl text-sm text-text-secondary">{subtitle}</p>
        </div>
        <Button type="button" variant="secondary" onClick={handleBack}>
          {t("canvas.page.back", { defaultValue: "К чатам" })}
        </Button>
      </header>

      {isLoading ? (
        <section className="flex min-h-[320px] items-center justify-center rounded-2xl border border-border-subtle bg-white shadow-sm">
          <div className="flex items-center gap-3 text-text-secondary">
            <span className="inline-flex h-6 w-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden />
            <span>{t("canvas.page.state.loading", { defaultValue: "Загружаем данные сообщения..." })}</span>
          </div>
        </section>
      ) : error ? (
        <section className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-danger/30 bg-danger/10 px-8 py-12 text-center text-danger">
          <p className="text-base font-medium">{error}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button type="button" variant="danger" onClick={() => void fetchMessage()}>
              {t("canvas.page.state.retry", { defaultValue: "Повторить" })}
            </Button>
            <Button type="button" variant="ghost" onClick={handleBack}>
              {t("canvas.page.back", { defaultValue: "К чатам" })}
            </Button>
          </div>
        </section>
      ) : message ? (
        <>
          <section className="rounded-2xl border border-border-subtle bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                {formattedDate ? (
                  <p className="text-sm font-medium text-text-primary">
                    {t("canvas.page.info.generatedAt", { defaultValue: "Ответ получен {{date}}", date: formattedDate })}
                  </p>
                ) : null}
                <p className="text-xs text-text-secondary">
                  {t("canvas.page.unsaved", {
                    defaultValue: "Изменения сохраняются локально. Экспорт и сохранение появятся позже.",
                  })}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {meta.archived ? (
                  <span className="chip text-xs">{t("canvas.page.info.archived", { defaultValue: "В архиве" })}</span>
                ) : null}
                {meta.reported ? (
                  <span className="chip text-xs text-warning">
                    {t("canvas.page.info.reported", { defaultValue: "Помечено жалобой" })}
                  </span>
                ) : null}
                {isDirty ? (
                  <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
                    {t("canvas.page.actions.reset", { defaultValue: "Вернуть оригинал" })}
                  </Button>
                ) : null}
              </div>
            </div>
          </section>

          <CanvasEditor value={content} onChange={setContent} isBusy={false} />
        </>
      ) : null}
    </main>
  );
}


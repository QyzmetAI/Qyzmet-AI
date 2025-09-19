"use client";

import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@qyzmet/ui";

import { useLanguage } from "../../app/providers";
import { CHAT_COPY } from "./copy";
import type { ChatText } from "./copy";
import { MessageActions } from "./MessageActions";

export type ChatMessageRole = "user" | "assistant" | "system";

export type ChatMessageView = {
  id: string;
  chatId: string;
  role: ChatMessageRole;
  content: string;
  createdAt: string;
  authorId: string | null;
  meta?: Record<string, unknown> | null;
  status?: "ready" | "pending" | "error";
};

export type MessageListProps = {
  messages: ChatMessageView[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onOpenInCanvas?: (messageId: string) => void;
  onArchive?: (messageId: string) => void;
  onReport?: (messageId: string) => void;
  onDelete?: (messageId: string) => void;
};

const hasMentorMode = (meta?: Record<string, unknown> | null): boolean =>
  Boolean(meta && typeof meta === "object" && (meta as { mentorMode?: unknown }).mentorMode === true);

export function MessageList(props: MessageListProps): JSX.Element {
  const { messages, isLoading, error, onRetry, onOpenInCanvas, onArchive, onReport, onDelete } = props;
  const listRef = useRef<HTMLDivElement>(null);
  const { language } = useLanguage();
  const { t } = useTranslation();
  const copy = CHAT_COPY[language];

  const formatter = useMemo(() => {
    const locale = language === "kz" ? "kk-KZ" : "ru-RU";
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "short",
      timeStyle: "short",
    });
  }, [language]);

  useEffect(() => {
    const node = listRef.current;
    if (!node) {
      return;
    }

    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages]);

  if (isLoading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-border-subtle bg-white shadow-sm">
        <div className="flex items-center gap-3 text-text-secondary">
          <span className="inline-flex h-6 w-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden />
          <span>{t("chat.state.loading", { defaultValue: copy.state.loading })}</span>
        </div>
      </div>
    );
  }

  if (error) {
    const retryLabel = t("chat.actions.retry", { defaultValue: "Повторить" });

    return (
      <div className="flex min-h-[200px] flex-col items-center justify-center gap-4 rounded-2xl border border-danger/30 bg-danger/10 px-8 py-12 text-center text-danger">
        <p className="text-base font-medium">{error}</p>
        {onRetry ? (
          <Button type="button" variant="danger" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : null}
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 rounded-2xl border border-border-subtle bg-white px-8 py-12 text-center">
        <span className="text-4xl" aria-hidden>
          💬
        </span>
        <h3 className="text-lg font-semibold text-text-primary">
          {t("chat.state.emptyTitle", { defaultValue: copy.state.emptyTitle })}
        </h3>
        <p className="max-w-xl text-sm text-text-secondary">
          {t("chat.state.emptyDescription", { defaultValue: copy.state.emptyDescription })}
        </p>
      </div>
    );
  }

  return (
    <div
      ref={listRef}
      className="relative flex max-h-[480px] flex-col gap-4 overflow-y-auto rounded-2xl border border-border-subtle bg-white p-4 shadow-sm"
      aria-live="polite"
    >
      {messages.map((message) => {
        const isUser = message.role === "user";
        const alignment = isUser ? "items-end" : "items-start";
        const bubbleStyles = isUser
          ? "bg-primary text-white"
          : "bg-surface-subtle text-text-primary";
        const timestamp = formatter.format(new Date(message.createdAt));
        const status = message.status ?? "ready";
        const isPending = status === "pending";
        const isError = status === "error";
        const mentorBadge =
          message.role === "assistant" && hasMentorMode(message.meta)
            ? (
                <span className="rounded-full bg-primary-muted px-2 py-0.5 text-[11px] font-semibold text-primary">
                  {t("chat.composer.mentorBadge", { defaultValue: copy.composer.mentorBadge })}
                </span>
              )
            : null;

        return (
          <div key={message.id} className={`flex flex-col gap-2 ${alignment}`}>
            <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
              {mentorBadge}
              <span>
                {message.role === "assistant"
                  ? t("chat.messages.assistantLabel", { defaultValue: copy.messages.assistantLabel })
                  : t("chat.messages.userLabel", { defaultValue: copy.messages.userLabel })}
              </span>
              <span aria-hidden>•</span>
              <time dateTime={message.createdAt}>{timestamp}</time>
              {isPending ? (
                <span className="flex items-center gap-1 text-primary">
                  <span className="inline-flex h-3 w-3 animate-spin rounded-full border border-primary/40 border-t-transparent" aria-hidden />
                  {t("chat.state.awaitingModel", { defaultValue: copy.state.awaitingModel })}
                </span>
              ) : null}
              {isError ? (
                <span className="text-danger">
                  {t("chat.errors.generic", { defaultValue: copy.errors.generic })}
                </span>
              ) : null}
            </div>

            <div className={`max-w-[640px] rounded-2xl px-4 py-3 shadow-sm ${bubbleStyles}`}>
              <pre className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                {message.content}
              </pre>
            </div>

            {message.role === "assistant" ? (
              <MessageActions
                onOpenInCanvas={onOpenInCanvas ? () => onOpenInCanvas(message.id) : undefined}
                onArchive={onArchive ? () => onArchive(message.id) : undefined}
                onReport={onReport ? () => onReport(message.id) : undefined}
                onDelete={onDelete ? () => onDelete(message.id) : undefined}
                disabled
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

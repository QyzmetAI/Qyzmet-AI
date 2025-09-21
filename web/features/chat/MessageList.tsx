"use client";

import { useEffect, useMemo, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTranslation } from "react-i18next";

import { Button } from "@qyzmet/ui";

import { useLanguage } from "../../app/providers";
import { CHAT_COPY } from "./copy";
import type { ChatText } from "./copy";
import { MessageActions } from "./MessageActions";

export type ChatMessageRole = "user" | "assistant" | "system";

type MessageMeta = Record<string, unknown> & {
  mentorMode?: boolean;
  archived?: boolean;
  archivedAt?: string;
  reportedAt?: string;
  reportReason?: string;
};

export type ChatMessageView = {
  id: string;
  chatId: string;
  role: ChatMessageRole;
  content: string;
  createdAt: string;
  authorId: string | null;
  meta?: Record<string, unknown> | null;
  status?: "ready" | "pending" | "error";
  reported?: boolean;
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
  pendingActions?: Record<string, boolean>;
};

const hasMentorMode = (meta?: MessageMeta | null): boolean => Boolean(meta?.mentorMode === true);

const getMeta = (raw?: Record<string, unknown> | null): MessageMeta => {
  if (!raw || typeof raw !== "object") {
    return {};
  }

  return raw as MessageMeta;
};

export function MessageList(props: MessageListProps): JSX.Element {
  const { messages, isLoading, error, onRetry, onOpenInCanvas, onArchive, onReport, onDelete, pendingActions } = props;
  const listRef = useRef<HTMLDivElement>(null);
  const { language } = useLanguage();
  const { t } = useTranslation();
  const copy: ChatText = CHAT_COPY[language];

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
      <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-border-subtle bg-white">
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
      className="relative flex min-h-0 flex-col gap-4 overflow-y-auto rounded-2xl border border-border-subtle bg-white p-5 shadow-sm"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {messages.map((message) => {
        const meta = getMeta(message.meta);
        const isUser = message.role === "user";
        const isAssistant = message.role === "assistant";
        const alignment = isUser ? "items-end" : "items-start";
        const timestamp = formatter.format(new Date(message.createdAt));
        const status = message.status ?? "ready";
        const isPending = status === "pending";
        const isError = status === "error";
        const isArchived = isAssistant && meta.archived === true;
        const mentorBadge =
          isAssistant && hasMentorMode(meta)
            ? (
                <span className="rounded-full bg-primary-muted px-2 py-0.5 text-[11px] font-semibold text-primary">
                  {t("chat.composer.mentorBadge", { defaultValue: copy.composer.mentorBadge })}
                </span>
              )
            : null;
        const archivedBadge =
          isAssistant && isArchived
            ? (
                <span className="rounded-full bg-border-subtle px-2 py-0.5 text-[11px] font-semibold text-text-secondary">
                  {t("chat.messages.archivedBadge", { defaultValue: copy.messages.archivedBadge })}
                </span>
              )
            : null;
        const reportedBadge =
          isAssistant && message.reported
            ? (
                <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning">
                  {t("chat.messages.reportedBadge", { defaultValue: copy.messages.reportedBadge })}
                </span>
              )
            : null;

        const assistantBubbleStyles = "bg-surface-subtle text-text-primary border border-border-subtle";
        const bubbleStyles = isUser
          ? "bg-primary text-primary-foreground shadow-sm"
          : assistantBubbleStyles + (isArchived ? " opacity-80" : "");

        const actionDisabled = Boolean(pendingActions?.[message.id]);

        const openInCanvasHandler = isAssistant && onOpenInCanvas ? () => onOpenInCanvas(message.id) : undefined;
        const archiveHandler = isAssistant && !isArchived && onArchive ? () => onArchive(message.id) : undefined;
        const reportHandler = isAssistant && !message.reported && onReport ? () => onReport(message.id) : undefined;
        const deleteHandler = isAssistant && onDelete ? () => onDelete(message.id) : undefined;

        return (
          <motion.div
            key={message.id}
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className={`flex flex-col gap-2 ${alignment}`}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
              {mentorBadge}
              {archivedBadge}
              {reportedBadge}
              <span>
                {isAssistant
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
              <pre className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.content}</pre>
            </div>

            {isAssistant ? (
              <MessageActions
                onOpenInCanvas={openInCanvasHandler}
                onArchive={archiveHandler}
                onReport={reportHandler}
                onDelete={deleteHandler}
                disabled={actionDisabled}
              />
            ) : null}
          </motion.div>
        );
      })}
      </AnimatePresence>
    </div>
  );
}

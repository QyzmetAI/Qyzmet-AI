"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AxiosError } from "axios";
import { useTranslation } from "react-i18next";

import { apiClient } from "../../lib/apiClient";
import { useLanguage } from "../providers";
import { ChatComposer } from "../../features/chat/ChatComposer";
import type { ChatText } from "../../features/chat/copy";
import { CHAT_COPY } from "../../features/chat/copy";
import { ChatMessageView, MessageList } from "../../features/chat/MessageList";
import { LimitModal } from "../../features/chat/LimitModal";
import { TipCarousel } from "../../features/chat/TipCarousel";

const MENTOR_MODE_STORAGE_KEY = "qyzmet:mentor-mode";

type ApiChatResponse = {
  id: string;
  lang: string;
};

type ApiChatMessage = {
  id: string;
  chatId: string;
  authorId: string | null;
  role: string;
  contentMarkdown: string;
  meta: unknown;
  createdAt: string;
  updatedAt: string;
};

type AskResponse = {
  messageId: string;
  answer_markdown: string;
};

type ApiErrorResponse = {
  message?: string;
  errorCode?: string;
};

const mapMessage = (message: ApiChatMessage): ChatMessageView => ({
  id: message.id,
  chatId: message.chatId,
  role: message.role.toLowerCase() as ChatMessageView["role"],
  content: message.contentMarkdown,
  createdAt: message.createdAt,
  authorId: message.authorId,
  meta: (message.meta as Record<string, unknown> | null) ?? null,
  status: "ready",
});

const toLanguageCode = (language: string): "RU" | "KZ" => (language === "kz" ? "KZ" : "RU");

const isAxiosError = (error: unknown): error is AxiosError<ApiErrorResponse> => error instanceof AxiosError;

export default function ChatsPage(): JSX.Element {
  const { language } = useLanguage();
  const { t } = useTranslation();
  const copy: ChatText = CHAT_COPY[language];

  const [chatId, setChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isAwaitingResponse, setIsAwaitingResponse] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState<boolean>(false);
  const [limitModalOpen, setLimitModalOpen] = useState<boolean>(false);
  const [mentorMode, setMentorMode] = useState<boolean>(() => {
    if (typeof window === "undefined") {
      return false;
    }

    return window.localStorage.getItem(MENTOR_MODE_STORAGE_KEY) === "true";
  });

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(MENTOR_MODE_STORAGE_KEY, mentorMode ? "true" : "false");
  }, [mentorMode]);

  const fetchMessages = useCallback(
    async (chat: string) => {
      const response = await apiClient.get<ApiChatMessage[]>(`/api/chats/${chat}/messages`);
      setMessages(response.data.map(mapMessage));
    },
    [],
  );

  const initializeChat = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setMessages([]);
    setChatId(null);
    setLimitReached(false);
    setLimitModalOpen(false);

    try {
      const chatResponse = await apiClient.post<ApiChatResponse>("/api/chats", {
        lang: toLanguageCode(language),
      });
      const createdChatId = chatResponse.data.id;
      setChatId(createdChatId);
      await fetchMessages(createdChatId);
    } catch (initialError) {
      const message = deriveErrorMessage(initialError, copy);
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [copy, fetchMessages, language]);

  useEffect(() => {
    void initializeChat();
  }, [initializeChat]);

  const handleLimitReached = useCallback(() => {
    setLimitReached(true);
    setLimitModalOpen(true);
  }, []);

  const handleSend = useCallback(
    async ({ prompt, mentorMode: nextMentorMode }: { prompt: string; mentorMode: boolean }) => {
      if (!chatId) {
        throw new Error(t("chat.errors.generic", { defaultValue: copy.errors.generic }));
      }

      const trimmed = prompt.trim();
      if (!trimmed) {
        return;
      }

      try {
        setIsSending(true);
        const response = await apiClient.post<ApiChatMessage>(`/api/chats/${chatId}/messages`, {
          contentMarkdown: trimmed,
        });
        setMessages((prev) => [...prev, mapMessage(response.data)]);
      } catch (sendError) {
        const { message, limit } = deriveApiError(sendError, copy);
        if (limit) {
          handleLimitReached();
        }
        throw new Error(message);
      } finally {
        setIsSending(false);
      }

      try {
        setIsAwaitingResponse(true);
        await apiClient.post<AskResponse>("/api/llm/ask", {
          chatId,
          prompt: trimmed,
          lang: language,
          mentorMode: nextMentorMode,
        });
        await fetchMessages(chatId);
      } catch (askError) {
        const { message, limit } = deriveApiError(askError, copy);
        if (limit) {
          handleLimitReached();
        }
        throw new Error(message);
      } finally {
        setIsAwaitingResponse(false);
      }
    },
    [chatId, copy, fetchMessages, handleLimitReached, language, t],
  );

  const tips = useMemo(() => copy.tips.items, [copy.tips.items]);

  const title = t("chat.title", { defaultValue: copy.title });
  const subtitle = t("chat.subtitle", { defaultValue: copy.subtitle });

  const startNewChat = useCallback(async () => {
    setLimitModalOpen(false);
    await initializeChat();
  }, [initializeChat]);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold text-text-primary">{title}</h1>
        <p className="max-w-3xl text-sm text-text-secondary">{subtitle}</p>
      </header>

      <MessageList
        messages={messages}
        isLoading={isLoading}
        error={error}
        onRetry={() => {
          void initializeChat();
        }}
      />

      {isAwaitingResponse ? <TipCarousel items={tips} active={isAwaitingResponse} /> : null}

      <ChatComposer
        onSend={handleSend}
        mentorMode={mentorMode}
        onMentorModeChange={setMentorMode}
        isSubmitting={isSending}
        isAwaitingResponse={isAwaitingResponse}
        limitReached={limitReached}
      />

      <LimitModal open={limitModalOpen} onClose={() => setLimitModalOpen(false)} onStartNew={startNewChat} />
    </main>
  );
}

function deriveErrorMessage(error: unknown, copy: ChatText): string {
  const { message } = deriveApiError(error, copy);
  return message;
}

function deriveApiError(error: unknown, copy: ChatText): { message: string; limit: boolean } {
  const limitMessage = copy.state.limitReached;
  const generic = copy.errors.generic;

  if (isAxiosError(error) && error.response) {
    const payload = error.response.data;
    const code = payload?.errorCode;

    switch (code) {
      case "CHAT_MSG_LIMIT_REACHED":
        return { message: limitMessage, limit: true };
      case "QUOTA_EXCEEDED":
        return { message: copy.errors.quota, limit: false };
      case "LANGUAGE_MISMATCH":
        return { message: copy.errors.language, limit: false };
      case "LLM_INVALID_RESPONSE":
        return { message: copy.errors.invalid, limit: false };
      default:
        if (payload?.message) {
          return { message: payload.message, limit: false };
        }
    }
  }

  if (error instanceof Error && error.message) {
    return { message: error.message, limit: false };
  }

  return { message: generic, limit: false };
}

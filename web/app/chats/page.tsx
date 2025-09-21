"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AxiosError } from "axios";
import { useTranslation } from "react-i18next";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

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
  reported: boolean;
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
  reported: Boolean(message.reported),
});

const toLanguageCode = (language: string): "RU" | "KZ" => (language === "kz" ? "KZ" : "RU");

const isAxiosError = (error: unknown): error is AxiosError<ApiErrorResponse> => error instanceof AxiosError;

type NavigationKey = "chats" | "messages" | "library" | "journal" | "canvas" | "search";

type NavigationCopy = {
  tagline: string;
  helperTitle: string;
  helperDescription: string;
  items: Record<NavigationKey, { title: string }>;
};

const NAVIGATION_COPY: Record<"ru" | "kz", NavigationCopy> = {
  ru: {
    tagline: "Управляйте обучением в одном месте",
    helperTitle: "Нужна помощь?",
    helperDescription: "Используйте режим наставника для подсказок во время диалога.",
    items: {
      chats: {
        title: "Диалоги",
      },
      messages: {
        title: "Сообщения",
      },
      library: {
        title: "Библиотека",
      },
      canvas: {
        title: "Канвас",
      },
      journal: {
        title: "Журнал",
      },
      search: {
        title: "Поиск",
      },
    },
  },
  kz: {
    tagline: "Оқу процесін бір орталықта басқарыңыз",
    helperTitle: "Көмек керек пе?",
    helperDescription: "Диалог барысында кеңестер алу үшін наставник режимін қосыңыз.",
    items: {
      chats: {
        title: "Диалогтар",
      },
      messages: {
        title: "Хабарламалар",
      },
      library: {
        title: "Кітапхана",
      },
      canvas: {
        title: "Канвас",
      },
      journal: {
        title: "Журнал",
      },
      search: {
        title: "Іздеу",
      },
    },
  },
};

type NavigationItemBase = {
  key: NavigationKey;
  href: string;
  icon: (props: { className?: string }) => JSX.Element;
};

type NavigationItem = NavigationItemBase & {
  title: string;
};

const NAVIGATION_ITEMS_BASE: NavigationItemBase[] = [
  { key: "chats", href: "/chats", icon: ChatBubbleIcon },
  { key: "messages", href: "/messages", icon: InboxIcon },
  { key: "library", href: "/library", icon: LibraryIcon },
  { key: "canvas", href: "/canvas", icon: CanvasIcon },
  { key: "journal", href: "/journal", icon: JournalIcon },
  { key: "search", href: "/search", icon: SearchIcon },
];

export default function ChatsPage(): JSX.Element {
  const router = useRouter();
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
  const [messageActionPending, setMessageActionPending] = useState<Record<string, boolean>>({});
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

  const setActionPending = useCallback((messageId: string, value: boolean) => {
    setMessageActionPending((prev) => {
      if (value) {
        return { ...prev, [messageId]: true };
      }

      const { [messageId]: _, ...rest } = prev;
      return rest;
    });
  }, []);

  const fetchMessages = useCallback(
    async (chat: string) => {
      const response = await apiClient.get<ApiChatMessage[]>(`/v1/chats/${chat}/messages`);
      setMessages(response.data.map(mapMessage));
      setMessageActionPending({});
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
    setMessageActionPending({});

    try {
      const chatResponse = await apiClient.post<ApiChatResponse>("/v1/chats", {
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
        const response = await apiClient.post<ApiChatMessage>(`/v1/chats/${chatId}/messages`, {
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
        await apiClient.post<AskResponse>(
          "/v1/llm/ask",
          {
            chatId,
            prompt: trimmed,
            lang: language,
            mentorMode: nextMentorMode,
          },
          { timeout: 120_000 },
        );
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

  const handleOpenInCanvas = useCallback(
    (messageId: string) => {
      router.push(`/canvas/${messageId}`);
    },
    [router],
  );

  const handleArchive = useCallback(
    async (messageId: string) => {
      if (!chatId) {
        return;
      }

      setActionPending(messageId, true);
      try {
        const response = await apiClient.post<ApiChatMessage>(`/v1/chats/${chatId}/messages/${messageId}/archive`);
        const mapped = mapMessage(response.data);
        setMessages((prev) =>
          prev.map((item) =>
            item.id === messageId
              ? {
                  ...item,
                  meta: mapped.meta,
                  reported: mapped.reported,
                }
              : item,
          ),
        );
      } catch (archiveError) {
        console.error("Не удалось архивировать сообщение", archiveError);
      } finally {
        setActionPending(messageId, false);
      }
    },
    [chatId, setActionPending],
  );

  const handleReport = useCallback(
    async (messageId: string) => {
      if (!chatId) {
        return;
      }

      setActionPending(messageId, true);
      try {
        const response = await apiClient.post<ApiChatMessage>(`/v1/chats/${chatId}/messages/${messageId}/report`, {});
        const mapped = mapMessage(response.data);
        setMessages((prev) =>
          prev.map((item) =>
            item.id === messageId
              ? {
                  ...item,
                  meta: mapped.meta,
                  reported: mapped.reported,
                }
              : item,
          ),
        );
      } catch (reportError) {
        console.error("Не удалось отправить жалобу на сообщение", reportError);
      } finally {
        setActionPending(messageId, false);
      }
    },
    [chatId, setActionPending],
  );

  const handleDelete = useCallback(
    async (messageId: string) => {
      if (!chatId) {
        return;
      }

      setActionPending(messageId, true);
      try {
        await apiClient.delete(`/v1/chats/${chatId}/messages/${messageId}`);
        setMessages((prev) => prev.filter((item) => item.id !== messageId));
      } catch (deleteError) {
        console.error("Не удалось удалить сообщение", deleteError);
      } finally {
        setActionPending(messageId, false);
      }
    },
    [chatId, setActionPending],
  );

  const tips = useMemo(() => copy.tips.items, [copy.tips.items]);

  const title = t("chat.title", { defaultValue: copy.title });
  const subtitle = t("chat.subtitle", { defaultValue: copy.subtitle });

  const navCopy = NAVIGATION_COPY[language === "kz" ? "kz" : "ru"];
  const pathname = usePathname();
  const navItems = useMemo<NavigationItem[]>(
    () =>
      NAVIGATION_ITEMS_BASE.map((item) => {
        const copyItem = navCopy.items[item.key];
        return {
          ...item,
          title: copyItem.title,
        } satisfies NavigationItem;
      }),
    [navCopy],
  );

  const sidebarHelperTitle = navCopy.helperTitle;
  const sidebarHelperDescription = navCopy.helperDescription;

  const showMentorOverlay = mentorMode && isAwaitingResponse && tips.length > 0;
  const messageCount = messages.length;
  const messageCountLabel = language === "kz" ? "Хабарламалар" : "Сообщений";
  const awaitingIndicator = language === "kz" ? "Жауап күтудеміз…" : "Ожидаем ответ…";
  const limitReachedNotice = language === "kz" ? "Лимит достигнут" : "Лимит достигнут";

  const startNewChat = useCallback(async () => {
    setLimitModalOpen(false);
    await initializeChat();
  }, [initializeChat]);

  return (
    <main className="flex min-h-screen bg-surface">
      <aside className="hidden w-64 flex-col border-r border-border-subtle bg-white px-6 py-10 lg:flex">
        <div className="flex h-full flex-col gap-10">
          <div className="text-primary">
            <p className="text-lg font-semibold">QYZMET AI</p>
          </div>

          <nav className="flex flex-1 flex-col gap-1.5">
            {navItems.map((item) => {
              const isActive = pathname?.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-text-secondary hover:bg-surface-subtle hover:text-text-primary"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                      isActive ? "border-transparent bg-primary/20" : "border-border-subtle bg-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>{item.title}</span>
                </Link>
              );
            })}
          </nav>

          <div className="rounded-xl border border-border-subtle bg-surface-subtle px-4 py-4 text-xs text-text-secondary">
            <p className="font-semibold uppercase tracking-wide text-text-muted">{sidebarHelperTitle}</p>
            <p className="mt-2 leading-relaxed">{sidebarHelperDescription}</p>
          </div>
        </div>
      </aside>

      <section className="flex flex-1 justify-center px-4 py-10">
        <div className="flex w-full max-w-5xl flex-col gap-8">
          <header className="flex flex-col gap-2">
            <h1 className="text-3xl font-semibold text-text-primary">{title}</h1>
            <p className="max-w-2xl text-sm text-text-secondary">{subtitle}</p>
          </header>

          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between">
              <span>
                {messageCountLabel}: {messageCount}
              </span>
              <div className="flex items-center gap-3">
                {isAwaitingResponse ? <span className="text-primary">{awaitingIndicator}</span> : null}
                {limitReached ? <span className="text-danger">{limitReachedNotice}</span> : null}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <MessageList
                messages={messages}
                isLoading={isLoading}
                error={error}
                onRetry={() => {
                  void initializeChat();
                }}
                onOpenInCanvas={handleOpenInCanvas}
                onArchive={handleArchive}
                onReport={handleReport}
                onDelete={handleDelete}
                pendingActions={messageActionPending}
              />

              {showMentorOverlay ? <TipCarousel items={tips} active={showMentorOverlay} /> : null}
            </div>

            <ChatComposer
              onSend={handleSend}
              mentorMode={mentorMode}
              onMentorModeChange={setMentorMode}
              isSubmitting={isSending}
              isAwaitingResponse={isAwaitingResponse}
              limitReached={limitReached}
            />

          </div>
        </div>
      </section>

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

function ChatBubbleIcon({ className = "h-5 w-5" }: { className?: string }): JSX.Element {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5.25 5.75h13.5a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5h-5.25L10 18.75v-3.5H5.25a1.5 1.5 0 0 1-1.5-1.5V7.25a1.5 1.5 0 0 1 1.5-1.5Z" />
      <path d="M8.5 9.5h7" />
      <path d="M8.5 12.5h4.5" />
    </svg>
  );
}

function InboxIcon({ className = "h-5 w-5" }: { className?: string }): JSX.Element {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4.75 5.5h14.5a1.75 1.75 0 0 1 1.75 1.75v9.5a1.75 1.75 0 0 1-1.75 1.75H4.75A1.75 1.75 0 0 1 3 16.75v-9.5A1.75 1.75 0 0 1 4.75 5.5Z" />
      <path d="M3.75 6.5 12 12.25 20.25 6.5" />
      <path d="M7.5 14.75 3 17.5" />
      <path d="M16.5 14.75 21 17.5" />
    </svg>
  );
}

function LibraryIcon({ className = "h-5 w-5" }: { className?: string }): JSX.Element {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6.25 4.75h3.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-3.5a1.5 1.5 0 0 1-1.5-1.5v-12a1.5 1.5 0 0 1 1.5-1.5Z" />
      <path d="M12.75 6.25h4.5a1.5 1.5 0 0 1 1.5 1.5v10.5a1.5 1.5 0 0 1-1.5 1.5h-4.5a1.5 1.5 0 0 1-1.5-1.5V7.75a1.5 1.5 0 0 1 1.5-1.5Z" />
      <path d="M8 8.75h0.5" />
      <path d="M14.75 9.75H18" />
      <path d="M14.75 13H18" />
    </svg>
  );
}

function CanvasIcon({ className = "h-5 w-5" }: { className?: string }): JSX.Element {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5.25 4.75h13.5a1.5 1.5 0 0 1 1.5 1.5v11.5a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5V6.25a1.5 1.5 0 0 1 1.5-1.5Z" />
      <path d="M9 9.5h6" />
      <path d="M9 13h3.5" />
      <path d="M15.25 13.75 18 16.5" />
      <path d="M16.25 11.75 19.25 8.75" />
    </svg>
  );
}

function JournalIcon({ className = "h-5 w-5" }: { className?: string }): JSX.Element {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6.5 4.75h10a2 2 0 0 1 2 2v12.5h-12a2 2 0 0 1-2-2V6.75a2 2 0 0 1 2-2Z" />
      <path d="M6.5 4.75v13.5" />
      <path d="M10 8.5h5" />
      <path d="M10 12h5" />
    </svg>
  );
}

function SearchIcon({ className = "h-5 w-5" }: { className?: string }): JSX.Element {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx={11} cy={11} r={5.5} />
      <path d="M15.5 15.5 20 20" />
    </svg>
  );
}

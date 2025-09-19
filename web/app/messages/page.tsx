"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@qyzmet/ui";

import { apiClient } from "../../lib/apiClient";
import { ACCESS_TOKEN_COOKIE } from "../../lib/auth";
import { connectWsClient, getWsClient } from "../../lib/ws";
import { ThreadList } from "../../features/im/ThreadList";
import { ThreadView, type ImUiMessage } from "../../features/im/ThreadView";

type UnreadCountersResponse = {
  items: { conversationId: string; unread: number }[];
};

// Куки -> строка (RU)
const readCookie = (name: string): string | null => {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split("; ");
  for (const p of parts) {
    if (p.startsWith(prefix)) return decodeURIComponent(p.slice(prefix.length));
  }
  return null;
};

export default function MessagesPage(): JSX.Element {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [threads, setThreads] = useState<{ conversationId: string; unread: number }[]>([]);
  const [messages, setMessages] = useState<Record<string, ImUiMessage[]>>({});
  const [loading, setLoading] = useState(false);
  const [typing, setTyping] = useState<Record<string, boolean>>({});

  const tokenProvider = useCallback(() => {
    // Отдаём access token для WS auth (RU)
    return { token: readCookie(ACCESS_TOKEN_COOKIE) ?? undefined } as Record<string, unknown>;
  }, []);

  const fetchUnread = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<UnreadCountersResponse>("/api/im/unread");
      setThreads(res.data.items);
      if (!selectedId && res.data.items.length > 0) {
        setSelectedId(res.data.items[0].conversationId);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  // Стартуем WS при монтировании
  useEffect(() => {
    const socket = connectWsClient({ auth: tokenProvider, namespace: "/im" });
    if (!socket) return;

    const onMessage = (payload: any) => {
      // Безопасно читаем (RU)
      const conv = payload?.conversationId as string | undefined;
      if (!conv) return;

      setMessages((prev) => {
        const list = prev[conv] ?? [];
        const next: ImUiMessage = {
          id: payload.id ?? crypto.randomUUID(),
          conversationId: conv,
          senderId: payload.senderId ?? "",
          text: payload.text ?? "",
          createdAt: payload.createdAt ?? new Date().toISOString(),
          clientMsgId: payload.clientMsgId ?? null,
        };
        if (next.clientMsgId) {
          const idx = list.findIndex((m) => m.clientMsgId && m.clientMsgId === next.clientMsgId);
          if (idx >= 0) {
            const copy = list.slice();
            copy[idx] = next;
            return { ...prev, [conv]: copy };
          }
        }
        return { ...prev, [conv]: [...list, next] };
      });

      // Обновим счётчики непрочитанных (RU)
      setThreads((prev) => {
        const idx = prev.findIndex((t) => t.conversationId === conv);
        const isActive = conv === selectedId;
        if (idx === -1) return prev;
        if (isActive) return prev; // активный чат — прочитаем ниже
        const copy = prev.slice();
        copy[idx] = { ...copy[idx], unread: (copy[idx]?.unread ?? 0) + 1 };
        return copy;
      });
    };

    const onTyping = (payload: any) => {
      const conv = payload?.conversationId as string | undefined;
      if (!conv) return;
      setTyping((prev) => ({ ...prev, [conv]: !!payload.isTyping }));
      // Авто-сброс через 3с (RU)
      setTimeout(() => setTyping((prev) => ({ ...prev, [conv]: false })), 3000);
    };

    const onRead = (payload: any) => {
      // Можно помечать локальные статусы, если нужно (RU)
      void payload;
    };

    socket.on("message", onMessage);
    socket.on("typing", onTyping);
    socket.on("read", onRead);

    return () => {
      socket.off("message", onMessage);
      socket.off("typing", onTyping);
      socket.off("read", onRead);
    };
  }, [selectedId, tokenProvider]);

  // Первичная загрузка счётчиков
  useEffect(() => {
    void fetchUnread();
  }, [fetchUnread]);

  const joinSelected = useCallback((conversationId: string | null) => {
    const socket = getWsClient();
    if (!socket || !conversationId) return;
    socket.emit("join", { conversationId });
  }, []);

  useEffect(() => {
    joinSelected(selectedId);
  }, [joinSelected, selectedId]);

  const handleSelect = useCallback((id: string) => setSelectedId(id), []);

  const unreadMap = useMemo(() => Object.fromEntries(threads.map((t) => [t.conversationId, t.unread])), [threads]);

  const markRead = useCallback(async (conversationId: string, ids: string[]) => {
    // Отправляем read для каждого сообщения (RU)
    await Promise.all(
      ids.map((messageId) => apiClient.post("/api/im/read", { messageId }).catch(() => undefined)),
    );
    // Обнулим локальный счётчик
    setThreads((prev) => prev.map((t) => (t.conversationId === conversationId ? { ...t, unread: 0 } : t)));
  }, []);

  const onSend = useCallback((msg: ImUiMessage) => {
    setMessages((prev) => {
      const list = prev[msg.conversationId] ?? [];
      return { ...prev, [msg.conversationId]: [...list, msg] };
    });
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-6xl gap-6 px-6 py-8">
      <aside className="w-80 shrink-0">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-text-primary">Сообщения</h1>
          <Button variant="ghost" size="sm" onClick={() => void fetchUnread()}>
            Обновить
          </Button>
        </div>
        <ThreadList
          threads={threads}
          selectedId={selectedId}
          unreadMap={unreadMap}
          loading={loading}
          onSelect={handleSelect}
        />
      </aside>
      <section className="min-h-[560px] flex-1 rounded-2xl border border-border-subtle bg-white p-4 shadow-sm">
        {selectedId ? (
          <ThreadView
            conversationId={selectedId}
            messages={messages[selectedId] ?? []}
            typing={!!typing[selectedId]}
            onMessagesRead={markRead}
            onLocalSend={onSend}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-text-secondary">Выберите диалог слева</div>
        )}
      </section>
    </main>
  );
}

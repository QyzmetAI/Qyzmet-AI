"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, Input } from "@qyzmet/ui";

import { getWsClient } from "../../lib/ws";
import { ACCESS_TOKEN_COOKIE, decodeAccessToken } from "../../lib/auth";
import { AttachmentChip } from "./AttachmentChip";

export type ImUiMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt: string;
  clientMsgId: string | null;
};

type Props = {
  conversationId: string;
  messages: ImUiMessage[];
  typing?: boolean;
  onMessagesRead?: (conversationId: string, ids: string[]) => void;
  onLocalSend?: (msg: ImUiMessage) => void;
};

const readCookie = (name: string): string | null => {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split("; ")) {
    if (part.startsWith(prefix)) return decodeURIComponent(part.slice(prefix.length));
  }
  return null;
};

export function ThreadView({ conversationId, messages, typing, onMessagesRead, onLocalSend }: Props): JSX.Element {
  const listRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const selfId = useMemo(() => {
    const token = readCookie(ACCESS_TOKEN_COOKIE);
    const session = token ? decodeAccessToken(token) : null;
    return session?.userId ?? null;
  }, []);

  // Автоскролл вниз при новых сообщениях (RU)
  useEffect(() => {
    const node = listRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages]);

  // Помечаем прочитанными входящие в активном диалоге (RU)
  useEffect(() => {
    if (!onMessagesRead || !selfId) return;
    const unreadIds = messages.filter((m) => m.senderId && m.senderId !== selfId).map((m) => m.id);
    if (unreadIds.length > 0) {
      void onMessagesRead(conversationId, unreadIds);
    }
  }, [conversationId, messages, onMessagesRead, selfId]);

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      const socket = getWsClient();
      if (!socket) return;
      socket.emit("typing", { conversationId, isTyping });
    },
    [conversationId],
  );

  const onChange = useCallback<React.ChangeEventHandler<HTMLInputElement>>(
    (e) => {
      setText(e.target.value);
      sendTyping(true);
    },
    [sendTyping],
  );

  const onSend = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const socket = getWsClient();
    if (!socket) return;

    const clientMsgId = crypto.randomUUID();
    const local: ImUiMessage = {
      id: clientMsgId,
      conversationId,
      senderId: selfId ?? "",
      text: trimmed,
      createdAt: new Date().toISOString(),
      clientMsgId,
    };

    // Локально добавим (оптимистично)
    onLocalSend?.(local);

    // Отправляем в WS
    socket.emit("send", {
      conversationId,
      clientMsgId,
      text: trimmed,
      attachments: [],
    });

    setText("");
    sendTyping(false);
  }, [conversationId, onLocalSend, selfId, sendTyping, text]);

  const sendOnEnter = useCallback<React.KeyboardEventHandler<HTMLInputElement>>(
    (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        void onSend();
      }
    },
    [onSend],
  );

  const formatter = useMemo(() => new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" }), []);

  return (
    <div className="flex h-full flex-col gap-4">
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto rounded-xl border border-border-subtle p-3">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-text-secondary">Нет сообщений</div>
        ) : null}

        {messages.map((m) => {
          const mine = selfId && m.senderId === selfId;
          const align = mine ? "items-end" : "items-start";
          const bubble = mine ? "bg-primary text-white" : "bg-surface-subtle text-text-primary";
          return (
            <div key={m.id} className={`flex flex-col ${align} gap-1`}>
              <div className="text-[11px] text-text-muted">
                <time dateTime={m.createdAt}>{formatter.format(new Date(m.createdAt))}</time>
              </div>
              <div className={`max-w-[640px] rounded-2xl px-4 py-2 shadow-sm ${bubble}`}>
                <pre className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.text}</pre>
                {/* Вложения (ленивая отрисовка/подгрузка по мере надобности) */}
                <div className="mt-2 flex flex-wrap gap-2">
                  {/* Пример: <AttachmentChip kind="template" label="Заявление" /> */}
                </div>
              </div>
            </div>
          );
        })}

        {typing ? (
          <div className="flex items-center gap-2 text-xs text-text-secondary">
            <span className="inline-flex h-3 w-3 animate-pulse rounded-full bg-primary" />
            Печатает…
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <Input
          value={text}
          onChange={onChange}
          onKeyDown={sendOnEnter}
          placeholder="Введите сообщение"
          className="flex-1"
        />
        <Button onClick={() => void onSend()}>Отправить</Button>
      </div>
    </div>
  );
}


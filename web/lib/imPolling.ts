"use client";

// Минимальный поллинг IM для бэкапа WS
// - Поллит REST и отдаёт обновления наружу
// - Без сторонних зависимостей, короткие RU‑комментарии

import { apiClient } from "./apiClient";

export type UnreadItem = { conversationId: string; unread: number };

export type ImPollingEvents = {
  onUnread?: (items: UnreadItem[]) => void;
  onError?: (error: unknown) => void;
};

export type ImPollingOptions = {
  // базовый интервал (мс)
  intervalMs?: number;
  // макс. интервал при бэкофе (мс)
  maxIntervalMs?: number;
};

export type ImPoller = {
  start: () => void;
  stop: () => void;
  isRunning: () => boolean;
};

// Поллинг unread (готов к расширению под since=... для сообщений)
export const createImUnreadPoller = (
  events: ImPollingEvents = {},
  options: ImPollingOptions = {},
): ImPoller => {
  const baseInterval = Math.max(500, options.intervalMs ?? 3000);
  const maxInterval = Math.max(baseInterval, options.maxIntervalMs ?? 15000);
  let timer: number | null = null;
  let running = false;
  let currentInterval = baseInterval;

  const schedule = (ms: number) => {
    if (typeof window === "undefined") return;
    timer = window.setTimeout(tick, ms);
  };

  const backoff = () => {
    currentInterval = Math.min(Math.floor(currentInterval * 2), maxInterval);
  };

  const resetInterval = () => {
    currentInterval = baseInterval;
  };

  const tick = async () => {
    if (!running) return;
    try {
      // REST: /api/im/unread → { items: {conversationId, unread}[] }
      const res = await apiClient.get<{ items: UnreadItem[] }>("/api/im/unread");
      events.onUnread?.(res.data.items ?? []);
      resetInterval();
    } catch (error) {
      // тихо бэкофим, без PII
      events.onError?.(error);
      backoff();
    } finally {
      schedule(currentInterval);
    }
  };

  const start = () => {
    if (running) return;
    running = true;
    resetInterval();
    schedule(0);
  };

  const stop = () => {
    running = false;
    if (typeof window !== "undefined" && timer !== null) {
      window.clearTimeout(timer);
    }
    timer = null;
  };

  const isRunning = () => running;

  return { start, stop, isRunning };
};

// Заготовка под будущий поллинг сообщений по since
export type SinceCursor = string | number | null;

export type MessageUpdate = {
  // минимальный формат сообщения IM (UI‑уровень)
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt: string;
  clientMsgId: string | null;
};

export type SinceFetchParams = {
  since: SinceCursor;
  limit?: number;
};

export type SinceFetchResult = {
  items: MessageUpdate[];
  nextSince: SinceCursor;
};

export type SinceFetcher = (params: SinceFetchParams) => Promise<SinceFetchResult>;

export type ImSincePollingEvents = {
  onMessages?: (items: MessageUpdate[]) => void;
  onSinceChange?: (next: SinceCursor) => void;
  onError?: (error: unknown) => void;
};

export const createImSincePoller = (
  fetcher: SinceFetcher,
  events: ImSincePollingEvents = {},
  options: ImPollingOptions = {},
  initialSince: SinceCursor = null,
): ImPoller => {
  const baseInterval = Math.max(500, options.intervalMs ?? 3000);
  const maxInterval = Math.max(baseInterval, options.maxIntervalMs ?? 15000);
  let timer: number | null = null;
  let running = false;
  let currentInterval = baseInterval;
  let since: SinceCursor = initialSince;

  const schedule = (ms: number) => {
    if (typeof window === "undefined") return;
    timer = window.setTimeout(tick, ms);
  };

  const backoff = () => {
    currentInterval = Math.min(Math.floor(currentInterval * 2), maxInterval);
  };

  const resetInterval = () => {
    currentInterval = baseInterval;
  };

  const tick = async () => {
    if (!running) return;
    try {
      const res = await fetcher({ since });
      if (res.items?.length) {
        events.onMessages?.(res.items);
      }
      if (res.nextSince !== since) {
        since = res.nextSince;
        events.onSinceChange?.(since);
      }
      resetInterval();
    } catch (error) {
      events.onError?.(error);
      backoff();
    } finally {
      schedule(currentInterval);
    }
  };

  const start = () => {
    if (running) return;
    running = true;
    resetInterval();
    schedule(0);
  };

  const stop = () => {
    running = false;
    if (typeof window !== "undefined" && timer !== null) {
      window.clearTimeout(timer);
    }
    timer = null;
  };

  const isRunning = () => running;

  return { start, stop, isRunning };
};


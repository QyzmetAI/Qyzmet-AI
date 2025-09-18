"use client";

import { create } from "zustand";

export type UiLanguage = "ru" | "kz";
export type WsConnectionStatus = "disconnected" | "connecting" | "connected" | "error";

export type PendingImMessage = {
  clientMsgId: string;
  conversationId: string;
  body: string;
  createdAt: number;
  retries: number;
};

export type WsState = {
  status: WsConnectionStatus;
  reconnectIn: number | null;
  lastError: string | null;
};

export type AppStoreState = {
  language: UiLanguage;
  sessionExpired: boolean;
  ws: WsState;
  pendingImMessages: Record<string, PendingImMessage>;
  setLanguage: (language: UiLanguage) => void;
  setSessionExpired: (expired: boolean) => void;
  setWsState: (patch: Partial<Omit<WsState, "lastError">> & { lastError?: string | null }) => void;
  enqueuePendingIm: (message: PendingImMessage) => void;
  resolvePendingIm: (clientMsgId: string) => void;
  clearConversationQueue: (conversationId: string) => void;
  resetImQueue: () => void;
};

const LANGUAGE_STORAGE_KEY = "qyzmet:lang";

export const useAppStore = create<AppStoreState>((set) => ({
  language: "ru",
  sessionExpired: false,
  ws: {
    status: "disconnected",
    reconnectIn: null,
    lastError: null,
  },
  pendingImMessages: {},
  setLanguage: (language) => {
    set({ language });

    if (typeof window !== "undefined") {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    }
  },
  setSessionExpired: (expired) => set({ sessionExpired: expired }),
  setWsState: (patch) =>
    set((state) => {
      const nextStatus = patch.status ?? state.ws.status;
      const nextReconnectIn = patch.reconnectIn ?? state.ws.reconnectIn;
      const nextError =
        patch.lastError !== undefined
          ? patch.lastError
          : nextStatus === "connected"
          ? null
          : state.ws.lastError;

      return {
        ws: {
          status: nextStatus,
          reconnectIn: nextReconnectIn,
          lastError: nextError,
        },
      };
    }),
  enqueuePendingIm: (message) =>
    set((state) => ({
      pendingImMessages: {
        ...state.pendingImMessages,
        [message.clientMsgId]: message,
      },
    })),
  resolvePendingIm: (clientMsgId) =>
    set((state) => {
      const { [clientMsgId]: _, ...rest } = state.pendingImMessages;

      return { pendingImMessages: rest };
    }),
  clearConversationQueue: (conversationId) =>
    set((state) => {
      const entries = Object.entries(state.pendingImMessages).filter(
        ([, item]) => item.conversationId !== conversationId,
      );

      return { pendingImMessages: Object.fromEntries(entries) };
    }),
  resetImQueue: () => set({ pendingImMessages: {} }),
}));

export const appStore = useAppStore;

if (typeof window !== "undefined") {
  const storedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);

  if (storedLanguage === "ru" || storedLanguage === "kz") {
    appStore.setState({ language: storedLanguage });
  }
}

"use client";

import type { ManagerOptions, SocketOptions } from "socket.io-client";
import { io, Socket } from "socket.io-client";

import { getApiBaseUrl, onUnauthorized } from "./apiClient";
import { appStore } from "./store";

const DEFAULT_NAMESPACE = "/im";

type AuthPayload = Record<string, unknown>;
type AuthProvider = () => AuthPayload | undefined;

export type CreateWsClientOptions = {
  namespace?: string;
  auth?: AuthProvider;
  socketOptions?: Partial<ManagerOptions & SocketOptions>;
};

let socketInstance: Socket | null = null;
let authProvider: AuthProvider | undefined;
let unauthorizedCleanup: (() => void) | null = null;

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, "");
const ensureLeadingSlash = (value: string) => (value.startsWith("/") ? value : `/${value}`);

export const getWsBaseUrl = (): string => {
  const explicit = process.env.NEXT_PUBLIC_WS_BASE_URL;

  if (explicit) {
    return trimTrailingSlash(explicit);
  }

  const apiBase = getApiBaseUrl();

  if (apiBase.startsWith("http://")) {
    return trimTrailingSlash(`ws://${apiBase.slice(7)}`);
  }

  if (apiBase.startsWith("https://")) {
    return trimTrailingSlash(`wss://${apiBase.slice(8)}`);
  }

  return trimTrailingSlash(apiBase);
};

const calcReconnectSeconds = (attempt: number) => Math.min(2 ** Math.max(attempt - 1, 0), 10);

const resolveAuthPayload = (): AuthPayload => {
  try {
    return authProvider?.() ?? {};
  } catch (error) {
    console.error("Ошибка WS auth", error);
    return {};
  }
};

const bindLifecycle = (socket: Socket) => {
  const { setWsState } = appStore.getState();

  socket.on("connect", () => {
    setWsState({ status: "connected", reconnectIn: null, lastError: null });
  });

  socket.on("disconnect", (reason) => {
    setWsState({ status: "disconnected", reconnectIn: null, lastError: reason ?? null });
  });

  socket.on("connect_error", (error) => {
    const message = typeof error === "string" ? error : error?.message ?? "connect_error";
    setWsState({ status: "error", reconnectIn: null, lastError: message });
  });

  socket.io.on("reconnect_attempt", (attempt) => {
    socket.auth = resolveAuthPayload();
    setWsState({ status: "connecting", reconnectIn: calcReconnectSeconds(attempt), lastError: null });
  });

  socket.io.on("reconnect_failed", () => {
    setWsState({ status: "error", reconnectIn: null, lastError: "reconnect_failed" });
  });

  socket.io.on("reconnect", () => {
    setWsState({ status: "connected", reconnectIn: null, lastError: null });
  });
  
  // фиксируем ошибки реконнекта
  socket.io.on("reconnect_error", (err) => {
    const message = typeof err === "string" ? err : (err as any)?.message ?? "reconnect_error";
    setWsState({ status: "error", reconnectIn: null, lastError: message });
  });
};

export const initWsClient = (options: CreateWsClientOptions = {}) => {
  if (typeof window === "undefined") {
    return null;
  }

  if (!unauthorizedCleanup) {
    unauthorizedCleanup = onUnauthorized(() => disconnectWsClient({ silent: true }));
  }

  if (socketInstance) {
    if (options.auth) {
      authProvider = options.auth;
      socketInstance.auth = resolveAuthPayload();
    }

    return socketInstance;
  }

  authProvider = options.auth;
  const namespace = ensureLeadingSlash(options.namespace ?? DEFAULT_NAMESPACE);
  const url = `${getWsBaseUrl()}${namespace}`;
  const socket = io(url, {
    transports: ["websocket"],
    autoConnect: false,
    withCredentials: true,
    reconnectionAttempts: Infinity,
    // экспоненциальный backoff + джиттер
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10_000,
    randomizationFactor: 0.2,
    timeout: 10_000,
    ...options.socketOptions,
  });

  socket.auth = resolveAuthPayload();
  bindLifecycle(socket);
  socketInstance = socket;

  return socket;
};

export const connectWsClient = (options: CreateWsClientOptions = {}) => {
  const socket = initWsClient(options);

  if (!socket) {
    return null;
  }

  if (options.auth) {
    authProvider = options.auth;
    socket.auth = resolveAuthPayload();
  }

  if (!socket.active) {
    appStore.getState().setWsState({ status: "connecting", reconnectIn: null, lastError: null });
  }

  socket.connect();

  return socket;
};

export const disconnectWsClient = ({ silent = false }: { silent?: boolean } = {}) => {
  if (!socketInstance) {
    return;
  }

  socketInstance.disconnect();

  if (!silent) {
    appStore.getState().setWsState({ status: "disconnected", reconnectIn: null, lastError: null });
  }
};

export const destroyWsClient = () => {
  if (!socketInstance) {
    return;
  }

  socketInstance.removeAllListeners();
  socketInstance.close();
  socketInstance = null;
};

export const updateWsAuth = (provider: AuthProvider) => {
  authProvider = provider;

  if (socketInstance) {
    socketInstance.auth = resolveAuthPayload();
  }
};

export const getWsClient = () => socketInstance;

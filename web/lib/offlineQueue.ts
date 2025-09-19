"use client";

// Очередь оффлайн‑сообщений IM на IndexedDB
// - Персистит отправки, когда WS/сеть недоступны
// - Минимальные обёртки, без зависимостей

export type OfflineImMessage = {
  clientMsgId: string;
  conversationId: string;
  text: string;
  createdAt: number; // epoch ms
  retries: number;
};

type DbContext = {
  db: IDBDatabase | null;
  name: string;
  store: string;
  version: number;
};

const DEFAULT_DB = { name: "qyzmet-im", store: "queue", version: 1 } as const;

const ctx: DbContext = {
  db: null,
  name: DEFAULT_DB.name,
  store: DEFAULT_DB.store,
  version: DEFAULT_DB.version,
};

const isBrowser = () => typeof window !== "undefined" && typeof indexedDB !== "undefined";

export const isOfflineQueueSupported = (): boolean => isBrowser();

export const initOfflineQueue = async (options?: { name?: string; store?: string; version?: number }) => {
  if (!isBrowser()) return;
  if (ctx.db) return; // уже открыт

  ctx.name = options?.name ?? DEFAULT_DB.name;
  ctx.store = options?.store ?? DEFAULT_DB.store;
  ctx.version = options?.version ?? DEFAULT_DB.version;

  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open(ctx.name, ctx.version);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ctx.store)) {
        db.createObjectStore(ctx.store, { keyPath: "clientMsgId" });
      }
    };
    req.onsuccess = () => {
      ctx.db = req.result;
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
};

const withStore = <T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  if (!ctx.db) throw new Error("offline_queue_not_initialized");

  return new Promise<T>((resolve, reject) => {
    const tx = ctx.db!.transaction(ctx.store, mode);
    const store = tx.objectStore(ctx.store);
    const req = op(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};

export const enqueueOffline = async (msg: OfflineImMessage): Promise<void> => {
  if (!isBrowser()) return;
  await initOfflineQueue();
  await withStore("readwrite", (s) => s.put(msg));
};

export const removeFromQueue = async (clientMsgId: string): Promise<void> => {
  if (!isBrowser()) return;
  if (!ctx.db) await initOfflineQueue();
  await withStore("readwrite", (s) => s.delete(clientMsgId));
};

export const getAllQueued = async (): Promise<OfflineImMessage[]> => {
  if (!isBrowser()) return [];
  if (!ctx.db) await initOfflineQueue();
  const items = await withStore<any[]>("readonly", (s) => s.getAll());
  return (items as OfflineImMessage[]).slice().sort((a, b) => a.createdAt - b.createdAt);
};

export const getQueueSize = async (): Promise<number> => {
  if (!isBrowser()) return 0;
  if (!ctx.db) await initOfflineQueue();
  const count = await withStore<number>("readonly", (s) => s.count());
  return count ?? 0;
};

export const clearQueue = async (): Promise<void> => {
  if (!isBrowser()) return;
  if (!ctx.db) await initOfflineQueue();
  await withStore("readwrite", (s) => s.clear());
};

// Универсальная отправка очереди
export type SendFn = (msg: OfflineImMessage) => Promise<void>;

export const flushQueue = async (
  send: SendFn,
  opts?: { onDelivered?: (m: OfflineImMessage) => void; onFailed?: (m: OfflineImMessage, err: unknown) => void },
): Promise<void> => {
  const items = await getAllQueued();
  for (const item of items) {
    try {
      await send(item);
      await removeFromQueue(item.clientMsgId);
      opts?.onDelivered?.(item);
    } catch (err) {
      // не логируем PII; оставляем в очереди (ретраи внешние)
      opts?.onFailed?.(item, err);
    }
  }
};

// Автофлаш при восстановлении сети
export const bindOnlineFlush = (handler: () => void): (() => void) => {
  if (!isBrowser()) return () => undefined;
  const listener = () => handler();
  window.addEventListener("online", listener);
  return () => window.removeEventListener("online", listener);
};


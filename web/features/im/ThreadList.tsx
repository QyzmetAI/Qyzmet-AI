"use client";

import type { MouseEvent } from "react";

import { UnreadBadge } from "./UnreadBadge";

export type ThreadListItem = {
  conversationId: string;
  unread: number;
};

type Props = {
  threads: ThreadListItem[];
  selectedId: string | null;
  unreadMap: Record<string, number>;
  loading?: boolean;
  onSelect: (id: string) => void;
};

export function ThreadList({ threads, selectedId, unreadMap, loading, onSelect }: Props): JSX.Element {
  if (loading) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-text-secondary">
          <span className="inline-flex h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
          Загрузка…
        </div>
      </div>
    );
  }

  if (threads.length === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-white p-6 text-center text-text-secondary shadow-sm">
        Пока нет диалогов
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-border-subtle bg-white p-2 shadow-sm">
      {threads.map((t) => {
        const active = selectedId === t.conversationId;
        const unread = unreadMap[t.conversationId] ?? 0;
        return (
          <button
            key={t.conversationId}
            type="button"
            onClick={(e: MouseEvent) => {
              e.preventDefault();
              onSelect(t.conversationId);
            }}
            className={
              "flex items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-primary-muted " +
              (active ? "bg-primary-muted" : "")
            }
          >
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-text-primary">
                Диалог {t.conversationId.slice(0, 8)}
              </span>
              <span className="truncate text-xs text-text-secondary">Последние сообщения появятся при открытии</span>
            </div>
            <UnreadBadge count={unread} />
          </button>
        );
      })}
    </div>
  );
}


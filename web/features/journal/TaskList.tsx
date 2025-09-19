"use client";

// Короткие комментарии на русском

import { useCallback, useMemo, useState, type FormEvent } from "react";

export type TaskStatus = "OPEN" | "DONE";

export type TaskItem = {
  id: string;
  caseId: string;
  title: string;
  assigneeId: string;
  dueDate: string | null;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
};

type Props = {
  tasks: TaskItem[];
  loading?: boolean;
  error?: string | null;
  onToggleStatus?: (id: string, next: TaskStatus) => void | Promise<void>;
  onAddTask?: (title: string) => void | Promise<void>;
};

export function TaskList({ tasks, loading, error, onToggleStatus, onAddTask }: Props): JSX.Element {
  const [newTitle, setNewTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const sorted = useMemo(() => {
    return [...tasks].sort((a, b) => (a.status === b.status ? 0 : a.status === "OPEN" ? -1 : 1));
  }, [tasks]);

  const onSubmit = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const title = newTitle.trim();
      if (!title) return;
      setSubmitting(true);
      try {
        await onAddTask?.(title);
        setNewTitle("");
      } finally {
        setSubmitting(false);
      }
    },
    [newTitle, onAddTask],
  );

  return (
    <div className="flex h-full flex-col gap-4">
      <header className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-text-primary">Задачи</h2>
        {loading ? (
          <span className="inline-flex h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        ) : null}
      </header>

      {error ? <div className="rounded-md bg-danger-muted p-2 text-sm text-danger-foreground">{error}</div> : null}

      <form onSubmit={onSubmit} className="flex items-center gap-2">
        <input
          type="text"
          placeholder="Новая задача…"
          className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text-primary shadow-xs placeholder:text-text-muted focus:border-primary focus:ring-4 focus:ring-primary-muted/60"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          disabled={submitting}
          maxLength={255}
        />
        <button
          type="submit"
          disabled={submitting || newTitle.trim().length === 0}
          className="inline-flex items-center justify-center rounded-md bg-primary px-3 py-2 text-sm font-medium text-white shadow-xs transition-colors duration-fast hover:bg-primary-emphasis disabled:cursor-not-allowed disabled:opacity-60"
        >
          Добавить
        </button>
      </form>

      <div className="flex flex-col gap-2">
        {sorted.length === 0 ? (
          <div className="rounded-lg bg-surface-subtle p-3 text-sm text-text-secondary">Нет задач</div>
        ) : null}

        {sorted.map((t) => {
          const done = t.status === "DONE";
          return (
            <label
              key={t.id}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-border-subtle bg-white px-3 py-2 shadow-xs hover:bg-surface-subtle"
            >
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 rounded border-border text-primary focus:ring-primary"
                checked={done}
                onChange={(e) => onToggleStatus?.(t.id, e.target.checked ? "DONE" : "OPEN")}
              />
              <div className="min-w-0">
                <div className={"truncate text-sm " + (done ? "text-text-muted line-through" : "text-text-primary")}>{t.title}</div>
                {t.dueDate ? (
                  <div className="mt-0.5 text-xs text-text-secondary">Срок: {new Date(t.dueDate).toLocaleDateString()}</div>
                ) : null}
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}


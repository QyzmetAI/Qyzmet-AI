"use client";

// Короткие комментарии на русском

import { useCallback, useEffect, useMemo, useState } from "react";

import { apiClient } from "../../lib/apiClient";
import type { CaseItem, CaseStatus } from "../../features/journal/CasePane";
import { CasePane } from "../../features/journal/CasePane";
import type { TaskItem, TaskStatus } from "../../features/journal/TaskList";
import { TaskList } from "../../features/journal/TaskList";

type ApiCase = {
  id: string;
  title: string;
  summary: string | null;
  status: CaseStatus;
  priority: number;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
};

type ApiTask = {
  id: string;
  caseId: string;
  title: string;
  assigneeId: string;
  dueDate: string | null;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
};

const mapCase = (item: ApiCase): CaseItem => ({
  id: item.id,
  title: item.title,
  summary: item.summary,
  status: item.status,
  priority: item.priority,
  ownerId: item.ownerId,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

const mapTask = (item: ApiTask): TaskItem => ({
  id: item.id,
  caseId: item.caseId,
  title: item.title,
  assigneeId: item.assigneeId,
  dueDate: item.dueDate,
  status: item.status,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

export default function JournalPage(): JSX.Element {
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [isLoadingCases, setIsLoadingCases] = useState<boolean>(false);
  const [isLoadingTasks, setIsLoadingTasks] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCase = useMemo(() => cases.find((c) => c.id === selectedCaseId) ?? null, [cases, selectedCaseId]);

  // Загрузка списка кейсов
  useEffect(() => {
    let cancelled = false;
    setIsLoadingCases(true);
    setError(null);

    apiClient
      .get<ApiCase[]>("/v1/cases")
      .then((response) => {
        if (cancelled) return;
        const items = response.data.map(mapCase);
        setCases(items);
        if (!selectedCaseId && items.length > 0) {
          setSelectedCaseId(items[0].id);
        }
      })
      .catch((e) => {
        if (cancelled) return;
        console.error("Не удалось загрузить кейсы", e);
        setError("Не удалось загрузить кейсы");
      })
      .finally(() => {
        if (!cancelled) setIsLoadingCases(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCaseId]);

  // Загрузка задач по выбранному кейсу
  useEffect(() => {
    if (!selectedCaseId) {
      setTasks([]);
      return;
    }

    let cancelled = false;
    setIsLoadingTasks(true);
    setError(null);

    apiClient
      .get<ApiTask[]>("/v1/tasks", { params: { caseId: selectedCaseId } })
      .then((response) => {
        if (cancelled) return;
        setTasks(response.data.map(mapTask));
      })
      .catch((e) => {
        if (cancelled) return;
        console.error("Не удалось загрузить задачи", e);
        setError("Не удалось загрузить задачи");
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTasks(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCaseId]);

  const handleSelectCase = useCallback((id: string) => {
    setSelectedCaseId(id);
  }, []);

  const handleChangeCaseStatus = useCallback(
    async (next: CaseStatus) => {
      if (!selectedCase) return;
      try {
        await apiClient.patch<ApiCase>(`/v1/cases/${selectedCase.id}`, { status: next });
        setCases((prev) => prev.map((c) => (c.id === selectedCase.id ? { ...c, status: next } : c)));
      } catch (e) {
        console.error("Не удалось обновить статус кейса", e);
      }
    },
    [selectedCase],
  );

  const handleAddTask = useCallback(
    async (title: string) => {
      if (!selectedCase) return;
      try {
        const response = await apiClient.post<ApiTask>("/v1/tasks", {
          caseId: selectedCase.id,
          title,
          assigneeId: selectedCase.ownerId, // назначаем владельцу кейса
          dueDate: null,
        });
        setTasks((prev) => [...prev, mapTask(response.data)]);
      } catch (e) {
        console.error("Не удалось создать задачу", e);
      }
    },
    [selectedCase],
  );

  const handleToggleTask = useCallback(async (taskId: string, next: TaskStatus) => {
    try {
      const response = await apiClient.patch<ApiTask>(`/v1/tasks/${taskId}`, { status: next });
      const updated = mapTask(response.data);
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    } catch (e) {
      console.error("Не удалось обновить задачу", e);
    }
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold text-text-primary">Журнал</h1>
        <p className="max-w-3xl text-sm text-text-secondary">Дела, краткая сводка и быстрые действия</p>
      </header>

      {error ? (
        <div className="rounded-lg bg-danger-muted p-3 text-sm text-danger-foreground">{error}</div>
      ) : null}

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_1fr_340px]">
        {/* Левая панель — список кейсов */}
        <aside className="rounded-2xl border border-border-subtle bg-white p-3 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold">Мои дела</h2>
            {isLoadingCases ? (
              <span className="inline-flex h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
            ) : null}
          </div>

          {cases.length === 0 && !isLoadingCases ? (
            <div className="rounded-lg bg-surface-subtle p-3 text-sm text-text-secondary">Дел пока нет</div>
          ) : null}

          <div className="flex flex-col gap-2">
            {cases.map((item) => {
              const active = item.id === selectedCaseId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectCase(item.id)}
                  className={
                    "flex items-start justify-between gap-3 rounded-xl border border-transparent px-3 py-2 text-left transition-colors hover:bg-primary-muted " +
                    (active ? "bg-primary-muted" : "")
                  }
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-text-primary">{item.title}</div>
                    <div className="truncate text-xs text-text-muted">Приоритет: {item.priority}</div>
                  </div>
                  <span
                    className={
                      "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium " +
                      statusPillClasses(item.status)
                    }
                  >
                    {statusLabel(item.status)}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Центр — сводка кейса */}
        <section className="rounded-2xl border border-border-subtle bg-white p-4 shadow-sm">
          <CasePane item={selectedCase} updating={isLoadingTasks} onChangeStatus={handleChangeCaseStatus} />
        </section>

        {/* Правая панель — быстрые действия с задачами */}
        <aside className="rounded-2xl border border-border-subtle bg-white p-4 shadow-sm">
          <TaskList
            tasks={tasks}
            loading={isLoadingTasks}
            error={null}
            onAddTask={handleAddTask}
            onToggleStatus={(id, next) => {
              void handleToggleTask(id, next);
            }}
          />
        </aside>
      </section>
    </main>
  );
}

function statusLabel(status: CaseStatus): string {
  switch (status) {
    case "NEW":
      return "Новый";
    case "IN_WORK":
      return "В работе";
    case "WAITING":
      return "В ожидании";
    case "DONE":
      return "Завершен";
    default:
      return status;
  }
}

function statusPillClasses(status: CaseStatus): string {
  switch (status) {
    case "NEW":
      return "bg-info-muted text-info-foreground";
    case "IN_WORK":
      return "bg-primary-muted text-primary-emphasis";
    case "WAITING":
      return "bg-warning-muted text-warning-foreground";
    case "DONE":
      return "bg-success-muted text-success-foreground";
    default:
      return "bg-surface-subtle text-text-secondary";
  }
}

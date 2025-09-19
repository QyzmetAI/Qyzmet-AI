"use client";

// Короткие комментарии на русском

export type CaseStatus = "NEW" | "IN_WORK" | "WAITING" | "DONE";

export type CaseItem = {
  id: string;
  title: string;
  summary: string | null;
  status: CaseStatus;
  priority: number;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
};

type Props = {
  item: CaseItem | null;
  updating?: boolean;
  onChangeStatus?: (next: CaseStatus) => void | Promise<void>;
};

const STATUS_OPTIONS: { value: CaseStatus; label: string }[] = [
  { value: "NEW", label: "Новый" },
  { value: "IN_WORK", label: "В работе" },
  { value: "WAITING", label: "В ожидании" },
  { value: "DONE", label: "Завершен" },
];

export function CasePane({ item, updating, onChangeStatus }: Props): JSX.Element {
  if (!item) {
    return (
      <div className="flex items-center gap-2 text-text-secondary">
        <span className="inline-flex h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        Выберите дело слева
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold text-text-primary">{item.title}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Приоритет: {item.priority}
            </span>
            <span className="inline-flex items-center gap-1">Обновлено: {new Date(item.updatedAt).toLocaleString()}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-text-secondary" htmlFor="case-status">
            Статус
          </label>
          <select
            id="case-status"
            className="rounded-md border border-border bg-white px-2.5 py-1.5 text-sm text-text-primary shadow-xs focus:border-primary focus:ring-4 focus:ring-primary-muted/60"
            value={item.status}
            onChange={(e) => onChangeStatus?.(e.target.value as CaseStatus)}
            disabled={updating}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </header>

      <section className="prose max-w-none">
        <h3 className="mb-2 text-sm font-semibold text-text-secondary">Сводка</h3>
        {item.summary ? (
          <p className="whitespace-pre-wrap text-sm leading-6 text-text-primary">{item.summary}</p>
        ) : (
          <p className="text-sm text-text-muted">Нет краткого описания</p>
        )}
      </section>
    </div>
  );
}


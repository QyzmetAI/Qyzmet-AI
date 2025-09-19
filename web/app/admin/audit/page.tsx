"use client";

import { useCallback, useEffect, useState } from "react";

import { apiClient } from "../../../lib/apiClient";

type AuditItem = {
  id: string;
  createdAt: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  actorId: string | null;
  ip: string | null;
  data: unknown;
};

type AuditResponse = {
  items: AuditItem[];
  total: number;
  page: number;
  pageSize: number;
};

const mainStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "2rem",
  padding: "4rem 3rem",
} as const;

const cardStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "0.75rem",
  padding: "2.5rem",
  borderRadius: "24px",
  backgroundColor: "#ffffff",
  boxShadow: "0 18px 48px rgba(15, 23, 42, 0.08)",
} as const;

export default function AdminAuditPage() {
  const [filters, setFilters] = useState({ action: "", entityType: "", actorId: "", from: "", to: "" });
  const [items, setItems] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filters.action) params.set("action", filters.action);
      if (filters.entityType) params.set("entityType", filters.entityType);
      if (filters.actorId) params.set("actorId", filters.actorId);
      if (filters.from) params.set("from", filters.from);
      if (filters.to) params.set("to", filters.to);
      params.set("pageSize", "50");
      const res = await apiClient.get<AuditResponse>(`/api/admin/audit?${params.toString()}`);
      setItems(res.data.items);
    } catch (e) {
      setError("Не удалось загрузить аудит");
      // eslint-disable-next-line no-console
      console.error("Failed to load audit", e);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void fetchAudit();
  }, []);

  return (
    <main style={mainStyle}>
      <section style={cardStyle}>
        <h1 style={{ margin: 0, fontSize: "1.75rem", fontWeight: 600 }}>Аудит (immutable)</h1>
        <p style={{ margin: 0, color: "#4b5563" }}>Чтение только. Изменение/удаление запрещено триггером БД.</p>
      </section>

      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600 }}>Фильтры</h2>
        <div style={{ display: "grid", gap: "0.75rem", gridTemplateColumns: "repeat(5, 1fr)" }}>
          <input placeholder="action" value={filters.action} onChange={(e) => setFilters((f) => ({ ...f, action: e.target.value }))} style={inputStyle} />
          <input placeholder="entityType" value={filters.entityType} onChange={(e) => setFilters((f) => ({ ...f, entityType: e.target.value }))} style={inputStyle} />
          <input placeholder="actorId (UUID)" value={filters.actorId} onChange={(e) => setFilters((f) => ({ ...f, actorId: e.target.value }))} style={inputStyle} />
          <input placeholder="from (ISO)" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} style={inputStyle} />
          <input placeholder="to (ISO)" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} style={inputStyle} />
        </div>
        <div>
          <button onClick={() => void fetchAudit()} style={btnPrimary}>Применить</button>
          {loading ? <span style={{ color: "#6b7280", marginLeft: 12 }}>Загрузка…</span> : null}
          {error ? <span style={{ color: "#ef4444", marginLeft: 12 }}>{error}</span> : null}
        </div>
      </section>

      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600 }}>Записи</h2>
        <div style={{ display: "grid", gap: "0.5rem", marginTop: "1rem" }}>
          {items.map((a) => (
            <div key={a.id} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: "0.75rem", alignItems: "start", border: "1px solid #e5e7eb", borderRadius: 10, padding: "0.75rem 1rem" }}>
              <div>
                <strong style={{ color: "#111827" }}>{a.action}</strong>
                <div style={{ color: "#6b7280", fontSize: 12 }}>{new Date(a.createdAt).toLocaleString()}</div>
              </div>
              <div>
                <div style={{ color: "#374151", fontSize: 12 }}>entityType: {a.entityType || "—"}</div>
                <div style={{ color: "#374151", fontSize: 12 }}>entityId: {a.entityId ? a.entityId.slice(0, 8) + "…" : "—"}</div>
              </div>
              <div>
                <div style={{ color: "#374151", fontSize: 12 }}>actorId: {a.actorId ? a.actorId.slice(0, 8) + "…" : "—"}</div>
                <div style={{ color: "#374151", fontSize: 12 }}>ip: {a.ip || "—"}</div>
              </div>
              <pre style={{ margin: 0, fontSize: 12, whiteSpace: "pre-wrap", wordBreak: "break-word", color: "#111827" }}>{safeJson(a.data)}</pre>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? null, null, 2);
  } catch {
    return String(value);
  }
}

const inputStyle: React.CSSProperties = {
  padding: "0.5rem 0.75rem",
  borderRadius: 8,
  border: "1px solid #e5e7eb",
  outline: "none",
};

const btnPrimary: React.CSSProperties = {
  padding: "0.5rem 0.9rem",
  borderRadius: 8,
  backgroundColor: "#2563eb",
  color: "#fff",
  border: "none",
  cursor: "pointer",
};


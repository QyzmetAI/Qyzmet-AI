"use client";

import { useCallback, useEffect, useState } from "react";

import { apiClient } from "../../../lib/apiClient";

type Conversation = {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  members: number;
};

type ConversationResponse = {
  items: Conversation[];
  total: number;
  page: number;
  pageSize: number;
};

type ReportedMessage = {
  id: string;
  chatId: string;
  createdAt: string;
  updatedAt: string;
  meta: Record<string, unknown> | null;
};

type ReportedResponse = {
  items: ReportedMessage[];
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

export default function AdminImPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState<boolean>(false);
  const [reported, setReported] = useState<ReportedMessage[]>([]);
  const [loadingReported, setLoadingReported] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchConversations = useCallback(async () => {
    setLoadingConversations(true);
    setError(null);
    try {
      const res = await apiClient.get<ConversationResponse>(`/api/admin/im/conversations?pageSize=50`);
      setConversations(res.data.items);
    } catch (e) {
      setError("Не удалось загрузить беседы");
      // eslint-disable-next-line no-console
      console.error("Failed to load conversations", e);
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  const fetchReported = useCallback(async () => {
    setLoadingReported(true);
    setError(null);
    try {
      const res = await apiClient.get<ReportedResponse>(`/api/admin/chats/reported?pageSize=50`);
      setReported(res.data.items);
    } catch (e) {
      setError("Не удалось загрузить жалобы");
      // eslint-disable-next-line no-console
      console.error("Failed to load reported messages", e);
    } finally {
      setLoadingReported(false);
    }
  }, []);

  useEffect(() => {
    void fetchConversations();
    void fetchReported();
  }, [fetchConversations, fetchReported]);

  const closeConversation = async (id: string) => {
    try {
      await apiClient.patch(`/api/admin/im/conversations/${id}/close`, {});
      await fetchConversations();
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("Failed to close conversation", e);
    }
  };

  return (
    <main style={mainStyle}>
      <section style={cardStyle}>
        <h1 style={{ margin: 0, fontSize: "1.75rem", fontWeight: 600 }}>IM: закрытие бесед и жалобы</h1>
        <p style={{ margin: 0, color: "#4b5563" }}>Закрывайте неактуальные беседы, просматривайте жалобы на ответы наставника.</p>
      </section>

      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600 }}>Открытые беседы</h2>
        {loadingConversations ? <span style={{ color: "#6b7280" }}>Загрузка…</span> : null}
        {error ? <span style={{ color: "#ef4444" }}>{error}</span> : null}
        <div style={{ display: "grid", gap: "0.5rem", marginTop: "1rem" }}>
          {conversations.map((c) => (
            <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #e5e7eb", borderRadius: 10, padding: "0.75rem 1rem" }}>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <strong style={{ color: "#111827" }}>{c.title || "Без названия"}</strong>
                <span style={{ color: "#6b7280", fontSize: 12 }}>Участников: {c.members}</span>
              </div>
              <button onClick={() => void closeConversation(c.id)} style={btnDanger}>Закрыть</button>
            </div>
          ))}
        </div>
      </section>

      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600 }}>Жалобы на сообщения наставника</h2>
        {loadingReported ? <span style={{ color: "#6b7280" }}>Загрузка…</span> : null}
        <div style={{ display: "grid", gap: "0.5rem", marginTop: "1rem" }}>
          {reported.map((m) => {
            const meta = (m.meta ?? {}) as Record<string, unknown>;
            const reason = typeof meta.reportReason === "string" ? (meta.reportReason as string) : undefined;
            const at = typeof meta.reportedAt === "string" ? (meta.reportedAt as string) : undefined;
            return (
              <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #e5e7eb", borderRadius: 10, padding: "0.75rem 1rem" }}>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <strong style={{ color: "#111827" }}>Сообщение {m.id.slice(0, 8)}…</strong>
                  <span style={{ color: "#6b7280", fontSize: 12 }}>Чат: {m.chatId.slice(0, 8)}… • {at ? new Date(at).toLocaleString() : new Date(m.createdAt).toLocaleString()}</span>
                  {reason ? <span style={{ color: "#374151", fontSize: 12 }}>Причина: {reason}</span> : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}

const btnDanger: React.CSSProperties = {
  padding: "0.4rem 0.8rem",
  borderRadius: 8,
  backgroundColor: "#ef4444",
  color: "#fff",
  border: "none",
  cursor: "pointer",
};


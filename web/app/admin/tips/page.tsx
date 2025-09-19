"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { apiClient } from "../../../lib/apiClient";

type TipItem = {
  id: string;
  titleRu: string;
  titleKz: string;
  bodyRu: string;
  bodyKz: string;
  category: string | null;
  displayOrder: number;
};

type TipsResponse = {
  items: TipItem[];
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

export default function AdminTipsPage() {
  const [items, setItems] = useState<TipItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [category, setCategory] = useState<string | "__all__">("__all__");
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    titleRu: "",
    titleKz: "",
    bodyRu: "",
    bodyKz: "",
    category: "",
  });

  const categories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((t) => {
      if (t.category) set.add(t.category);
    });
    return Array.from(set).sort();
  }, [items]);

  const fetchTips = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("pageSize", "200");
      if (category !== "__all__") params.set("category", category);
      const res = await apiClient.get<TipsResponse>(`/api/admin/tips?${params.toString()}`);
      setItems(res.data.items);
    } catch (e) {
      setError("Не удалось загрузить советы");
      // eslint-disable-next-line no-console
      console.error("Failed to load tips", e);
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    void fetchTips();
  }, [fetchTips]);

  const handleReorder = async (index: number, dir: -1 | 1) => {
    const list = items.filter((i) => (category === "__all__" ? true : i.category === category));
    const newIndex = index + dir;
    if (newIndex < 0 || newIndex >= list.length) return;

    const swapped = [...list];
    const tmp = swapped[index];
    swapped[index] = swapped[newIndex];
    swapped[newIndex] = tmp;

    const orderedIds = swapped.map((t) => t.id);

    try {
      await apiClient.patch(`/api/admin/tips/reorder`, {
        category: category === "__all__" ? null : category,
        orderedIds,
      });
      await fetchTips();
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("Failed to reorder tips", e);
    }
  };

  const handleCreate = async () => {
    const payload = {
      titleRu: form.titleRu.trim(),
      titleKz: form.titleKz.trim(),
      bodyRu: form.bodyRu.trim(),
      bodyKz: form.bodyKz.trim(),
      category: form.category.trim() || null,
    };
    if (!payload.titleRu || !payload.titleKz || !payload.bodyRu || !payload.bodyKz) {
      setError("Заполните все поля RU/KZ");
      return;
    }

    try {
      setError(null);
      await apiClient.post(`/api/admin/tips`, payload);
      setForm({ titleRu: "", titleKz: "", bodyRu: "", bodyKz: "", category: form.category });
      await fetchTips();
    } catch (e) {
      setError("Не удалось создать совет");
      // eslint-disable-next-line no-console
      console.error("Failed to create tip", e);
    }
  };

  const filtered = useMemo(
    () => items.filter((t) => (category === "__all__" ? true : t.category === category)),
    [items, category],
  );

  return (
    <main style={mainStyle}>
      <section style={cardStyle}>
        <h1 style={{ margin: 0, fontSize: "1.75rem", fontWeight: 600 }}>Советы: категории и сортировка</h1>
        <p style={{ margin: 0, color: "#4b5563" }}>Управляйте списком советов для карусели в чате.</p>
      </section>

      <section style={cardStyle}>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
          <label style={{ color: "#374151", fontWeight: 500 }}>Категория:</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            style={{ padding: "0.5rem 0.75rem", borderRadius: 8, border: "1px solid #e5e7eb" }}
          >
            <option value="__all__">Все</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button onClick={() => void fetchTips()} style={btnPrimary}>Обновить</button>
          {loading ? <span style={{ color: "#6b7280" }}>Загрузка…</span> : null}
          {error ? <span style={{ color: "#ef4444" }}>{error}</span> : null}
        </div>

        <div style={{ display: "grid", gap: "0.5rem", marginTop: "1rem" }}>
          {filtered.map((t, idx) => (
            <div
              key={t.id}
              style={{ display: "flex", gap: "1rem", alignItems: "center", justifyContent: "space-between", border: "1px solid #e5e7eb", borderRadius: 10, padding: "0.75rem 1rem" }}
            >
              <div style={{ display: "flex", flexDirection: "column" }}>
                <strong style={{ color: "#111827" }}>{t.titleRu}</strong>
                <span style={{ color: "#6b7280", fontSize: 12 }}>{t.category || "без категории"}</span>
              </div>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button onClick={() => void handleReorder(idx, -1)} style={btnSecondary} title="Выше">
                  ↑
                </button>
                <button onClick={() => void handleReorder(idx, +1)} style={btnSecondary} title="Ниже">
                  ↓
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section style={cardStyle}>
        <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600 }}>Добавить совет</h2>
        <div style={{ display: "grid", gap: "0.75rem", gridTemplateColumns: "1fr 1fr" }}>
          <input placeholder="Заголовок RU" value={form.titleRu} onChange={(e) => setForm((f) => ({ ...f, titleRu: e.target.value }))} style={inputStyle} />
          <input placeholder="Тақырып KZ" value={form.titleKz} onChange={(e) => setForm((f) => ({ ...f, titleKz: e.target.value }))} style={inputStyle} />
          <textarea placeholder="Текст RU" value={form.bodyRu} onChange={(e) => setForm((f) => ({ ...f, bodyRu: e.target.value }))} style={{ ...inputStyle, gridColumn: "1 / span 1" }} />
          <textarea placeholder="Мәтін KZ" value={form.bodyKz} onChange={(e) => setForm((f) => ({ ...f, bodyKz: e.target.value }))} style={{ ...inputStyle, gridColumn: "2 / span 1" }} />
          <input placeholder="Категория (необязательно)" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} style={{ ...inputStyle, gridColumn: "1 / span 2" }} />
        </div>
        <div>
          <button onClick={() => void handleCreate()} style={btnPrimary}>Сохранить</button>
        </div>
      </section>
    </main>
  );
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

const btnSecondary: React.CSSProperties = {
  padding: "0.3rem 0.6rem",
  borderRadius: 8,
  backgroundColor: "#f3f4f6",
  color: "#111827",
  border: "1px solid #e5e7eb",
  cursor: "pointer",
};


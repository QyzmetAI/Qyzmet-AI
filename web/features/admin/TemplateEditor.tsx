"use client";

// Простой редактор шаблонов RU/KZ с версиями и предпросмотром

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "../../lib/apiClient";

type TemplateStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
type Lang = "RU" | "KZ";

type TemplateFrontMatter = {
  tone: string;
  voice: string;
  audience: string;
  requiredSections: string[];
  closingFormula?: string;
  signatureBlock?: string;
  bulletsStyle?: string;
  citationsRequired?: boolean;
  maxLength?: number;
  bannedPhrases?: string[];
  placeholders?: string[];
};

type TemplateSpecView = {
  lang: Lang;
  markdown: string;
  frontMatter: TemplateFrontMatter;
};

type TemplateView = {
  id: string;
  titleRu: string;
  titleKz: string;
  descriptionRu: string | null;
  descriptionKz: string | null;
  status: TemplateStatus;
  version: number;
  tags: string[];
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  specs: { ru: TemplateSpecView; kz: TemplateSpecView };
};

type TemplatePreviewPayload = {
  templateId: string;
  templateVersion: number;
  titles: Record<"ru" | "kz", string>;
  descriptions: Record<"ru" | "kz", string | null>;
  language: Lang;
  metadata: TemplateFrontMatter;
  placeholders: Array<{
    token: string;
    sample: string;
    status: "ok" | "unknown";
    descriptionRu: string;
    descriptionKk: string;
  }>;
  warnings: Array<{
    code: string;
    placeholder?: string;
    messageRu: string;
    messageKk: string;
  }>;
  previewMarkdown: string;
  generatedAt: string;
};

const container = {
  display: "grid",
  gridTemplateColumns: "minmax(280px, 360px) 1fr",
  gap: "1rem",
} as const;

const sidebar = {
  display: "flex",
  flexDirection: "column",
  gap: "0.75rem",
} as const;

const content = {
  display: "flex",
  flexDirection: "column",
  gap: "0.75rem",
} as const;

const input = {
  width: "100%",
  padding: "8px 12px",
  borderRadius: 10,
  border: "1px solid #e5e7eb",
} as const;

const textarea = {
  width: "100%",
  minHeight: 160,
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  fontSize: 13,
  lineHeight: 1.45,
  padding: "10px 12px",
  borderRadius: 12,
  border: "1px solid #e5e7eb",
  background: "#fafafa",
} as const;

const button = {
  padding: "8px 12px",
  borderRadius: 10,
  border: "1px solid #e5e7eb",
  background: "#f9fafb",
  cursor: "pointer",
} as const;

const listItem = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "10px 12px",
  borderRadius: 12,
  border: "1px solid #f1f5f9",
  background: "#ffffff",
} as const;

const statusColors: Record<TemplateStatus, string> = {
  DRAFT: "#f59e0b",
  PUBLISHED: "#10b981",
  ARCHIVED: "#9ca3af",
};

const STATUS_OPTIONS: TemplateStatus[] = ["DRAFT", "PUBLISHED", "ARCHIVED"];

const FRONTMATTER_RU = `---
tone: Официально-деловой
voice: Нейтральная
audience: Гражданин
required_sections:
  - Вводная часть
  - Основная часть
  - Заключение
placeholders:
  - "{{citizen_full_name}}"
citations_required: false
max_length: 2000
---

# Заголовок письма

Текст шаблона. Пример: {{citizen_full_name}}.
`;

const FRONTMATTER_KZ = `---
tone: Ресми
voice: Бейтарап
audience: Азамат
required_sections:
  - Кіріспе
  - Негізгі бөлім
  - Қорытынды
placeholders:
  - "{{citizen_full_name}}"
citations_required: false
max_length: 2000
---

# Хаттың тақырыбы

Үлгі мәтін. Мысал: {{citizen_full_name}}.
`;

function TagInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  // Простая обработка тегов: через запятую, <=16 тегов, каждый <=32
  const [raw, setRaw] = useState<string>(value.join(", "));

  useEffect(() => setRaw(value.join(", ")), [value]);

  const onBlur = useCallback(() => {
    const items = raw
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 16)
      .map((x) => x.slice(0, 32));
    onChange(Array.from(new Set(items)));
  }, [raw, onChange]);

  return (
    <input
      style={input}
      placeholder="теги (через запятую)"
      value={raw}
      onChange={(e) => setRaw(e.target.value)}
      onBlur={onBlur}
    />
  );
}

export default function TemplateEditor() {
  const [templates, setTemplates] = useState<TemplateView[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | TemplateStatus>("");
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Создание нового
  const [titleRu, setTitleRu] = useState("");
  const [titleKz, setTitleKz] = useState("");
  const [descriptionRu, setDescriptionRu] = useState("");
  const [descriptionKz, setDescriptionKz] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [createStatus, setCreateStatus] = useState<TemplateStatus>("DRAFT");
  const [ruMarkdown, setRuMarkdown] = useState(FRONTMATTER_RU);
  const [kzMarkdown, setKzMarkdown] = useState(FRONTMATTER_KZ);
  const [submitting, setSubmitting] = useState(false);

  // Редактирование выбранного
  const selected = useMemo(() => templates.find((t) => t.id === selectedId) ?? null, [templates, selectedId]);
  const [editTitleRu, setEditTitleRu] = useState("");
  const [editTitleKz, setEditTitleKz] = useState("");
  const [editDescriptionRu, setEditDescriptionRu] = useState("");
  const [editDescriptionKz, setEditDescriptionKz] = useState("");
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editStatus, setEditStatus] = useState<TemplateStatus>("DRAFT");
  const [editRuMarkdown, setEditRuMarkdown] = useState(FRONTMATTER_RU);
  const [editKzMarkdown, setEditKzMarkdown] = useState(FRONTMATTER_KZ);
  const [saving, setSaving] = useState(false);
  const [previewLang, setPreviewLang] = useState<Lang>("RU");
  const [preview, setPreview] = useState<TemplatePreviewPayload | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      const res = await apiClient.get<TemplateView[]>("/v1/templates", { params });
      setTemplates(res.data ?? []);
    } catch (e) {
      console.error("Не удалось получить список шаблонов", e);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const canCreate = useMemo(() => {
    return (
      titleRu.trim().length >= 3 &&
      titleKz.trim().length >= 3 &&
      ruMarkdown.trim().length >= 20 &&
      kzMarkdown.trim().length >= 20
    );
  }, [titleRu, titleKz, ruMarkdown, kzMarkdown]);

  const onCreate = useCallback(async () => {
    if (!canCreate) return;
    setSubmitting(true);
    try {
      const payload = {
        titleRu: titleRu.trim(),
        titleKz: titleKz.trim(),
        descriptionRu: descriptionRu.trim() || undefined,
        descriptionKz: descriptionKz.trim() || undefined,
        tags,
        status: createStatus,
        specs: {
          ru: { markdown: ruMarkdown },
          kz: { markdown: kzMarkdown },
        },
      };
      const res = await apiClient.post<TemplateView>("/v1/templates", payload);
      setTemplates((prev) => [res.data, ...prev]);
      setSelectedId(res.data.id);
      // Сброс формы
      setTitleRu("");
      setTitleKz("");
      setDescriptionRu("");
      setDescriptionKz("");
      setTags([]);
      setCreateStatus("DRAFT");
      setRuMarkdown(FRONTMATTER_RU);
      setKzMarkdown(FRONTMATTER_KZ);
    } catch (e) {
      console.error("Не удалось создать шаблон", e);
    } finally {
      setSubmitting(false);
    }
  }, [canCreate, titleRu, titleKz, descriptionRu, descriptionKz, tags, createStatus, ruMarkdown, kzMarkdown]);

  // Загрузка выбранного в форму редактирования
  useEffect(() => {
    if (!selected) return;
    setEditTitleRu(selected.titleRu);
    setEditTitleKz(selected.titleKz);
    setEditDescriptionRu(selected.descriptionRu ?? "");
    setEditDescriptionKz(selected.descriptionKz ?? "");
    setEditTags(selected.tags);
    setEditStatus(selected.status);
    setEditRuMarkdown(selected.specs.ru.markdown);
    setEditKzMarkdown(selected.specs.kz.markdown);
  }, [selected]);

  const saveChanges = useCallback(async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        titleRu: editTitleRu.trim(),
        titleKz: editTitleKz.trim(),
        descriptionRu: editDescriptionRu.trim() || null,
        descriptionKz: editDescriptionKz.trim() || null,
        tags: editTags,
        status: editStatus,
        specs: {},
      };

      // Передаём только изменённые markdown
      if (editRuMarkdown.trim() !== selected.specs.ru.markdown.trim()) {
        (payload.specs as any).ru = { markdown: editRuMarkdown };
      }
      if (editKzMarkdown.trim() !== selected.specs.kz.markdown.trim()) {
        (payload.specs as any).kz = { markdown: editKzMarkdown };
      }

      const res = await apiClient.patch<TemplateView>(`/v1/templates/${selected.id}`, payload);
      // Обновим список/выбранный
      setTemplates((prev) => prev.map((t) => (t.id === res.data.id ? res.data : t)));
    } catch (e) {
      console.error("Не удалось сохранить изменения", e);
    } finally {
      setSaving(false);
    }
  }, [selected, editTitleRu, editTitleKz, editDescriptionRu, editDescriptionKz, editTags, editStatus, editRuMarkdown, editKzMarkdown]);

  const removeTemplate = useCallback(async (id: string) => {
    if (!confirm("Удалить шаблон? Это действие необратимо.")) return;
    try {
      await apiClient.delete(`/v1/templates/${id}`);
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      if (selectedId === id) setSelectedId(null);
    } catch (e) {
      console.error("Не удалось удалить шаблон", e);
    }
  }, [selectedId]);

  const runPreview = useCallback(async () => {
    if (!selected) return;
    setPreview(null);
    setPreviewLoading(true);
    try {
      const res = await apiClient.get<TemplatePreviewPayload>(`/v1/templates/${selected.id}/preview`, {
        params: { lang: previewLang },
      });
      setPreview(res.data);
    } catch (e) {
      console.error("Не удалось получить предпросмотр", e);
    } finally {
      setPreviewLoading(false);
    }
  }, [selected, previewLang]);

  return (
    <div style={container}>
      <aside style={sidebar}>
        <div style={{ display: "flex", gap: 8 }}>
          <input style={input} placeholder="поиск" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button style={button} onClick={loadTemplates} disabled={loading}>
            Обновить
          </button>
        </div>
        <select style={input} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
          <option value="">Статус — все</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              style={{ ...listItem, borderColor: selectedId === t.id ? "#dbeafe" : "#f1f5f9", background: selectedId === t.id ? "#f8fafc" : "#fff" }}
              onClick={() => setSelectedId(t.id)}
            >
              <span style={{ display: "flex", flexDirection: "column", textAlign: "left" }}>
                <span style={{ fontWeight: 600 }}>{t.titleRu}</span>
                <span style={{ fontSize: 12, color: "#6b7280" }}>v{t.version} · {new Date(t.updatedAt).toLocaleString()}</span>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 999, background: statusColors[t.status] }} aria-hidden />
                <span style={{ color: "#64748b", fontSize: 12 }}>{t.status}</span>
                <button
                  type="button"
                  style={{ ...button, background: "#fff" }}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeTemplate(t.id);
                  }}
                >
                  Удалить
                </button>
              </span>
            </button>
          ))}
        </div>
      </aside>

      <section style={content}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Создать новый шаблон</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
            <input style={input} placeholder="Название (RU)" value={titleRu} onChange={(e) => setTitleRu(e.target.value)} />
            <input style={input} placeholder="Атауы (KZ)" value={titleKz} onChange={(e) => setTitleKz(e.target.value)} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
            <input style={input} placeholder="Описание (RU) — опц." value={descriptionRu} onChange={(e) => setDescriptionRu(e.target.value)} />
            <input style={input} placeholder="Сипаттама (KZ) — опц." value={descriptionKz} onChange={(e) => setDescriptionKz(e.target.value)} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8 }}>
            <TagInput value={tags} onChange={setTags} />
            <select style={input} value={createStatus} onChange={(e) => setCreateStatus(e.target.value as TemplateStatus)}>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
            <textarea style={textarea} value={ruMarkdown} onChange={(e) => setRuMarkdown(e.target.value)} />
            <textarea style={textarea} value={kzMarkdown} onChange={(e) => setKzMarkdown(e.target.value)} />
          </div>
          <div>
            <button style={button} onClick={onCreate} disabled={!canCreate || submitting}>
              {submitting ? "Создание..." : "Создать шаблон"}
            </button>
          </div>
        </div>

        {selected ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h3 style={{ margin: 0 }}>Редактирование: {selected.titleRu} (v{selected.version})</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
              <input style={input} placeholder="Название (RU)" value={editTitleRu} onChange={(e) => setEditTitleRu(e.target.value)} />
              <input style={input} placeholder="Атауы (KZ)" value={editTitleKz} onChange={(e) => setEditTitleKz(e.target.value)} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
              <input style={input} placeholder="Описание (RU) — опц." value={editDescriptionRu} onChange={(e) => setEditDescriptionRu(e.target.value)} />
              <input style={input} placeholder="Сипаттама (KZ) — опц." value={editDescriptionKz} onChange={(e) => setEditDescriptionKz(e.target.value)} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 8, alignItems: "center" }}>
              <TagInput value={editTags} onChange={setEditTags} />
              <select style={input} value={editStatus} onChange={(e) => setEditStatus(e.target.value as TemplateStatus)}>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <button style={button} onClick={saveChanges} disabled={saving}>
                {saving ? "Сохранение..." : "Сохранить изменения"}
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
              <textarea style={textarea} value={editRuMarkdown} onChange={(e) => setEditRuMarkdown(e.target.value)} />
              <textarea style={textarea} value={editKzMarkdown} onChange={(e) => setEditKzMarkdown(e.target.value)} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "auto auto 1fr", gap: 8, alignItems: "center" }}>
              <select style={input} value={previewLang} onChange={(e) => setPreviewLang(e.target.value as Lang)}>
                <option value="RU">RU</option>
                <option value="KZ">KZ</option>
              </select>
              <button style={button} onClick={runPreview} disabled={previewLoading}>
                {previewLoading ? "Предпросмотр..." : "Предпросмотр"}
              </button>
              <div style={{ color: "#6b7280", fontSize: 12 }}>
                Подсказка: предпросмотр берёт последнюю сохранённую версию выбранного языка.
              </div>
            </div>

            {preview ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
                <div style={{ color: "#6b7280", fontSize: 12 }}>
                  Версия: v{preview.templateVersion} · Язык: {preview.language}
                </div>
                <pre style={{ ...textarea, whiteSpace: "pre-wrap" as const }}>{preview.previewMarkdown}</pre>
              </div>
            ) : null}
          </div>
        ) : (
          <div style={{ color: "#6b7280" }}>Выберите шаблон для редактирования</div>
        )}
      </section>
    </div>
  );
}


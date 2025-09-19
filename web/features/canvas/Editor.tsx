"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import TurndownService from "turndown";
import { marked } from "marked";

import { Button, cn } from "@qyzmet/ui";

type CanvasEditorProps = {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  isBusy?: boolean;
};

type MarkerConfig = {
  token: string;
  i18nKey: string;
  fallback: string;
  dynamic?: boolean;
};

const MARKERS: MarkerConfig[] = [
  { token: "[SIGN]", i18nKey: "canvas.editor.markers.sign", fallback: "Подпись" },
  { token: "[STAMP]", i18nKey: "canvas.editor.markers.stamp", fallback: "Штамп" },
  { token: "[ATTACH]", i18nKey: "canvas.editor.markers.attach", fallback: "Вложение" },
  { token: "[PAGEBREAK]", i18nKey: "canvas.editor.markers.pagebreak", fallback: "Разрыв страницы" },
  { token: "[CIT:n]", i18nKey: "canvas.editor.markers.citation", fallback: "Цитата", dynamic: true },
];

const MAX_CHARACTERS = 12000;

const normalizeMarkers = (markdown: string): string =>
  markdown.replace(/\\\[(SIGN|STAMP|ATTACH|PAGEBREAK|CIT:[0-9]+)\\\]/g, "[$1]");

const markdownToHtml = (markdown: string): string => {
  const trimmed = markdown?.trim();

  if (!trimmed) {
    return "";
  }

  const renderer = new marked.Renderer();
  renderer.html = () => "";

  return marked.parse(trimmed, { renderer, breaks: true, gfm: true }) as string;
};

export function CanvasEditor(props: CanvasEditorProps): JSX.Element {
  const { value, onChange, readOnly = false, isBusy = false } = props;
  const { t } = useTranslation();
  const skipNextUpdate = useRef(false);

  const turndown = useMemo(() => {
    const service = new TurndownService({
      headingStyle: "atx",
      bulletListMarker: "-",
      codeBlockStyle: "fenced",
      emDelimiter: "_",
    });

    service.keep((node: Node) => node.nodeName === "BR");

    return service;
  }, []);

  const editor = useEditor({
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        codeBlock: false,
      }),
      Placeholder.configure({
        placeholder: t("canvas.editor.placeholder", {
          defaultValue: "Редактируйте текст наставника, форматирование сохранится при экспорте",
        }),
      }),
      CharacterCount.configure({ limit: MAX_CHARACTERS }),
    ],
    editorProps: {
      attributes: {
        class:
          "min-h-[320px] whitespace-pre-wrap text-sm leading-relaxed text-text-primary outline-none [&_.is-empty:first-child::before]:text-text-secondary",
      },
    },
    content: markdownToHtml(value),
    onUpdate({ editor: instance }) {
      if (skipNextUpdate.current) {
        skipNextUpdate.current = false;
        return;
      }

      const html = instance.getHTML();
      const markdown = normalizeMarkers(turndown.turndown(html));
      onChange(markdown.trimEnd());
    },
  });

  useEffect(() => {
    if (!editor) {
      return;
    }

    const currentMarkdown = normalizeMarkers(turndown.turndown(editor.getHTML())).trim();
    const nextMarkdown = (value ?? "").trim();

    if (currentMarkdown === nextMarkdown) {
      return;
    }

    skipNextUpdate.current = true;
    editor.commands.setContent(markdownToHtml(value), { emitUpdate: false });
  }, [editor, value, turndown]);

  const handleCommand = useCallback(
    (command: () => boolean) => {
      if (!editor || readOnly || isBusy) {
        return;
      }

      command();
    },
    [editor, isBusy, readOnly],
  );

  const handleInsertMarker = useCallback(
    (marker: MarkerConfig) => {
      if (!editor || readOnly || isBusy) {
        return;
      }

      let token = marker.token;

      if (marker.dynamic) {
        if (typeof window === "undefined") {
          return;
        }

        const raw = window.prompt(
          t("canvas.editor.markerPrompt", {
            defaultValue: "Укажите номер цитаты, например 1",
          }),
        );

        const numeric = raw ? raw.replace(/[^0-9]/g, "").trim() : "";

        if (!numeric) {
          return;
        }

        token = `[CIT:${numeric}]`;
      }

      editor.chain().focus().insertContent(`${token} `).run();
    },
    [editor, isBusy, readOnly, t],
  );

  if (!editor) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-border-subtle bg-white shadow-sm">
        <span className="text-sm text-text-secondary">
          {t("canvas.editor.loading", { defaultValue: "Редактор загружается" })}
        </span>
      </div>
    );
  }

  const characterCount = editor.storage.characterCount?.characters() ?? 0;
  const headingLevels: ReadonlyArray<1 | 2 | 3> = [1, 2, 3];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-white px-3 py-2 shadow-sm">
        <div className="flex items-center gap-1">
          {headingLevels.map((level) => (
            <button
              key={`heading-${level}`}
              type="button"
              onClick={() => handleCommand(() => editor.chain().focus().toggleHeading({ level }).run())}
              disabled={readOnly || isBusy}
              className={cn(
                "rounded-md px-2 py-1 text-xs font-semibold uppercase text-text-secondary transition-colors",
                editor.isActive("heading", { level })
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-primary-muted hover:text-primary",
              )}
              aria-label={`${t("canvas.editor.toolbar.heading", { defaultValue: "Заголовок" })} ${level}`}
            >
              H{level}
            </button>
          ))}
        </div>

        <div className="mx-2 h-5 w-px bg-border-subtle" aria-hidden />

        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant={editor.isActive("bold") ? "primary" : "ghost"}
            onClick={() => handleCommand(() => editor.chain().focus().toggleBold().run())}
            disabled={readOnly || isBusy}
          >
            <span className="font-semibold">B</span>
            <span className="sr-only">{t("canvas.editor.toolbar.bold", { defaultValue: "Полужирный" })}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={editor.isActive("italic") ? "primary" : "ghost"}
            onClick={() => handleCommand(() => editor.chain().focus().toggleItalic().run())}
            disabled={readOnly || isBusy}
          >
            <span className="italic">I</span>
            <span className="sr-only">{t("canvas.editor.toolbar.italic", { defaultValue: "Курсив" })}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={editor.isActive("strike") ? "primary" : "ghost"}
            onClick={() => handleCommand(() => editor.chain().focus().toggleStrike().run())}
            disabled={readOnly || isBusy}
          >
            <span className="line-through">S</span>
            <span className="sr-only">{t("canvas.editor.toolbar.strike", { defaultValue: "Зачеркнутый" })}</span>
          </Button>
        </div>

        <div className="mx-2 h-5 w-px bg-border-subtle" aria-hidden />

        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant={editor.isActive("bulletList") ? "primary" : "ghost"}
            onClick={() => handleCommand(() => editor.chain().focus().toggleBulletList().run())}
            disabled={readOnly || isBusy}
          >
            <span className="font-semibold">-</span>
            <span className="sr-only">{t("canvas.editor.toolbar.bullet", { defaultValue: "Маркированный список" })}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={editor.isActive("orderedList") ? "primary" : "ghost"}
            onClick={() => handleCommand(() => editor.chain().focus().toggleOrderedList().run())}
            disabled={readOnly || isBusy}
          >
            <span className="font-semibold">1.</span>
            <span className="sr-only">{t("canvas.editor.toolbar.ordered", { defaultValue: "Нумерованный список" })}</span>
          </Button>
        </div>

        <div className="mx-2 h-5 w-px bg-border-subtle" aria-hidden />

        <div className="flex flex-wrap items-center gap-1">
          {MARKERS.map((marker) => (
            <Button
              key={marker.token}
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => handleInsertMarker(marker)}
              disabled={readOnly || isBusy}
              className="gap-2 text-xs"
            >
              <span className="font-mono text-[11px]">{marker.token}</span>
              <span>{t(marker.i18nKey, { defaultValue: marker.fallback })}</span>
            </Button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-border-subtle bg-white p-4 shadow-sm">
        <EditorContent editor={editor} />
      </div>

      <div className="flex items-center justify-between text-xs text-text-secondary">
        <span>
          {t("canvas.editor.help", {
            defaultValue: "Редактируйте только текст наставника. Маркеры помогают при экспорте.",
          })}
        </span>
        <span>
          {t("canvas.editor.characters", {
            count: characterCount,
            defaultValue: "{{count}} символов",
          })}
        </span>
      </div>
    </div>
  );
}

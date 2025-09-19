import type { HTMLAttributes } from "react";

import { cn } from "@qyzmet/ui/src/utils/cn";

export type AttachmentKind = "template" | "ai_message";

type Props = HTMLAttributes<HTMLButtonElement> & {
  kind: AttachmentKind;
  label?: string;
  onOpen?: () => void;
};

// Простой чип для ссылок-вложений (RU)
export function AttachmentChip({ kind, label, onOpen, className, ...props }: Props): JSX.Element {
  const text = label ?? (kind === "template" ? "Шаблон" : "AI-ответ");

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface-subtle px-3 py-1 text-xs text-text-secondary hover:border-primary hover:text-primary",
        className,
      )}
      {...props}
    >
      <span className="inline-block h-2 w-2 rounded-full bg-primary" aria-hidden />
      <span>{text}</span>
    </button>
  );
}


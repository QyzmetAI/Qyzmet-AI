"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@qyzmet/ui";

import { useLanguage } from "../../app/providers";
import { CHAT_COPY } from "./copy";

export type MessageActionsProps = {
  onOpenInCanvas?: () => void;
  onArchive?: () => void;
  onReport?: () => void;
  onDelete?: () => void;
  disabled?: boolean;
};

export function MessageActions(props: MessageActionsProps): JSX.Element {
  const { onOpenInCanvas, onArchive, onReport, onDelete, disabled } = props;
  const { language } = useLanguage();
  const { t } = useTranslation();
  const actionsCopy = CHAT_COPY[language].actions;

  const actions = useMemo(
    () => [
      {
        key: "openInCanvas" as const,
        label: t("chat.actions.openInCanvas", { defaultValue: actionsCopy.openInCanvas }),
        icon: "📝",
        handler: onOpenInCanvas,
      },
      {
        key: "archive" as const,
        label: t("chat.actions.archive", { defaultValue: actionsCopy.archive }),
        icon: "📦",
        handler: onArchive,
      },
      {
        key: "report" as const,
        label: t("chat.actions.report", { defaultValue: actionsCopy.report }),
        icon: "🚩",
        handler: onReport,
      },
      {
        key: "delete" as const,
        label: t("chat.actions.delete", { defaultValue: actionsCopy.delete }),
        icon: "🗑️",
        handler: onDelete,
      },
    ],
    [actionsCopy.archive, actionsCopy.delete, actionsCopy.openInCanvas, actionsCopy.report, onArchive, onDelete, onOpenInCanvas, onReport, t],
  );

  return (
    <div className="flex flex-wrap gap-1">
      {actions.map((action) => (
        <Button
          key={action.key}
          type="button"
          variant="ghost"
          size="sm"
          onClick={action.handler}
          disabled={disabled || !action.handler}
          className="px-2 text-xs text-text-secondary hover:text-primary"
          title={action.label}
        >
          <span aria-hidden>{action.icon}</span>
          <span className="sr-only">{action.label}</span>
        </Button>
      ))}
    </div>
  );
}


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
        handler: onOpenInCanvas,
      },
      {
        key: "archive" as const,
        label: t("chat.actions.archive", { defaultValue: actionsCopy.archive }),
        handler: onArchive,
      },
      {
        key: "report" as const,
        label: t("chat.actions.report", { defaultValue: actionsCopy.report }),
        handler: onReport,
      },
      {
        key: "delete" as const,
        label: t("chat.actions.delete", { defaultValue: actionsCopy.delete }),
        handler: onDelete,
      },
    ],
    [actionsCopy.archive, actionsCopy.delete, actionsCopy.openInCanvas, actionsCopy.report, onArchive, onDelete, onOpenInCanvas, onReport, t],
  );

  return (
    <div className="flex flex-wrap gap-2 sm:gap-3">
      {actions
        .filter((action) => Boolean(action.handler))
        .map((action) => (
          <Button
            key={action.key}
            type="button"
            variant="secondary"
            size="sm"
            onClick={action.handler as () => void}
            disabled={disabled}
            className="rounded-full border border-border-subtle bg-white px-4 text-xs font-semibold uppercase tracking-wide text-text-secondary hover:text-primary"
          >
            {action.label}
          </Button>
        ))}
    </div>
  );
}


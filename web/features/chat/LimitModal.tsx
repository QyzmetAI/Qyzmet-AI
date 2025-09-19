"use client";

import { useTranslation } from "react-i18next";

import { Button, Modal } from "@qyzmet/ui";

import type { ChatText } from "./copy";
import { useLanguage } from "../../app/providers";
import { CHAT_COPY } from "./copy";

export type LimitModalProps = {
  open: boolean;
  onClose: () => void;
  onStartNew: () => void;
};

export function LimitModal({ open, onClose, onStartNew }: LimitModalProps): JSX.Element {
  const { language } = useLanguage();
  const { t } = useTranslation();
  const copy = CHAT_COPY[language].limitModal;

  const title = t("chat.limitModal.title", { defaultValue: copy.title });
  const description = t("chat.limitModal.description", { defaultValue: copy.description });
  const startNew = t("chat.limitModal.startNew", { defaultValue: copy.startNew });
  const cancel = t("chat.limitModal.cancel", { defaultValue: copy.cancel });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      icon={<span aria-hidden>⚠️</span>}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {cancel}
          </Button>
          <Button onClick={onStartNew} variant="primary">
            {startNew}
          </Button>
        </>
      }
    >
      <p className="leading-relaxed text-text-secondary">
        {t("chat.state.limitReached", { defaultValue: CHAT_COPY[language].state.limitReached })}
      </p>
    </Modal>
  );
}

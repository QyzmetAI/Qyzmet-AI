"use client";

import { FormEvent, KeyboardEvent, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@qyzmet/ui";

import { useLanguage } from "../../app/providers";
import { CHAT_COPY } from "./copy";

const PROMPT_MAX_LENGTH = 4000;

export type ChatComposerProps = {
  onSend: (payload: { prompt: string; mentorMode: boolean }) => Promise<void> | void;
  mentorMode: boolean;
  onMentorModeChange: (value: boolean) => void;
  isSubmitting: boolean;
  isAwaitingResponse: boolean;
  limitReached: boolean;
};

export function ChatComposer(props: ChatComposerProps): JSX.Element {
  const { onSend, mentorMode, onMentorModeChange, isSubmitting, isAwaitingResponse, limitReached } = props;
  const { language } = useLanguage();
  const { t } = useTranslation();
  const copy = CHAT_COPY[language];

  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const placeholder = t("chat.composer.placeholder", { defaultValue: copy.composer.placeholder });
  const sendLabel = t("chat.composer.send", { defaultValue: copy.composer.send });
  const mentorLabel = t("chat.composer.mentorToggleLabel", { defaultValue: copy.composer.mentorToggleLabel });
  const mentorDescription = t("chat.composer.mentorToggleDescription", { defaultValue: copy.composer.mentorToggleDescription });
  const limitMessage = t("chat.state.limitReached", { defaultValue: copy.state.limitReached });
  const awaitingMessage = t("chat.state.awaitingModel", { defaultValue: copy.state.awaitingModel });

  const isDisabled = isSubmitting || isAwaitingResponse || limitReached;

  const handleSubmit = useCallback(
    async (event?: FormEvent<HTMLFormElement>) => {
      event?.preventDefault();
      const trimmed = value.trim();

      if (!trimmed) {
        return;
      }

      try {
        setError(null);
        await onSend({ prompt: trimmed, mentorMode });
        setValue("");
      } catch (submitError) {
        if (submitError instanceof Error) {
          setError(submitError.message);
        } else {
          setError(t("chat.errors.generic", { defaultValue: copy.errors.generic }));
        }
      }
    },
    [copy.errors.generic, mentorMode, onSend, t, value],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      void handleSubmit();
    }
  };

  const helperText = useMemo(() => {
    if (limitReached) {
      return limitMessage;
    }
    if (isAwaitingResponse) {
      return awaitingMessage;
    }
    return t("chat.composer.mentorHint", { defaultValue: copy.composer.mentorHint });
  }, [awaitingMessage, copy.composer.mentorHint, limitMessage, isAwaitingResponse, limitReached, t]);

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-white p-4 shadow-sm"
    >
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        maxLength={PROMPT_MAX_LENGTH}
        className="min-h-[120px] w-full resize-y rounded-xl border border-border-subtle bg-surface-subtle px-4 py-3 text-sm text-text-primary shadow-inner focus:border-primary focus:outline-none"
        disabled={isDisabled}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
            mentorMode
              ? "border-primary bg-primary-muted text-primary"
              : "border-border-subtle bg-surface-subtle text-text-secondary hover:text-text-primary"
          }`}
          aria-pressed={mentorMode}
          onClick={() => onMentorModeChange(!mentorMode)}
        >
          <span aria-hidden>🎓</span>
          <span>{mentorLabel}</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="text-xs text-text-muted">
            {value.length}/{PROMPT_MAX_LENGTH}
          </span>
          <Button type="submit" variant="primary" isLoading={isSubmitting} disabled={isDisabled}>
            {sendLabel}
          </Button>
        </div>
      </div>

      <p className="text-xs text-text-secondary">{mentorDescription}</p>
      <p className={`text-xs ${limitReached ? "text-danger" : isAwaitingResponse ? "text-primary" : "text-text-secondary"}`}>
        {helperText}
      </p>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </form>
  );
}


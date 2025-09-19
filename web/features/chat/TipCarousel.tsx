"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTranslation } from "react-i18next";

import { useLanguage } from "../../app/providers";
import type { ChatTip } from "./copy";
import { CHAT_COPY } from "./copy";

const DEFAULT_INTERVAL = 5000;

export type TipCarouselProps = {
  items: ChatTip[];
  active: boolean;
  intervalMs?: number;
};

export function TipCarousel({ items, active, intervalMs = DEFAULT_INTERVAL }: TipCarouselProps): JSX.Element | null {
  const { language } = useLanguage();
  const { t } = useTranslation();
  const copy = CHAT_COPY[language];
  const tipsCopy = copy.tips;

  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [items]);

  useEffect(() => {
    if (!active || items.length < 2) {
      return;
    }

    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % items.length);
    }, intervalMs);

    return () => clearInterval(timer);
  }, [active, intervalMs, items.length]);

  const currentTip = items[index];

  const stageLabel = useMemo(() => {
    if (!items.length) {
      return "";
    }

    return t("chat.tips.stage", {
      defaultValue: tipsCopy.stage,
      current: index + 1,
      total: items.length,
    });
  }, [index, items.length, t, tipsCopy.stage]);

  if (!items.length) {
    return null;
  }

  return (
    <section className="relative overflow-hidden rounded-2xl border border-border-subtle bg-white p-5 shadow-sm">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold text-primary">{t("chat.tips.heading", { defaultValue: tipsCopy.heading })}</h2>
          <p className="text-sm text-text-secondary">
            {t("chat.tips.caption", { defaultValue: tipsCopy.caption })}
          </p>
        </div>
        <span className="rounded-full bg-surface-subtle px-3 py-1 text-xs font-semibold text-text-secondary">
          {stageLabel}
        </span>
      </header>

      <div className="relative mt-4 min-h-[120px]">
        <AnimatePresence mode="wait">
          <motion.article
            key={currentTip.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="absolute inset-0 flex flex-col gap-2 rounded-xl bg-surface-subtle px-4 py-3"
            aria-live={active ? "assertive" : "polite"}
          >
            <h3 className="text-base font-semibold text-text-primary">{currentTip.title}</h3>
            <p className="text-sm text-text-secondary">{currentTip.body}</p>
          </motion.article>
        </AnimatePresence>
      </div>

      <div className="mt-4 flex items-center justify-center gap-2">
        {items.map((item, itemIndex) => {
          const isActive = itemIndex === index;
          return (
            <span
              key={item.id}
              className={`h-2 w-2 rounded-full transition ${
                isActive ? "bg-primary" : "bg-border-subtle"
              }`}
            >
              <span className="sr-only">
                {t("chat.tips.stage", {
                  defaultValue: tipsCopy.stage,
                  current: itemIndex + 1,
                  total: items.length,
                })}
              </span>
            </span>
          );
        })}
      </div>
    </section>
  );
}

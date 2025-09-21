"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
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
  const containerRef = useRef<HTMLElement | null>(null);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setIndex(0);
  }, [items]);

  const isPlaying = active && !paused && items.length > 1;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(() => {
      setIndex((current) => (current + 1) % items.length);
    }, intervalMs);
    return () => clearTimeout(timer);
  }, [isPlaying, intervalMs, items.length, index]);

  const currentTip = items[index];

  const prevLabel = language === "kz" ? "Алдыңғы кеңес" : "Предыдущий совет";
  const nextLabel = language === "kz" ? "Келесі кеңес" : "Следующий совет";

  const goPrev = () => setIndex((i) => (i - 1 + items.length) % items.length);
  const goNext = () => setIndex((i) => (i + 1) % items.length);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goNext();
    }
  };

  if (!items.length) return null;

  const hasMultiple = items.length > 1;
  const navButtonBase =
    "flex h-12 w-12 items-center justify-center rounded-full border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  const navButtonEnabled = "border-border-subtle bg-white text-text-primary hover:border-primary hover:text-primary";
  const navButtonDisabled = "cursor-default border-border-subtle bg-surface-subtle text-text-muted";

  const dots = (
    <div className="flex items-center gap-2">
      {items.map((item, itemIndex) => {
        const isActive = itemIndex === index;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setIndex(itemIndex)}
            className={`h-2 rounded-full transition-all ${
              isActive ? "w-10 bg-primary" : "w-4 bg-border-subtle hover:bg-text-muted"
            }`}
          >
            <span className="sr-only">
              {t("chat.tips.stage", {
                defaultValue: tipsCopy.stage,
                current: itemIndex + 1,
                total: items.length,
              })}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <section
      ref={containerRef as any}
      className="relative overflow-hidden rounded-3xl border border-border-subtle bg-gradient-to-br from-white via-white to-surface-subtle shadow-sm"
      role="region"
      aria-roledescription="carousel"
      aria-label={t("chat.tips.heading", { defaultValue: tipsCopy.heading })}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="pointer-events-none absolute inset-0 opacity-60" aria-hidden>
        <div className="absolute left-[-10%] top-[-20%] h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute right-[-18%] bottom-[-30%] h-48 w-48 rounded-full bg-accent/10 blur-3xl" />
      </div>

      {isPlaying ? (
        <motion.div
          key={`progress-${index}-${intervalMs}`}
          className="absolute left-0 top-0 h-1 bg-primary"
          initial={{ width: "0%" }}
          animate={{ width: "100%" }}
          transition={{ duration: intervalMs / 1000, ease: "linear" }}
          aria-hidden
        />
      ) : null}

      <div className="relative flex flex-col items-center gap-8 px-8 py-10 sm:gap-10 sm:px-12">
        <header className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex aspect-square w-16 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-2xl text-primary" aria-hidden>
            💡
          </span>
          <div className="flex flex-col gap-1.5">
            <h2 id="tips-heading" className="text-lg font-semibold text-text-primary sm:text-xl">
              {t("chat.tips.heading", { defaultValue: tipsCopy.heading })}
            </h2>
            <p className="text-sm text-text-secondary">
              {t("chat.tips.caption", { defaultValue: tipsCopy.caption })}
            </p>
          </div>
        </header>

        <div className="w-full max-w-3xl rounded-2xl border border-border-subtle bg-white/90 px-6 py-10 shadow-sm sm:px-12">
          <AnimatePresence mode="wait">
            <motion.article
              key={currentTip.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="flex min-h-[180px] flex-col items-center gap-5 text-center"
              aria-live={active ? "polite" : "off"}
            >
              <h3 className="text-2xl font-semibold text-text-primary sm:text-[26px]">
                {currentTip.title}
              </h3>
              <p className="max-w-2xl text-base leading-relaxed text-text-secondary sm:text-lg">
                {currentTip.body}
              </p>
            </motion.article>
          </AnimatePresence>
        </div>

        {hasMultiple ? (
          <div className="flex items-center gap-4">
            <button
              type="button"
              aria-label={prevLabel}
              onClick={goPrev}
              className={`${navButtonBase} ${hasMultiple ? navButtonEnabled : navButtonDisabled}`}
              disabled={!hasMultiple}
            >
              ‹
            </button>

            {dots}

            <button
              type="button"
              aria-label={nextLabel}
              onClick={goNext}
              className={`${navButtonBase} ${hasMultiple ? navButtonEnabled : navButtonDisabled}`}
              disabled={!hasMultiple}
            >
              ›
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center">{dots}</div>
        )}
      </div>
    </section>
  );
}

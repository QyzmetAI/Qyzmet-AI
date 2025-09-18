import { AnimatePresence, motion } from "framer-motion";
import { type ReactNode } from "react";
import { cn } from "../utils/cn";

export type ToastVariant = "info" | "success" | "warning" | "danger";

export interface ToastProps {
  open: boolean;
  title: string;
  description?: string;
  variant?: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
  icon?: ReactNode;
}

const variantStyles: Record<ToastVariant, string> = {
  info: "border-info bg-info-muted text-info-foreground",
  success: "border-success bg-success-muted text-success-foreground",
  warning: "border-warning bg-warning-muted text-warning-foreground",
  danger: "border-danger bg-danger-muted text-danger-foreground",
};

export function Toast({
  open,
  title,
  description,
  variant = "info",
  actionLabel,
  onAction,
  onClose,
  icon,
}: ToastProps) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.2 }}
          role="status"
          aria-live="assertive"
          className="pointer-events-auto"
        >
          <div
            className={cn(
              "flex w-80 flex-col gap-3 rounded-lg border p-4 shadow-lg",
              variantStyles[variant],
            )}
          >
            <div className="flex items-start gap-3">
              {icon ? <span className="mt-1 inline-flex h-6 w-6 items-center justify-center">{icon}</span> : null}
              <div className="flex-1">
                <p className="text-sm font-semibold leading-5">{title}</p>
                {description ? <p className="mt-1 text-sm text-current/80">{description}</p> : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-transparent text-current transition hover:bg-black/10"
                aria-label="Закрыть уведомление"
              >
                ×
              </button>
            </div>
            {actionLabel ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onAction}
                  className="text-sm font-medium underline-offset-4 transition hover:underline"
                >
                  {actionLabel}
                </button>
              </div>
            ) : null}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

import { Dialog, Transition } from "@headlessui/react";
import { Fragment, type ReactNode } from "react";
import { cn } from "../utils/cn";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeClasses: Record<NonNullable<ModalProps["size"]>, string> = {
  sm: "max-w-content-sm",
  md: "max-w-content-md",
  lg: "max-w-content-lg",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  footer,
  children,
  size = "md",
  className,
}: ModalProps) {
  return (
    <Transition appear show={open} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-200"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-150"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-surface-strong/70 backdrop-blur-sm" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-6">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-200"
              enterFrom="translate-y-4 opacity-0"
              enterTo="translate-y-0 opacity-100"
              leave="ease-in duration-150"
              leaveFrom="translate-y-0 opacity-100"
              leaveTo="translate-y-4 opacity-0"
            >
              <Dialog.Panel
                className={cn(
                  "w-full rounded-lg bg-white p-6 shadow-lg ring-1 ring-border-subtle",
                  sizeClasses[size],
                  className,
                )}
              >
                <div className="flex flex-col gap-4">
                  {icon ? <div className="inline-flex h-12 w-12 items-center justify-center rounded-md bg-primary-muted text-primary">{icon}</div> : null}
                  <div className="flex flex-col gap-2">
                    {title ? (
                      <Dialog.Title className="text-xl font-semibold text-text-primary">{title}</Dialog.Title>
                    ) : null}
                    {description ? (
                      <Dialog.Description className="text-sm text-text-secondary">
                        {description}
                      </Dialog.Description>
                    ) : null}
                  </div>
                  <div className="text-sm text-text-primary">{children}</div>
                </div>
                {footer ? <div className="mt-6 flex flex-wrap items-center justify-end gap-3">{footer}</div> : null}
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
}

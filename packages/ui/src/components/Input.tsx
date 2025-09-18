import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "../utils/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  description?: string;
  error?: string;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      description,
      error,
      leadingIcon,
      trailingIcon,
      className,
      disabled,
      id,
      name,
      ...rest
    },
    ref,
  ) => {
    const hasError = Boolean(error);
    const inputId = id ?? name ?? "input";
    const descriptionId = !hasError && description ? `${inputId}-description` : undefined;
    const errorId = hasError ? `${inputId}-error` : undefined;

    return (
      <label className="flex w-full flex-col gap-1 text-sm text-text-secondary">
        {label ? <span className="font-medium text-text-primary">{label}</span> : null}
        <div className="relative flex items-center">
          {leadingIcon ? (
            <span className="pointer-events-none absolute left-3 inline-flex h-5 w-5 items-center justify-center text-text-muted">
              {leadingIcon}
            </span>
          ) : null}
          <input
            ref={ref}
            id={inputId}
            name={name}
            className={cn(
              "w-full rounded-md border border-border bg-white px-4 py-2.5 text-base text-text-primary shadow-xs",
              "placeholder:text-text-muted transition duration-fast focus:border-primary focus:ring-4 focus:ring-primary-muted/60",
              "disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-text-disabled",
              leadingIcon && "pl-10",
              trailingIcon && "pr-10",
              hasError &&
                "border-danger text-danger focus:border-danger focus:ring-danger/20 placeholder:text-danger/80",
              className,
            )}
            aria-invalid={hasError}
            aria-describedby={errorId ?? descriptionId}
            disabled={disabled}
            {...rest}
          />
          {trailingIcon ? (
            <span className="absolute right-3 inline-flex h-5 w-5 items-center justify-center text-text-muted">
              {trailingIcon}
            </span>
          ) : null}
        </div>
        {description && !hasError ? (
          <span id={descriptionId} className="text-xs text-text-muted">
            {description}
          </span>
        ) : null}
        {hasError ? (
          <span id={errorId} className="text-xs font-medium text-danger">
            {error}
          </span>
        ) : null}
      </label>
    );
  },
);

Input.displayName = "Input";

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "../utils/cn";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  isLoading?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-primary-foreground hover:bg-primary-emphasis focus-visible:outline-primary disabled:bg-primary-muted",
  secondary:
    "bg-surface-subtle text-text-secondary border border-border hover:text-text-primary hover:border-primary focus-visible:outline-primary",
  ghost:
    "bg-transparent text-text-secondary hover:text-primary hover:bg-primary-muted focus-visible:outline-primary",
  danger:
    "bg-danger text-white hover:bg-danger-emphasis focus-visible:outline-danger",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-sm",
  md: "h-10 px-5 text-sm",
  lg: "h-12 px-6 text-base",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      leftIcon,
      rightIcon,
      className,
      children,
      isLoading = false,
      disabled,
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled ?? isLoading;

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors duration-fast",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
          sizeStyles[size],
          variantStyles[variant],
          className,
        )}
        disabled={isDisabled}
        {...props}
      >
        {isLoading && (
          <span
            className="inline-flex h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
            aria-hidden
          />
        )}
        {leftIcon && !isLoading ? <span className="inline-flex h-4 w-4 items-center justify-center">{leftIcon}</span> : null}
        <span className={cn("whitespace-nowrap", isLoading && "opacity-0")}>{children}</span>
        {rightIcon && !isLoading ? (
          <span className="inline-flex h-4 w-4 items-center justify-center">{rightIcon}</span>
        ) : null}
      </button>
    );
  },
);

Button.displayName = "Button";

import type { HTMLAttributes } from "react";

import { cn } from "@qyzmet/ui/src/utils/cn";

type Props = HTMLAttributes<HTMLSpanElement> & {
  count?: number | null;
};

export function UnreadBadge({ count, className, ...props }: Props): JSX.Element | null {
  if (!count || count <= 0) return null;

  return (
    <span
      {...props}
      className={cn(
        "inline-flex min-w-[20px] items-center justify-center rounded-full bg-danger px-1.5 py-0.5 text-[11px] font-semibold text-white",
        className,
      )}
    >
      {count > 99 ? "99+" : String(count)}
    </span>
  );
}


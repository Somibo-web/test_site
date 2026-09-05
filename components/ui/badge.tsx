import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: "default" | "ok" | "warn" | "bad" | "muted" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
        variant === "default" && "bg-primary-50 text-primary-900",
        variant === "ok" && "bg-benefic-bg text-benefic",
        variant === "warn" && "bg-accent-100 text-accent-600",
        variant === "bad" && "bg-afflicted-bg text-afflicted",
        variant === "muted" && "bg-neutral-status-bg text-neutral-status-fg",
        className
      )}
      {...props}
    />
  );
}

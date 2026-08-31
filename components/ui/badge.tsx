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
        variant === "default" && "bg-indigo-50 text-indigo-800",
        variant === "ok" && "bg-emerald-50 text-emerald-700",
        variant === "warn" && "bg-amber-50 text-amber-700",
        variant === "bad" && "bg-rose-50 text-rose-700",
        variant === "muted" && "bg-neutral-100 text-neutral-600",
        className
      )}
      {...props}
    />
  );
}

import * as React from "react";
import { cn } from "@/lib/utils";

export function Alert({
  className,
  variant = "info",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { variant?: "info" | "warn" | "error" }) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border px-4 py-3 text-sm leading-relaxed",
        variant === "info" && "border-indigo-200 bg-indigo-50 text-indigo-900",
        variant === "warn" && "border-amber-200 bg-amber-50 text-amber-900",
        variant === "error" && "border-rose-200 bg-rose-50 text-rose-900",
        className
      )}
      {...props}
    />
  );
}

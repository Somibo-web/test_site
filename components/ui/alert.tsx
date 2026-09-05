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
        variant === "info" && "border-primary-100 bg-primary-50 text-primary-900",
        variant === "warn" && "border-accent-100 bg-accent-100 text-accent-600",
        variant === "error" && "border-afflicted-bg bg-afflicted-bg text-afflicted",
        className
      )}
      {...props}
    />
  );
}

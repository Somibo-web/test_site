import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none",
          size === "default" ? "h-10 px-4" : "h-8 px-3 text-xs",
          variant === "default" && "bg-primary-900 text-white hover:bg-primary-700",
          variant === "outline" && "border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50",
          variant === "ghost" && "text-neutral-700 hover:bg-neutral-100",
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

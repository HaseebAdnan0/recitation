"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "gold" | "emerald" | "danger";
type Size = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-white text-black hover:bg-white/90 disabled:bg-white/40 disabled:text-black/50",
  secondary:
    "bg-surface-2 text-fg border border-border hover:border-border-strong hover:bg-white/5",
  ghost: "text-muted hover:text-fg hover:bg-white/5",
  gold: "bg-gold/90 text-black hover:bg-gold disabled:bg-gold/30 disabled:text-black/40",
  emerald: "bg-emerald text-black hover:bg-emerald/90 disabled:bg-emerald/30",
  danger: "bg-red-500/90 text-white hover:bg-red-500",
};

const SIZES: Record<Size, string> = {
  sm: "h-8 px-3 text-xs rounded-lg gap-1.5",
  md: "h-10 px-4 text-sm rounded-xl gap-2",
  lg: "h-12 px-6 text-sm rounded-xl gap-2",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", className, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-colors outline-none",
        "focus-visible:ring-2 focus-visible:ring-emerald/60 disabled:cursor-not-allowed",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
});

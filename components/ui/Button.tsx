"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "gold" | "emerald" | "danger" | "onWhite";
type Size = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-white text-black hover:bg-white/90 disabled:bg-surface-2 disabled:text-muted disabled:ring-1 disabled:ring-inset disabled:ring-border",
  secondary:
    "bg-surface-2 text-fg border border-border hover:border-border-strong hover:bg-white/5",
  ghost: "text-muted hover:text-fg hover:bg-white/5",
  gold: "bg-gold text-black hover:bg-gold/90 disabled:bg-surface-2 disabled:text-muted disabled:ring-1 disabled:ring-inset disabled:ring-border",
  emerald: "bg-emerald text-black hover:bg-emerald/90 disabled:bg-surface-2 disabled:text-muted disabled:ring-1 disabled:ring-inset disabled:ring-border",
  danger: "bg-red-500/90 text-white hover:bg-red-500",
  onWhite: "bg-black text-white hover:bg-black/85 disabled:bg-black/10 disabled:text-black/65",
};

const SIZES: Record<Size, string> = {
  sm: "h-8 px-3 text-xs rounded-lg gap-1.5",
  md: "h-10 px-4 text-sm rounded-xl gap-2",
  lg: "h-12 px-6 text-sm rounded-xl gap-2",
};

/** Button looks for links that navigate. */
export function buttonClass({
  variant = "secondary",
  size = "md",
  className,
}: Pick<ButtonProps, "variant" | "size" | "className">): string {
  return cn(
    "inline-flex items-center justify-center font-medium transition-colors outline-none",
    "focus-visible:ring-2 focus-visible:ring-emerald/60 disabled:cursor-not-allowed",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, className, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={buttonClass({ variant, size, className })}
      {...props}
    />
  );
});

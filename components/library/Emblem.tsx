import { cn } from "@/lib/utils";

/**
 * Small crescent + book emblem for the library hero.
 * Emerald crescent over a gold open-book glyph, framed in a subtle ring.
 */
export function Emblem({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex h-16 w-16 items-center justify-center rounded-2xl",
        "border border-border-strong bg-surface shadow-inner",
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-0 rounded-2xl bg-emerald/10 blur-md" />
      <svg
        width="34"
        height="34"
        viewBox="0 0 48 48"
        fill="none"
        className="relative"
        aria-hidden
      >
        {/* Crescent */}
        <path
          d="M30 8a16 16 0 1 0 0 32 13 13 0 1 1 0-32Z"
          fill="var(--color-emerald)"
          fillOpacity="0.9"
        />
        {/* Open book */}
        <path
          d="M10 30c4-2.4 8-2.4 12 0 4-2.4 8-2.4 12 0v8c-4-2.4-8-2.4-12 0-4-2.4-8-2.4-12 0v-8Z"
          fill="none"
          stroke="var(--color-gold)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M22 30v8"
          stroke="var(--color-gold)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

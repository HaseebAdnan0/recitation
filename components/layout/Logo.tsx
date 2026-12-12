import { cn } from "@/lib/utils";

const PETAL_COUNT = 8;
const PETALS = Array.from({ length: PETAL_COUNT }, (_, i) => {
  const angle = (i * 2 * Math.PI) / PETAL_COUNT;
  return { cx: (32 + 18 * Math.cos(angle)).toFixed(2), cy: (32 + 18 * Math.sin(angle)).toFixed(2) };
});

/** The end-of-ayah rosette with a play button. Keep in step with app/icon.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="5 5 54 54" aria-hidden className={className}>
      <g className="fill-gold">
        <circle cx="32" cy="32" r="20" />
        {PETALS.map((petal) => (
          <circle key={`${petal.cx},${petal.cy}`} {...petal} r="8" />
        ))}
      </g>
      <circle cx="32" cy="32" r="18" className="fill-none stroke-bg" strokeWidth="1.75" />
      <path d="M27 22.5 43 32 27 41.5Z" className="fill-bg stroke-bg" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/** Rosette mark and "AyahTV" wordmark. */
export function Logo({ className }: { className?: string }) {
  return (
    <span dir="ltr" className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark className="h-7 w-7 shrink-0" />
      <span className="text-lg font-semibold tracking-tight text-fg">
        Ayah<span className="ms-px text-gold">TV</span>
      </span>
    </span>
  );
}

"use client";

import { cn } from "@/lib/utils";

// ─── Eyebrow label ───────────────────────────────────────────────────────
export function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("label-eyebrow", className)}>{children}</div>;
}

// ─── Slider ──────────────────────────────────────────────────────────────
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  label?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-2">
      {label && (
        <Eyebrow className="flex justify-between">
          {label}
          {suffix !== undefined && (
            <span className="tabular-nums text-faint">
              {value}
              {suffix}
            </span>
          )}
        </Eyebrow>
      )}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={cn(
          "w-full h-1 cursor-pointer appearance-none rounded-full bg-white/10",
          "accent-emerald outline-none focus-visible:ring-2 focus-visible:ring-emerald/40",
          "[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4",
          "[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow",
          "[&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-0",
        )}
      />
    </div>
  );
}

// ─── Toggle switch ───────────────────────────────────────────────────────
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
}) {
  return (
    <div className="flex items-center justify-between">
      {label && <Eyebrow>{label}</Eyebrow>}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          // Flexbox lays the knob out in flow (no absolute positioning), so its
          // travel is exactly content-width − knob-width and can't depend on the
          // button's default padding or the spacing scale. border-2 supplies the
          // 2px inset on every side: track 44px − 4px border = 40px content,
          // knob 20px ⇒ translate-x-5 (20px) lands it flush on the end side.
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 outline-none transition-colors",
          "focus-visible:ring-2 focus-visible:ring-emerald/50",
          checked
            ? "border-transparent bg-emerald"
            : "border-border-strong bg-surface-2",
        )}
      >
        <span
          className={cn(
            "pointer-events-none inline-block h-5 w-5 rounded-full shadow-sm transition-transform",
            checked ? "translate-x-5 bg-white rtl:-translate-x-5" : "translate-x-0 bg-faint",
          )}
        />
      </button>
    </div>
  );
}

// ─── Segmented control ───────────────────────────────────────────────────
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: Array<{ value: T; label: React.ReactNode; sub?: string }>;
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-2", className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              "flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-xs transition-colors",
              "outline-none focus-visible:ring-2 focus-visible:ring-emerald/40",
              active
                ? "border-emerald/60 bg-emerald/10 text-emerald"
                : "border-border bg-surface text-muted hover:text-fg hover:border-border-strong",
            )}
          >
            {o.label}
            {o.sub && <span className="text-xs text-faint">{o.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ─── Tabs (text row) ─────────────────────────────────────────────────────
export function Tabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-xl border border-border bg-surface p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              "flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              "outline-none focus-visible:ring-2 focus-visible:ring-emerald/40",
              active ? "bg-white/15 text-fg" : "text-muted hover:text-fg",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

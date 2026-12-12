"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { cn } from "@/lib/utils";

/**
 * Guided spotlight tour modeled after a step-by-step interactive walkthrough.
 * Each step highlights a real control on the page via its `data-tour` attribute
 * so the spotlight always stays aligned with the live layout.
 */
export interface TourStep {
  /** Value of the target element's `data-tour` attribute. */
  target: string;
  title: string;
  body: string;
}

const PADDING = 8;
const GAP = 14;
const CARD_WIDTH = 320;
const CARD_EST_HEIGHT = 185;

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** True when this browser already finished or dismissed the tour. */
export function tourSeen(key: string): boolean {
  try {
    return localStorage.getItem(key) === "done";
  } catch {
    return true;
  }
}

export function markTourSeen(key: string): void {
  try {
    localStorage.setItem(key, "done");
  } catch {
    /* ignore storage errors in private browsing */
  }
}

/** Help (?) icon button to open or replay the guided tour at any time. */
export function HelpTourButton({
  onClick,
  label,
  showLabel = true,
  className,
}: {
  onClick: () => void;
  label: string;
  showLabel?: boolean;
  className?: string;
}) {
  const t = useTranslator();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("tour.open")}
      title={t("tour.name")}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-gold/60 hover:text-fg",
        !showLabel && "h-8 w-8 justify-center p-0",
        className,
      )}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <path d="M12 17h.01" />
      </svg>
      {showLabel && <span>{label}</span>}
    </button>
  );
}

export function GuidedTour({
  steps,
  open,
  onClose,
  onEnterStep,
  storageKey,
  label,
}: {
  steps: TourStep[];
  open: boolean;
  onClose: () => void;
  /** Runs before measuring a step so the page can switch tabs or reveal the target. */
  onEnterStep?: (target: string) => void;
  storageKey: string;
  label?: string;
}) {
  const t = useTranslator();
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const step = steps[index];

  // Reset to step 0 whenever the tour opens.
  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => setIndex(0));
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  // Let the parent switch tabs or expand panels before measuring the target.
  useEffect(() => {
    if (open && step) onEnterStep?.(step.target);
  }, [open, step, onEnterStep]);

  const measure = useCallback(() => {
    if (!step) return;
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
    if (!el) {
      setBox(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setBox(null);
      return;
    }
    setBox({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step]);

  useLayoutEffect(() => {
    if (!open || !step) return;
    const settle = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      measure();
    };
    const timer = window.setTimeout(settle, 80);
    const tracker = window.setInterval(measure, 150);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(tracker);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step, measure]);

  const finish = useCallback(() => {
    markTourSeen(storageKey);
    onClose();
  }, [storageKey, onClose]);

  const next = useCallback(() => {
    if (index >= steps.length - 1) finish();
    else setIndex((i) => i + 1);
  }, [index, steps.length, finish]);

  const back = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finish, next, back]);

  if (!open || !step) return null;

  const isLast = index === steps.length - 1;
  const viewportH = typeof window === "undefined" ? 800 : window.innerHeight;
  const viewportW = typeof window === "undefined" ? 1200 : window.innerWidth;

  // Smart placement: prefer below, flip above when near the bottom, or place
  // beside tall sidebars so the card never hides the highlighted control.
  let cardTop = Math.max(16, viewportH / 2 - CARD_EST_HEIGHT / 2);
  let cardLeft = Math.max(16, viewportW / 2 - CARD_WIDTH / 2);

  if (box) {
    const spaceBelow = viewportH - (box.top + box.height + GAP);
    const spaceAbove = box.top - GAP;
    const spaceLeft = box.left - GAP;
    const spaceRight = viewportW - (box.left + box.width + GAP);

    if (spaceBelow >= CARD_EST_HEIGHT) {
      cardTop = box.top + box.height + GAP;
      cardLeft = Math.min(
        Math.max(16, box.left + box.width / 2 - CARD_WIDTH / 2),
        viewportW - CARD_WIDTH - 16,
      );
    } else if (spaceAbove >= CARD_EST_HEIGHT) {
      cardTop = Math.max(16, box.top - GAP - CARD_EST_HEIGHT);
      cardLeft = Math.min(
        Math.max(16, box.left + box.width / 2 - CARD_WIDTH / 2),
        viewportW - CARD_WIDTH - 16,
      );
    } else if (spaceLeft >= CARD_WIDTH + 16) {
      cardLeft = box.left - GAP - CARD_WIDTH;
      cardTop = Math.min(
        Math.max(16, box.top + box.height / 2 - CARD_EST_HEIGHT / 2),
        viewportH - CARD_EST_HEIGHT - 16,
      );
    } else if (spaceRight >= CARD_WIDTH + 16) {
      cardLeft = box.left + box.width + GAP;
      cardTop = Math.min(
        Math.max(16, box.top + box.height / 2 - CARD_EST_HEIGHT / 2),
        viewportH - CARD_EST_HEIGHT - 16,
      );
    } else {
      cardTop = Math.max(16, Math.min(viewportH - CARD_EST_HEIGHT - 16, box.top + 16));
      cardLeft = Math.max(16, viewportW / 2 - CARD_WIDTH / 2);
    }
  }

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={label ?? t("tour.name")}>
      {/* Spotlight cutout via giant outer box-shadow so the rest of the screen dims. */}
      {box ? (
        <div
          className="pointer-events-none absolute rounded-2xl ring-2 ring-gold transition-all duration-200"
          style={{
            top: Math.max(4, box.top - PADDING),
            left: Math.max(4, box.left - PADDING),
            width: Math.min(viewportW - 8, box.width + PADDING * 2),
            height: Math.min(viewportH - 8, box.height + PADDING * 2),
            boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.74)",
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/75" />
      )}

      {/* Clicking outside advances the tour cleanly without triggering underlying controls. */}
      <div className="absolute inset-0" onClick={next} />

      <div
        className="absolute w-[320px] max-w-[calc(100vw-32px)] rounded-2xl border border-gold/40 bg-bg-soft p-4 shadow-2xl transition-all duration-200"
        style={{ top: cardTop, left: cardLeft }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="font-display text-base font-medium text-fg">{step.title}</p>
          <button
            type="button"
            onClick={finish}
            className="shrink-0 rounded-md p-1 text-faint transition-colors hover:text-fg"
            aria-label={t("tour.close")}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed text-muted">{step.body}</p>

        {/* Progress dots */}
        <div className="mt-3 flex items-center gap-1">
          {steps.map((s, i) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={t("tour.goToStep", { step: i + 1 })}
              className={cn(
                "h-1.5 rounded-full transition-all",
                i === index ? "w-5 bg-gold" : "w-1.5 bg-white/20 hover:bg-white/40",
              )}
            />
          ))}
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <span className="text-xs tabular-nums text-faint">
            {t("tour.progress", { step: index + 1, total: steps.length })}
          </span>
          <div className="flex items-center gap-2">
            {index > 0 ? (
              <button
                type="button"
                onClick={back}
                className="rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted transition-colors hover:text-fg"
              >
                {t("common.back")}
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="rounded-full px-2.5 py-1 text-xs text-faint transition-colors hover:text-fg"
              >
                {t("common.skip")}
              </button>
            )}
            <button
              type="button"
              onClick={next}
              className="rounded-full bg-gold px-3.5 py-1 text-xs font-medium text-black transition-opacity hover:opacity-90"
            >
              {t(isLast ? "common.done" : "common.next")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

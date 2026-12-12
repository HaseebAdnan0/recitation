"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { dayLabel, passagesLabel, type HaramPrayer } from "@/lib/recordings/haramain/prayer";
import { RECORDING_RECITERS } from "@/lib/recordings/types";

/** The last few prayers from Makkah and Madinah. Nothing at all when they are unavailable. */
export function TodayStrip() {
  const [prayers, setPrayers] = useState<HaramPrayer[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/recordings/today", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { prayers: [] }))
      .then((data: { prayers: HaramPrayer[] }) => setPrayers(data.prayers))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (prayers.length === 0) return null;

  return (
    <section aria-labelledby="today-heading" className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="today-heading" className="text-base font-semibold text-fg">
          Latest from the Haram
        </h3>
        <Link href="/today" className="text-sm text-muted underline underline-offset-2 hover:text-fg">
          See all
        </Link>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {prayers.map(({ recording, date, passages }) => (
          <li key={recording.id}>
            <Link
              href="/today"
              className="block h-full rounded-xl border border-border bg-surface-2 px-3 py-2 transition-colors hover:border-border-strong"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-medium text-fg">{recording.title}</span>
                <span className="shrink-0 text-xs text-muted">{dayLabel(date, "short")}</span>
              </div>
              <div className="truncate text-xs text-muted">
                {[RECORDING_RECITERS[recording.reciter], passagesLabel(passages)].filter(Boolean).join(", ")}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

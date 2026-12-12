"use client";

import { EntryButton } from "@/components/videos/EntryButton";
import type { CalendarEntry } from "@/lib/content-plan/calendar";

/** The month's videos day by day, on small screens. */
export function VideoList({
  month,
  entriesByDay,
  onOpen,
}: {
  month: Date;
  entriesByDay: Map<string, CalendarEntry[]>;
  onOpen: (entry: CalendarEntry) => void;
}) {
  const days = [...entriesByDay].filter(([, [first]]) => {
    const date = new Date(first.at);
    return date.getMonth() === month.getMonth() && date.getFullYear() === month.getFullYear();
  });
  return (
    <div className="space-y-4 md:hidden">
      {days.length === 0 && <p className="text-sm text-muted">No videos this month.</p>}
      {days.map(([day, entries]) => (
        <div key={day} className="space-y-1.5">
          <h3 className="label-eyebrow">
            {new Date(entries[0].at).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })}
          </h3>
          {entries.map((entry) => (
            <EntryButton key={entry.id} entry={entry} onOpen={() => onOpen(entry)} />
          ))}
        </div>
      ))}
    </div>
  );
}

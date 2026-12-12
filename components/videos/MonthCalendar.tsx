"use client";

import { useState } from "react";
import { EntryButton } from "@/components/videos/EntryButton";
import { dayKey, type CalendarEntry } from "@/lib/content-plan/calendar";
import type { PlanItem } from "@/lib/content-plan/types";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** A month of videos on wide screens. Planned ones can be dragged to another day. */
export function MonthCalendar({
  month,
  days,
  entriesByDay,
  onAdd,
  onOpen,
  onMove,
}: {
  month: Date;
  days: Date[];
  entriesByDay: Map<string, CalendarEntry[]>;
  onAdd: (day: string) => void;
  onOpen: (entry: CalendarEntry) => void;
  onMove: (item: PlanItem, day: string) => void;
}) {
  const [dragged, setDragged] = useState<PlanItem | null>(null);
  const [overDay, setOverDay] = useState<string | null>(null);
  const today = dayKey(new Date());

  function endDrag() {
    setDragged(null);
    setOverDay(null);
  }

  return (
    <div className="hidden overflow-hidden rounded-xl border border-border md:block">
      <div className="grid grid-cols-7 border-b border-border bg-surface text-xs text-muted">
        {WEEKDAYS.map((name) => (
          <div key={name} className="px-2 py-1.5">
            {name}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-px bg-border">
        {days.map((date) => {
          const day = dayKey(date);
          return (
            <div
              key={day}
              onDragOver={(e) => {
                if (!dragged) return;
                e.preventDefault();
                setOverDay(day);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragged) onMove(dragged, day);
                endDrag();
              }}
              className={cn("min-h-28 min-w-0 space-y-1 p-1.5", overDay === day ? "bg-surface-2" : "bg-bg-soft")}
            >
              <button
                type="button"
                onClick={() => onAdd(day)}
                aria-label={`Plan a video on ${date.toLocaleDateString("en", { dateStyle: "long" })}`}
                className={cn(
                  "flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs tabular-nums outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-emerald/60",
                  date.getMonth() === month.getMonth() ? "text-fg" : "text-faint",
                  day === today && "bg-emerald/15 text-emerald",
                )}
              >
                {date.getDate()}
              </button>
              {entriesByDay.get(day)?.map((entry) => (
                <div
                  key={entry.id}
                  draggable={entry.kind === "plan"}
                  onDragStart={(e) => {
                    if (entry.kind !== "plan") return;
                    e.dataTransfer.setData("text/plain", entry.id);
                    setDragged(entry.item);
                  }}
                  onDragEnd={endDrag}
                >
                  <EntryButton entry={entry} isCompact onOpen={() => onOpen(entry)} />
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

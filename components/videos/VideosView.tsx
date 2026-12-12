"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/controls";
import { PageSpinner } from "@/components/ui/Modal";
import { MarkPostedDialog } from "@/components/videos/MarkPostedDialog";
import { MonthCalendar } from "@/components/videos/MonthCalendar";
import { PlanItemDialog } from "@/components/videos/PlanItemDialog";
import { PostedVideoDialog } from "@/components/videos/PostedVideoDialog";
import { VideoList } from "@/components/videos/VideoList";
import { WhatWorks } from "@/components/videos/WhatWorks";
import {
  calendarEntries,
  dayKey,
  groupByDay,
  monthDays,
  monthFrom,
  moveToDay,
  type CalendarEntry,
} from "@/lib/content-plan/calendar";
import { changePlanItem, listVideos } from "@/lib/content-plan/client";
import type { PlanItem, PostedVideo } from "@/lib/content-plan/types";
import { messageOf } from "@/lib/request-json";

type Tab = "calendar" | "numbers";

type Dialog =
  | { name: "plan"; item: PlanItem | null; day: string }
  | { name: "mark-posted"; item: PlanItem | null }
  | { name: "posted"; video: PostedVideo };

const TABS: Array<{ value: Tab; label: string }> = [
  { value: "calendar", label: "Calendar" },
  { value: "numbers", label: "What works" },
];

/** Planned and posted videos by month, and how the posted ones do. */
export function VideosView() {
  const [tab, setTab] = useState<Tab>("calendar");
  const [month, setMonth] = useState(() => monthFrom(new Date(), 0));
  const [videos, setVideos] = useState<{ items: PlanItem[]; posted: PostedVideo[] } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const days = useMemo(() => monthDays(month), [month]);

  useEffect(() => {
    let current = true;
    const last = days[days.length - 1];
    const until = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
    listVideos(days[0].toISOString(), until.toISOString())
      .then((found) => {
        if (!current) return;
        setVideos(found);
        setError(null);
      })
      .catch((err) => current && setError(messageOf(err)));
    return () => {
      current = false;
    };
  }, [days, version]);

  const reload = useCallback(() => setVersion((n) => n + 1), []);
  const closeDialog = () => setDialog(null);

  function finishDialog() {
    closeDialog();
    reload();
  }

  async function move(item: PlanItem, day: string) {
    if (dayKey(item.postAt) === day) return;
    try {
      await changePlanItem(item.id, { postAt: moveToDay(item.postAt, day) });
      reload();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  const openEntry = (entry: CalendarEntry) =>
    setDialog(
      entry.kind === "plan"
        ? { name: "plan", item: entry.item, day: dayKey(entry.at) }
        : { name: "posted", video: entry.video },
    );

  const entriesByDay = useMemo(
    () => groupByDay(videos ? calendarEntries(videos.items, videos.posted) : []),
    [videos],
  );

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-5 pb-24 pt-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl text-fg">Videos</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Tabs options={TABS} value={tab} onChange={setTab} />
          <Button size="sm" variant="secondary" onClick={() => setDialog({ name: "mark-posted", item: null })}>
            Add posted video
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setDialog({ name: "plan", item: null, day: dayKey(new Date()) })}
          >
            Plan video
          </Button>
        </div>
      </div>

      {error && <FormError>{error}</FormError>}
      {!videos && !error && <PageSpinner />}

      {videos && tab === "calendar" && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="min-w-36 text-base font-medium text-fg">
              {month.toLocaleDateString("en", { month: "long", year: "numeric" })}
            </h2>
            <Button size="sm" variant="ghost" aria-label="Previous month" onClick={() => setMonth(monthFrom(month, -1))}>
              ‹
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMonth(monthFrom(new Date(), 0))}>
              Today
            </Button>
            <Button size="sm" variant="ghost" aria-label="Next month" onClick={() => setMonth(monthFrom(month, 1))}>
              ›
            </Button>
          </div>
          <MonthCalendar
            month={month}
            days={days}
            entriesByDay={entriesByDay}
            onAdd={(day) => setDialog({ name: "plan", item: null, day })}
            onOpen={openEntry}
            onMove={(item, day) => void move(item, day)}
          />
          <VideoList month={month} entriesByDay={entriesByDay} onOpen={openEntry} />
        </section>
      )}
      {videos && tab === "numbers" && <WhatWorks posted={videos.posted} onRead={reload} />}

      {dialog?.name === "plan" && (
        <PlanItemDialog
          item={dialog.item}
          day={dialog.day}
          onClose={closeDialog}
          onDone={finishDialog}
          onMarkPosted={(item) => setDialog({ name: "mark-posted", item })}
        />
      )}
      {dialog?.name === "mark-posted" && (
        <MarkPostedDialog item={dialog.item} onClose={closeDialog} onDone={finishDialog} />
      )}
      {dialog?.name === "posted" && (
        <PostedVideoDialog video={dialog.video} onClose={closeDialog} onDone={finishDialog} />
      )}
    </main>
  );
}

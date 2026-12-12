"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "@/components/auth/SessionProvider";
import { Button, buttonClass } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { MessageText } from "@/components/ui/MessageText";
import { Modal } from "@/components/ui/Modal";
import { PlanTag } from "@/components/ui/PlanTag";
import { TranslationChecklist } from "@/components/studio/TranslationChecklist";
import { useBatchExport, type UseBatchExport } from "@/hooks/useBatchExport";
import { canSplit, countAyahs, MAX_BATCH_VIDEOS, planJobs } from "@/lib/batch/jobs";
import type { BatchItem } from "@/lib/batch/queue";
import type { VideoFile } from "@/lib/batch/video-files";
import { planAllows } from "@/lib/plans/plans";
import type { VideoContent } from "@/lib/render/assemble-video";
import type { ExportInput } from "@/lib/render/exporter";
import type { AspectRatio } from "@/lib/types";
import { cn } from "@/lib/utils";

const SIZES: AspectRatio[] = ["16:9", "9:16", "1:1", "4:5"];
const AYAHS_PER_VIDEO = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20];
const ONE_VIDEO = "all";
const LABEL = "Bulk export";

/** The label, shorter where the top bar is narrow. */
function ShortLabel() {
  return (
    <span>
      Bulk<span className="max-sm:sr-only"> export</span>
    </span>
  );
}

interface BatchExportProps {
  /** The video as it would be exported now, or null while it loads. */
  getStyle: () => ExportInput | null;
  content: VideoContent;
  disabled: boolean;
}

/** Makes the open project in several sizes, in several languages, or as several videos, and downloads them. */
export function BatchExport({ getStyle, content, disabled }: BatchExportProps) {
  const { user, loading } = useSession();
  const [open, setOpen] = useState(false);
  const batch = useBatchExport();
  const { items, isRunning } = batch;

  const isAllowed = planAllows(user?.plan ?? "free", "bulkVideos");
  if (!isAllowed && !loading) {
    return (
      <Link href="/pricing" className={buttonClass({ size: "sm" })}>
        <ShortLabel />
        <PlanTag feature="bulkVideos" />
      </Link>
    );
  }

  const doneCount = items.filter(({ status }) => status === "done").length;
  return (
    <>
      <Button variant="secondary" size="sm" disabled={loading || (disabled && items.length === 0)} onClick={() => setOpen(true)}>
        {isRunning ? `${doneCount} of ${items.length} made` : <ShortLabel />}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={LABEL} className="overflow-visible">
        {items.length > 0 ? <BatchProgress batch={batch} /> : <BatchSetup getStyle={getStyle} content={content} onStart={batch.start} />}
      </Modal>
    </>
  );
}

function BatchSetup({
  getStyle,
  content,
  onStart,
}: Pick<BatchExportProps, "getStyle" | "content"> & { onStart: UseBatchExport["start"] }) {
  const { segments, sources } = content;
  const [sizes, setSizes] = useState<AspectRatio[]>(() => {
    const current = getStyle()?.config.aspectRatio;
    return current ? [current] : [];
  });
  const [translationIds, setTranslationIds] = useState<number[] | undefined>(() => {
    const config = getStyle()?.config;
    return config?.showTranslation ? [config.translationId] : undefined;
  });
  const [split, setSplit] = useState(ONE_VIDEO);

  const ayahsPerVideo = split === ONE_VIDEO ? null : Number(split);
  const jobs = planJobs(segments, {
    sizes: SIZES.filter((size) => sizes.includes(size)),
    ayahsPerVideo,
    translationIds,
  });
  const isTooMany = jobs.length > MAX_BATCH_VIDEOS;

  function toggle(size: AspectRatio) {
    setSizes((chosen) => (chosen.includes(size) ? chosen.filter((other) => other !== size) : [...chosen, size]));
  }

  function start() {
    const style = getStyle();
    if (style) onStart(jobs, style, content);
  }

  return (
    <div className="space-y-4 p-5">
      <div role="group" aria-label="Sizes" className="grid grid-cols-4 gap-2">
        {SIZES.map((size) => {
          const isChosen = sizes.includes(size);
          return (
            <button
              key={size}
              type="button"
              aria-pressed={isChosen}
              onClick={() => toggle(size)}
              className={cn(
                "rounded-xl border py-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-emerald/40",
                isChosen
                  ? "border-emerald/60 bg-emerald/10 text-emerald"
                  : "border-border bg-surface text-muted hover:border-border-strong hover:text-fg",
              )}
            >
              {size}
            </button>
          );
        })}
      </div>
      {translationIds && <TranslationChecklist value={translationIds} onChange={setTranslationIds} />}
      <div className="flex items-center gap-2">
        {canSplit(segments, sources) && (
          <Dropdown
            label="Split"
            className="min-w-0 flex-1"
            options={[
              { value: ONE_VIDEO, label: "All ayahs in one video" },
              ...AYAHS_PER_VIDEO.filter((count) => count < countAyahs(segments)).map((count) => ({
                value: String(count),
                label: count === 1 ? "One video per ayah" : `One video every ${count} ayahs`,
              })),
            ]}
            value={split}
            onChange={setSplit}
          />
        )}
        <Button variant="primary" className="ms-auto shrink-0" disabled={jobs.length === 0 || isTooMany} onClick={start}>
          {jobs.length === 1 ? "Make 1 video" : `Make ${jobs.length} videos`}
        </Button>
      </div>
      {isTooMany && <p className="text-xs text-gold">Up to {MAX_BATCH_VIDEOS} videos at a time.</p>}
    </div>
  );
}

export function BatchProgress({ batch }: { batch: UseBatchExport }) {
  const { items, isRunning, cancelAll, clear } = batch;
  const doneCount = items.filter(({ status }) => status === "done").length;
  return (
    <div>
      <ul className="max-h-[60dvh] divide-y divide-border overflow-y-auto">
        {items.map((item) => (
          <BatchRow key={item.job.id} item={item} batch={batch} />
        ))}
      </ul>
      <div className="flex items-center justify-between border-t border-border px-5 py-3">
        <span aria-live="polite" className="text-xs text-muted">
          {doneCount} of {items.length} made
        </span>
        <Button size="sm" variant="secondary" onClick={isRunning ? cancelAll : clear}>
          {isRunning ? "Cancel all" : "New batch"}
        </Button>
      </div>
    </div>
  );
}

function statusText({ status, progress, video }: BatchItem): string {
  switch (status) {
    case "waiting":
      return "Waiting";
    case "rendering":
      return `${Math.round(progress * 100)}%`;
    case "done":
      return video ? "Done" : "Downloaded";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
  }
}

function BatchRow({
  item,
  batch: { cancel, retry, save },
}: {
  item: BatchItem<VideoFile>;
  batch: Pick<UseBatchExport, "cancel" | "retry" | "save">;
}) {
  const { job, status, progress, error, video } = item;
  const name = [job.label, job.language, job.aspectRatio].filter(Boolean).join(", ");
  return (
    <li className="relative flex items-center gap-3 px-5 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-fg">{job.label}</p>
        {job.language && <p className="truncate text-xs text-muted">{job.language}</p>}
        {error && <p className="text-xs text-red-300"><MessageText text={error} /></p>}
      </div>
      <span className="shrink-0 text-xs tabular-nums text-muted">{job.aspectRatio}</span>
      <span
        className={cn(
          "w-20 shrink-0 text-end text-xs tabular-nums",
          status === "done" ? "text-emerald" : status === "failed" ? "text-red-300" : "text-muted",
        )}
      >
        {statusText(item)}
      </span>
      <div className="flex w-20 shrink-0 justify-end">
        {status === "waiting" || status === "rendering" ? (
          <Button size="sm" variant="ghost" aria-label={`Cancel ${name}`} onClick={() => cancel(job.id)}>
            Cancel
          </Button>
        ) : video ? (
          <Button size="sm" variant="secondary" aria-label={`Save ${name}`} onClick={() => void save(item)}>
            Save
          </Button>
        ) : (
          <Button size="sm" variant="secondary" aria-label={`Make ${name} again`} onClick={() => retry(job.id)}>
            {status === "done" ? "Remake" : "Retry"}
          </Button>
        )}
      </div>
      {status === "rendering" && (
        <span
          className="absolute bottom-0 start-0 h-0.5 bg-emerald transition-[width] duration-200"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      )}
    </li>
  );
}

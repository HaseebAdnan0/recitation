"use client";

import { useMemo, useState } from "react";
import { ClipLengthPicker, DEFAULT_CLIP_LENGTH } from "@/components/clips/ClipLengthPicker";
import { BatchProgress } from "@/components/studio/BatchExport";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/controls";
import { Modal, Spinner } from "@/components/ui/Modal";
import { PlanButton } from "@/components/ui/PlanButton";
import { useBatchExport } from "@/hooks/useBatchExport";
import { jobsForVideos, type BatchJob } from "@/lib/batch/jobs";
import type { FeatureTrack } from "@/lib/clips/features";
import { listenToSource } from "@/lib/clips/listen-to-source";
import type { ClipLength } from "@/lib/clips/score";
import { findShorts } from "@/lib/clips/shorts";
import type { VideoContent } from "@/lib/render/assemble-video";
import type { ExportInput } from "@/lib/render/exporter";
import { useStudio } from "@/lib/store";
import type { AspectRatio, Ayah } from "@/lib/types";
import { formatDuration } from "@/lib/utils";

const SHORT_SIZE: AspectRatio = "9:16";

interface MakeShortsProps {
  /** The video as it would be exported now, or null while it loads. */
  getStyle: () => ExportInput | null;
  content: VideoContent;
  ayahsBySurah: ReadonlyMap<number, Ayah[]> | null;
  disabled: boolean;
}

/** Picks vertical clips from the open project, with its own timings. */
export function MakeShorts({ getStyle, content, ayahsBySurah, disabled }: MakeShortsProps) {
  const [open, setOpen] = useState(false);
  const batch = useBatchExport();
  const { items, isRunning } = batch;
  const doneCount = items.filter(({ status }) => status === "done").length;

  return (
    <>
      <PlanButton feature="shorts" disabled={disabled && items.length === 0} onClick={() => setOpen(true)}>
        {isRunning ? `${doneCount} of ${items.length} made` : "Make Shorts"}
      </PlanButton>
      <Modal open={open} onClose={() => setOpen(false)} title="Make Shorts">
        {items.length > 0 ? (
          <BatchProgress batch={batch} />
        ) : (
          ayahsBySurah && (
            <ShortsSetup
              content={content}
              ayahsBySurah={ayahsBySurah}
              onMake={(jobs, showTranslation) => {
                const style = getStyle();
                if (style) batch.start(jobs, { ...style, config: { ...style.config, showTranslation } }, content);
              }}
              onOpened={() => setOpen(false)}
            />
          )
        )}
      </Modal>
    </>
  );
}

function ShortsSetup({
  content: { segments, sources },
  ayahsBySurah,
  onMake,
  onOpened,
}: Pick<MakeShortsProps, "content"> & {
  ayahsBySurah: ReadonlyMap<number, Ayah[]>;
  onMake: (jobs: BatchJob[], showTranslation: boolean) => void;
  onOpened: () => void;
}) {
  const startFromPart = useStudio((s) => s.startFromPart);
  const [length, setLength] = useState<ClipLength>(DEFAULT_CLIP_LENGTH);
  const [showTranslation, setShowTranslation] = useState(() => useStudio.getState().config.showTranslation);
  const [tracks, setTracks] = useState<ReadonlyMap<string, FeatureTrack> | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const jobs = useMemo(() => {
    if (!tracks) return [];
    const shorts = findShorts({ segments, stops: ayahsBySurah, tracks, length });
    return jobsForVideos(shorts.map((short) => short.segments), { sizes: [SHORT_SIZE] });
  }, [segments, ayahsBySurah, tracks, length]);
  const chosen = jobs.filter(({ id }) => !skippedIds.includes(id));

  async function listen() {
    setIsListening(true);
    setError(null);
    try {
      const used = [...new Set(segments.map(({ sourceId }) => sourceId))];
      const heard = used.map(async (id) => [id, await listenToSource(sources[id])] as const);
      setTracks(new Map(await Promise.all(heard)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The recitation could not be read. Try again.");
    } finally {
      setIsListening(false);
    }
  }

  function toggle(id: string) {
    setSkippedIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  function openInStudio({ segments: part, label }: BatchJob) {
    startFromPart({ segments: part, title: label, config: { aspectRatio: SHORT_SIZE, platform: undefined, showTranslation } });
    onOpened();
  }

  return (
    <div className="space-y-4 p-5">
      <ClipLengthPicker value={length} onChange={setLength} />
      <Toggle label="Translation" checked={showTranslation} onChange={setShowTranslation} />
      {tracks && jobs.length === 0 && <p className="text-sm text-muted">No Shorts of this length. Choose another length.</p>}
      {jobs.length > 0 && (
        <ul className="max-h-[40dvh] divide-y divide-border overflow-y-auto">
          {jobs.map((job) => (
            <li key={job.id} className="flex items-center gap-3 py-2">
              <label className="flex min-w-0 flex-1 items-center gap-3 text-sm text-fg">
                <input
                  type="checkbox"
                  checked={!skippedIds.includes(job.id)}
                  onChange={() => toggle(job.id)}
                  className="accent-emerald"
                />
                <span className="truncate">{job.label}</span>
              </label>
              <span className="text-xs tabular-nums text-muted">{formatDuration(lengthOf(job))}</span>
              <Button size="sm" variant="ghost" aria-label={`Open ${job.label}`} onClick={() => openInStudio(job)}>
                Open
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        {tracks ? (
          <Button variant="primary" disabled={chosen.length === 0} onClick={() => onMake(chosen, showTranslation)}>
            {chosen.length === 1 ? "Make 1 Short" : `Make ${chosen.length} Shorts`}
          </Button>
        ) : (
          <Button variant="primary" disabled={isListening} onClick={() => void listen()}>
            {isListening && <Spinner />}
            Find Shorts
          </Button>
        )}
      </div>
    </div>
  );
}

function lengthOf({ segments }: BatchJob): number {
  return segments[segments.length - 1].endMs - segments[0].startMs;
}

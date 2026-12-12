"use client";

import type { BatchJob } from "@/lib/batch/jobs";
import { createBatchQueue, type BatchQueue } from "@/lib/batch/queue";
import { createSharedAudio } from "@/lib/batch/shared-audio";
import { translationsOf } from "@/lib/batch/translations";
import { createVideoFiles, downloadVideo, type VideoFile } from "@/lib/batch/video-files";
import { spokenUrls } from "@/lib/spoken/clips";
import { restyledExport, type VideoContent } from "@/lib/render/assemble-video";
import { exportVideo, type ExportInput } from "@/lib/render/exporter";

export interface Batch extends BatchQueue<VideoFile> {
  /** Stop everything and delete what was kept. */
  dispose: () => void;
}

/** The sources a video plays, so one recitation that fails to load only fails its own videos. */
function audioOf({ segments }: BatchJob, audioUrls: Record<string, string>): Record<string, string> {
  const used = new Set(segments.map(({ sourceId }) => sourceId));
  return Object.fromEntries(Object.entries(audioUrls).filter(([id]) => used.has(id)));
}

/** Make videos in the project's style, downloading each as it finishes. They are never uploaded. */
export function makeBatch(jobs: BatchJob[], style: ExportInput, content: VideoContent): Batch {
  const audio = createSharedAudio();
  const files = createVideoFiles();

  const queue = createBatchQueue<VideoFile>(
    jobs,
    async (job, { signal, onProgress }) => {
      const [audioUrls, translations] = await Promise.all([
        audio.load(audioOf(job, style.audioUrls ?? {}), signal),
        translationsOf(job),
      ]);
      const input = restyledExport(
        { ...style, audioUrls: { ...audioUrls, ...spokenUrls(content.spoken) }, audioUrl: Object.values(audioUrls)[0] ?? style.audioUrl },
        { ...content, segments: job.segments, translations: translations ?? content.translations },
        job,
      );
      const video = await files.keep(job.fileName, await exportVideo(input, { signal, onProgress }));
      const file = await video.open();
      if (!signal.aborted) downloadVideo(file, job.fileName);
      return video;
    },
    audio.clear,
  );

  return {
    ...queue,
    dispose: () => {
      queue.cancelAll();
      audio.clear();
      files.clear();
    },
  };
}

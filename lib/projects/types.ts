import type { StudioConfig, StudioSource, TimelineSegment } from "@/lib/types";

/** Everything needed to reopen a Studio project. */
export interface StudioProject {
  surahNumber: number | null;
  selectedAyahs: number[];
  startWord: number | null;
  endWord: number | null;
  title?: string;
  sources: Record<string, StudioSource>;
  segments: TimelineSegment[];
  config: StudioConfig;
}

export interface ProjectSummary {
  id: string;
  title: string;
  /** ISO date. */
  updatedAt: string;
}

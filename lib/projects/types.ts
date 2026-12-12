import type { StudioConfig, StudioSource, TimelineSegment } from "@/lib/types";

/** Raised when old projects need changing to open well. */
export const PROJECT_VERSION = 2;

/** Everything needed to reopen a Studio project. */
export interface StudioProject {
  /** Missing from projects saved before versions were counted. */
  version?: number;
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
  /** The team can open and edit it. */
  isShared: boolean;
  /** The teammate whose project it is. Null for the user's own. */
  ownerEmail: string | null;
}

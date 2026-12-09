"use client";

import { create } from "zustand";
import type {
  AudioSource,
  BackgroundAsset,
  PassageRange,
  StudioConfig,
  VerseTiming,
} from "@/lib/types";
import { DEFAULT_RECITER_ID, DEFAULT_TRANSLATION_ID } from "@/lib/quran/api";
import { segmentsOfTimings } from "@/lib/quran/segments";
import { range } from "@/lib/utils";

export const DEFAULT_CONFIG: StudioConfig = {
  reciterId: DEFAULT_RECITER_ID,
  aspectRatio: "16:9",
  resolution: "1080p",
  arabicSize: 72,
  showTranslation: true,
  translationId: DEFAULT_TRANSLATION_ID,
  translationSize: 32,
  translationFont: "sans",
  textColor: "#ffffff",
  overlayOpacity: 0.5,
  background: null,
};

interface StudioState {
  /** Selected surah (1‑114) or null when nothing is staged. */
  surahNumber: number | null;
  /** Selected ayah numbers (sorted ascending). */
  selectedAyahs: number[];
  /** First word to play in the first selected ayah (null = whole ayah). */
  startWord: number | null;
  /** Last word to play in the last selected ayah (null = whole ayah). */
  endWord: number | null;
  /** Optional title (custom recitations). */
  title?: string;

  /**
   * Custom audio source (uploaded recitation). When set, the Studio uses this
   * + `customTimings` instead of the built-in reciter audio.
   */
  customAudio: AudioSource | null;
  customTimings: VerseTiming[] | null;

  config: StudioConfig;

  // ── actions ──
  beginSurah: (surahNumber: number) => void;
  toggleAyah: (n: number) => void;
  setSelectedAyahs: (ns: number[]) => void;
  clearSelection: () => void;
  /** Trim the passage edges to word positions (null = whole ayah). */
  setTrim: (trim: { startWord?: number | null; endWord?: number | null }) => void;
  /** Replace the selection with one contiguous, optionally trimmed passage. */
  setPassage: (passage: PassageRange) => void;
  setTranslationId: (id: number) => void;
  updateConfig: (partial: Partial<StudioConfig>) => void;
  setBackground: (bg: BackgroundAsset | null) => void;
  /** Stage a custom-audio project (from the import + marking flow). */
  setCustomProject: (input: {
    surahNumber: number;
    ayahs: number[];
    audio: AudioSource;
    timings: VerseTiming[];
    title?: string;
    startWord?: number;
    endWord?: number;
  }) => void;
  reset: () => void;
}

/** A synced video belongs to the recording it was cut from, so it goes when the audio does. */
function withoutSyncedVideo(background: BackgroundAsset | null): BackgroundAsset | null {
  return background?.syncOffsetSec === undefined ? background : null;
}

/**
 * Word trims belong to a specific first/last ayah, so they survive a selection
 * change only while that edge ayah stays the same.
 */
function keepTrims(
  state: Pick<StudioState, "selectedAyahs" | "startWord" | "endWord">,
  next: number[],
): Pick<StudioState, "startWord" | "endWord"> {
  const sameFirst = next.length > 0 && next[0] === state.selectedAyahs[0];
  const sameLast = next.length > 0 && next.at(-1) === state.selectedAyahs.at(-1);
  return {
    startWord: sameFirst ? state.startWord : null,
    endWord: sameLast ? state.endWord : null,
  };
}

const NO_TRIM = { startWord: null, endWord: null };

export const useStudio = create<StudioState>((set) => ({
  surahNumber: null,
  selectedAyahs: [],
  startWord: null,
  endWord: null,
  title: undefined,
  customAudio: null,
  customTimings: null,
  config: { ...DEFAULT_CONFIG },

  beginSurah: (surahNumber) =>
    set((s) => {
      // Switching surah clears any previous (different) selection + custom audio.
      // So does a recording of several passages, which one surah's page can't show.
      const severalPassages = segmentsOfTimings(s.customTimings ?? []).length > 1;
      if (s.surahNumber === surahNumber && !severalPassages) return {};
      return {
        surahNumber,
        selectedAyahs: [],
        ...NO_TRIM,
        customAudio: null,
        customTimings: null,
        title: undefined,
        config: {
          ...s.config,
          background: withoutSyncedVideo(s.config.background),
        },
      };
    }),

  toggleAyah: (n) =>
    set((s) => {
      const has = s.selectedAyahs.includes(n);
      const next = has
        ? s.selectedAyahs.filter((x) => x !== n)
        : [...s.selectedAyahs, n].sort((a, b) => a - b);
      return { selectedAyahs: next, ...keepTrims(s, next) };
    }),

  setSelectedAyahs: (ns) =>
    set((s) => {
      const next = [...ns].sort((a, b) => a - b);
      return { selectedAyahs: next, ...keepTrims(s, next) };
    }),

  clearSelection: () => set({ selectedAyahs: [], ...NO_TRIM }),

  setTrim: (trim) =>
    set((s) => {
      const next = {
        startWord: trim.startWord !== undefined ? trim.startWord : s.startWord,
        endWord: trim.endWord !== undefined ? trim.endWord : s.endWord,
      };
      // In a one-ayah passage the edges must not cross: the edge being set wins.
      const singleAyah = s.selectedAyahs.length > 0 && s.selectedAyahs[0] === s.selectedAyahs.at(-1);
      if (singleAyah && next.startWord && next.endWord && next.startWord > next.endWord) {
        if (trim.startWord !== undefined) next.endWord = null;
        else next.startWord = null;
      }
      return next;
    }),

  setPassage: ({ fromAyah, toAyah, startWord, endWord }) =>
    set({
      selectedAyahs: range(fromAyah, toAyah),
      startWord: startWord ?? null,
      endWord: endWord ?? null,
    }),

  setTranslationId: (id) =>
    set((s) => ({ config: { ...s.config, translationId: id } })),

  updateConfig: (partial) =>
    set((s) => ({ config: { ...s.config, ...partial } })),

  setBackground: (bg) => set((s) => ({ config: { ...s.config, background: bg } })),

  setCustomProject: ({ surahNumber, ayahs, audio, timings, title, startWord, endWord }) =>
    set((s) => ({
      surahNumber,
      selectedAyahs: [...ayahs].sort((a, b) => a - b),
      startWord: startWord ?? null,
      endWord: endWord ?? null,
      customAudio: audio,
      customTimings: timings,
      title,
      config: {
        ...s.config,
        background: withoutSyncedVideo(s.config.background),
      },
    })),

  reset: () =>
    set({
      surahNumber: null,
      selectedAyahs: [],
      ...NO_TRIM,
      title: undefined,
      customAudio: null,
      customTimings: null,
      config: { ...DEFAULT_CONFIG },
    }),
}));

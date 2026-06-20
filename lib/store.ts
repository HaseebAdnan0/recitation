"use client";

import { create } from "zustand";
import type { AudioSource, BackgroundAsset, StudioConfig, VerseTiming } from "@/lib/types";
import { DEFAULT_RECITER_ID, DEFAULT_TRANSLATION_ID } from "@/lib/quran/api";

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
  }) => void;
  reset: () => void;
}

export const useStudio = create<StudioState>((set) => ({
  surahNumber: null,
  selectedAyahs: [],
  title: undefined,
  customAudio: null,
  customTimings: null,
  config: { ...DEFAULT_CONFIG },

  beginSurah: (surahNumber) =>
    set((s) => {
      // Switching surah clears any previous (different) selection + custom audio.
      if (s.surahNumber === surahNumber) return {};
      return {
        surahNumber,
        selectedAyahs: [],
        customAudio: null,
        customTimings: null,
        title: undefined,
      };
    }),

  toggleAyah: (n) =>
    set((s) => {
      const has = s.selectedAyahs.includes(n);
      const next = has
        ? s.selectedAyahs.filter((x) => x !== n)
        : [...s.selectedAyahs, n].sort((a, b) => a - b);
      return { selectedAyahs: next };
    }),

  setSelectedAyahs: (ns) =>
    set({ selectedAyahs: [...ns].sort((a, b) => a - b) }),

  clearSelection: () => set({ selectedAyahs: [] }),

  setTranslationId: (id) =>
    set((s) => ({ config: { ...s.config, translationId: id } })),

  updateConfig: (partial) =>
    set((s) => ({ config: { ...s.config, ...partial } })),

  setBackground: (bg) => set((s) => ({ config: { ...s.config, background: bg } })),

  setCustomProject: ({ surahNumber, ayahs, audio, timings, title }) =>
    set((s) => ({
      surahNumber,
      selectedAyahs: [...ayahs].sort((a, b) => a - b),
      customAudio: audio,
      customTimings: timings,
      title,
      config: { ...s.config },
    })),

  reset: () =>
    set({
      surahNumber: null,
      selectedAyahs: [],
      title: undefined,
      customAudio: null,
      customTimings: null,
      config: { ...DEFAULT_CONFIG },
    }),
}));

"use client";

import { create } from "zustand";
import type {
  ArchiveRecitationRef,
  AudioFadeConfig,
  AudioSource,
  BackgroundAsset,
  BackgroundClip,
  PassageRange,
  StudioConfig,
  SpokenWord,
  StudioSource,
  TimelineSegment,
  VerseTiming,
} from "@/lib/types";
import { readBranding, type Branding } from "@/lib/branding/branding";
import type { Clip } from "@/lib/clips/score";
import type { StudioProject } from "@/lib/projects/types";
import { DEFAULT_RECITER_ID, DEFAULT_TRANSLATION_ID } from "@/lib/quran/api";
import { NO_FADES } from "@/lib/render/audio-fades";
import { segmentsOfTimings } from "@/lib/quran/segments";
import { nextSegmentId, timingsToSegments } from "@/lib/clips/to-segments";
import { range } from "@/lib/utils";

export interface StoredClipSuggestion {
  clip: Clip;
  sourceId: string;
  passageVerses: VerseTiming[];
}

export const DEFAULT_CONFIG: StudioConfig = {
  reciterId: DEFAULT_RECITER_ID,
  archiveRecitation: null,
  aspectRatio: "16:9",
  resolution: "1080p",
  arabicSize: 72,
  arabicScript: "uthmani",
  lineSpacing: 2.1,
  textSplit: "phrase",
  showArabic: true,
  showTranslation: true,
  highlightWords: true,
  highlightColor: "#e0b063",
  showReference: true,
  showEndScreen: true,
  translationId: DEFAULT_TRANSLATION_ID,
  translationSize: 32,
  translationFont: "sans",
  textColor: "#ffffff",
  shadowOpacity: 0.55,
  shadowBlur: 10,
  shadowSpread: 0,
  overlayOpacity: 0.5,
  backgrounds: [],
  loopBackgrounds: true,
  fades: {
    fadeIn: { ...NO_FADES.fadeIn },
    fadeOut: { ...NO_FADES.fadeOut },
  },
};

const MAX_HISTORY = 40;

/** Changes to the same setting this close together, such as a slider's, are one undo step. */
const SAME_CHANGE_MS = 800;

/** What undo brings back. */
interface StudioSnapshot {
  segments: TimelineSegment[];
  config: StudioConfig;
  /** The settings changed next, and when they last changed. */
  settings?: { names: string; changedAt: number };
}

interface StudioState {
  /** Selected surah (1‑114) or null when nothing is staged. */
  surahNumber: number | null;
  /** Selected ayah numbers (sorted ascending, used by SurahView library picker). */
  selectedAyahs: number[];
  /** First word to play in the first selected ayah (null = whole ayah). */
  startWord: number | null;
  /** Last word to play in the last selected ayah (null = whole ayah). */
  endWord: number | null;
  /** Optional title (custom recitations / projects). */
  title?: string;

  /**
   * Legacy custom audio source kept in sync with `sources` so existing callers
   * keep working seamlessly.
   */
  customAudio: AudioSource | null;
  customTimings: VerseTiming[] | null;

  /** Uncut recordings loaded into the Studio, keyed by sourceId. */
  sources: Record<string, StudioSource>;
  /** Ordered, editable ayah segments on the Studio timeline (allows repeats & combined clips). */
  segments: TimelineSegment[];
  /** Currently focused segment in the Studio timeline editor. */
  selectedSegmentId: string | null;
  /** Selected background on the timeline, if one is selected rather than an ayah. */
  selectedBackgroundId: string | null;
  /** Suggested clips discovered for the loaded recording(s), ready to load or combine inside Studio. */
  clipSuggestions: StoredClipSuggestion[];
  /** Undo/redo history for edits to the timeline and settings. */
  history: StudioSnapshot[];
  future: StudioSnapshot[];

  config: StudioConfig;

  /** The branding the account's new projects start with. */
  brandKit: Branding | null;
  setBrandKit: (kit: Branding | null) => void;

  /** Identifies the project once it is saved. */
  projectId: string | null;
  /** Replace everything with a saved project. */
  openProject: (id: string, project: StudioProject) => void;

  // ── Library / Surah actions ──
  beginSurah: (surahNumber: number) => void;
  toggleAyah: (n: number) => void;
  setSelectedAyahs: (ns: number[]) => void;
  clearSelection: () => void;
  setTrim: (trim: { startWord?: number | null; endWord?: number | null }) => void;
  setPassage: (passage: PassageRange) => void;

  // ── Config actions ──
  setTranslationId: (id: number) => void;
  setTitle: (title: string | undefined) => void;
  setArchiveRecitation: (ref: ArchiveRecitationRef | null) => void;
  setFades: (patch: Partial<AudioFadeConfig>) => void;
  updateConfig: (partial: Partial<StudioConfig>) => void;

  // ── Unified Timeline & Multi-Clip actions ──
  setCustomProject: (input: {
    surahNumber: number;
    ayahs: number[];
    audio: AudioSource;
    timings: VerseTiming[];
    /** Full original recording timings (defaults to `timings`). */
    availableTimings?: VerseTiming[];
    durationMs?: number;
    spoken?: SpokenWord[];
    title?: string;
    startWord?: number;
    endWord?: number;
  }) => void;
  setTimelineProject: (input: {
    surahNumber: number;
    sources: StudioSource[];
    segments: TimelineSegment[];
    title?: string;
    clipSuggestions?: StoredClipSuggestion[];
    background?: BackgroundAsset;
    preserveBackground?: boolean;
    /** This loads the current project's audio, rather than starting another. */
    sameProject?: boolean;
  }) => void;
  /** Replace only the active timeline segments (e.g. picking another suggested clip), keeping sources. */
  replaceSegments: (segments: TimelineSegment[], title?: string) => void;
  /** Start a new project from part of the open one. */
  startFromPart: (input: { segments: TimelineSegment[]; title: string; config: Partial<StudioConfig> }) => void;
  /** Append one or more segments (and optionally a new source) to combine clips. */
  appendClip: (input: { source?: StudioSource; segments: TimelineSegment[] }) => void;
  /** Hydrate or update a source's metadata (e.g. loaded duration or newly detected timings). */
  upsertSource: (source: StudioSource) => void;
  setSourceDuration: (sourceId: string, durationMs: number) => void;
  setClipSuggestions: (suggestions: StoredClipSuggestion[]) => void;

  // ── Per-segment editing actions ──
  selectSegment: (id: string | null) => void;
  updateSegment: (
    id: string,
    patch: Partial<Pick<TimelineSegment, "startMs" | "endMs" | "startWord" | "endWord" | "verseKey" | "surah" | "ayah">>,
    /** `sameEdit` continues the previous change, such as a drag, as one undo step. */
    options?: { sameEdit?: boolean },
  ) => void;
  removeSegment: (id: string) => void;
  addSegment: (segment: Omit<TimelineSegment, "id">, afterId?: string | null) => void;
  duplicateSegment: (id: string) => void;

  // ── Backgrounds ──
  selectBackground: (id: string | null) => void;
  /** Add a background at a place in the order, or at the end. */
  addBackground: (background: BackgroundAsset, index?: number) => void;
  trimBackground: (id: string, durationMs: number, options?: { sameEdit?: boolean }) => void;
  moveBackground: (id: string, toIndex: number, options?: { sameEdit?: boolean }) => void;
  duplicateBackground: (id: string) => void;
  removeBackgrounds: (ids: string[]) => void;

  /** Change a segment's place on the timeline. */
  moveSegment: (id: string, toIndex: number, options?: { sameEdit?: boolean }) => void;
  /** From `atMs` to its end, a segment becomes another ayah. */
  splitSegment: (id: string, atMs: number, ayah: Pick<TimelineSegment, "verseKey" | "surah" | "ayah">) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
}

/** A synced video belongs to the recording it was cut from, so it goes when the audio does. */
function withoutSyncedVideo(clips: BackgroundClip[]): BackgroundClip[] {
  return clips.filter(({ background }) => background.syncOffsetSec === undefined);
}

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

/** The shortest an ayah can be trimmed to. */
const MIN_SEGMENT_MS = 100;

/**
 * The next segment along when it plays straight on from this one in the same
 * recording. Growing an ayah over it moves its edge, so no audio plays twice.
 */
function neighbour(segments: TimelineSegment[], index: number, step: -1 | 1): TimelineSegment | null {
  const current = segments[index];
  const other = segments[index + step];
  if (!other || other.sourceId !== current.sourceId || other.clipId !== current.clipId) return null;
  const [earlier, later] = step === 1 ? [current, other] : [other, current];
  return earlier.endMs <= later.startMs ? other : null;
}

function snapshot({ segments, config }: Pick<StudioState, "segments" | "config">): StudioSnapshot {
  return { segments, config };
}

function editSettings(state: StudioState, patch: Partial<StudioConfig>): Partial<StudioState> {
  const isChanged = Object.entries(patch).some(([name, value]) => state.config[name as keyof StudioConfig] !== value);
  if (!isChanged) return {};
  const settings = { names: Object.keys(patch).sort().join(), changedAt: Date.now() };
  const last = state.history.at(-1);
  const isSameChange =
    last?.settings?.names === settings.names && settings.changedAt - last.settings.changedAt < SAME_CHANGE_MS;
  return {
    history: isSameChange
      ? [...state.history.slice(0, -1), { ...last, settings }]
      : pushHistory(state.history, { ...snapshot(state), settings }),
    future: [],
    config: { ...state.config, ...patch },
  };
}

function editBackgrounds(
  state: StudioState,
  backgrounds: BackgroundClip[],
  options?: { sameEdit?: boolean },
): Pick<StudioState, "history" | "future" | "config"> {
  return {
    history: options?.sameEdit ? state.history : pushHistory(state.history, snapshot(state)),
    future: [],
    config: { ...state.config, backgrounds },
  };
}

function pushHistory(history: StudioSnapshot[], current: StudioSnapshot): StudioSnapshot[] {
  const next = [...history, current];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

/** Branding saved in a project, or null for AyahTV's, as in projects older than the choice. */
function savedBranding({ branding }: StudioConfig): Branding | null {
  const read = readBranding(branding);
  return "branding" in read ? read.branding : null;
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
  sources: {},
  segments: [],
  selectedSegmentId: null,
  selectedBackgroundId: null,
  clipSuggestions: [],
  history: [],
  future: [],
  config: { ...DEFAULT_CONFIG },
  brandKit: null,
  projectId: null,

  setBrandKit: (brandKit) =>
    set((s) => ({
      brandKit,
      // A project started before the kit loaded still gets it.
      ...(brandKit && s.config.branding === undefined ? { config: { ...s.config, branding: brandKit } } : {}),
    })),

  openProject: (projectId, project) => {
    const [primary] = Object.values(project.sources);
    set({
      ...project,
      title: project.title,
      config: { ...DEFAULT_CONFIG, ...project.config, branding: savedBranding(project.config) },
      projectId,
      customAudio: primary?.kind === "custom" ? { kind: "custom", url: primary.url, name: primary.name } : null,
      customTimings: null,
      selectedSegmentId: project.segments[0]?.id ?? null,
      selectedBackgroundId: null,
      clipSuggestions: [],
      history: [],
      future: [],
    });
  },

  beginSurah: (surahNumber) =>
    set((s) => {
      const severalPassages = segmentsOfTimings(s.customTimings ?? []).length > 1;
      const hasMultiSource = Object.keys(s.sources).length > 1;
      if (s.surahNumber === surahNumber && !severalPassages && !hasMultiSource && !s.customAudio) {
        return {};
      }
      return {
        projectId: null,
        surahNumber,
        selectedAyahs: [],
        ...NO_TRIM,
        customAudio: null,
        customTimings: null,
        sources: {},
        segments: [],
        selectedSegmentId: null,
        selectedBackgroundId: null,
        clipSuggestions: [],
        history: [],
        future: [],
        title: undefined,
        config: {
          ...s.config,
          branding: s.brandKit ?? undefined,
          backgrounds: withoutSyncedVideo(s.config.backgrounds),
        },
      };
    }),

  toggleAyah: (n) =>
    set((s) => {
      const has = s.selectedAyahs.includes(n);
      const next = has
        ? s.selectedAyahs.filter((x) => x !== n)
        : [...s.selectedAyahs, n].sort((a, b) => a - b);
      // Clear cached reciter segments so Studio re-hydrates from the new surah selection.
      return { selectedAyahs: next, ...keepTrims(s, next), segments: [] };
    }),

  setSelectedAyahs: (ns) =>
    set((s) => {
      const next = [...ns].sort((a, b) => a - b);
      return { selectedAyahs: next, ...keepTrims(s, next), segments: [] };
    }),

  clearSelection: () => set({ selectedAyahs: [], ...NO_TRIM, segments: [] }),

  setTrim: (trim) =>
    set((s) => {
      const next = {
        startWord: trim.startWord !== undefined ? trim.startWord : s.startWord,
        endWord: trim.endWord !== undefined ? trim.endWord : s.endWord,
      };
      const singleAyah = s.selectedAyahs.length > 0 && s.selectedAyahs[0] === s.selectedAyahs.at(-1);
      if (singleAyah && next.startWord && next.endWord && next.startWord > next.endWord) {
        if (trim.startWord !== undefined) next.endWord = null;
        else next.startWord = null;
      }
      return { ...next, segments: [] };
    }),

  setPassage: ({ fromAyah, toAyah, startWord, endWord }) =>
    set({
      selectedAyahs: range(fromAyah, toAyah),
      startWord: startWord ?? null,
      endWord: endWord ?? null,
      segments: [],
    }),

  setTranslationId: (id) =>
    set((s) => editSettings(s, { translationId: id })),

  setTitle: (title) => set({ title }),

  setArchiveRecitation: (archiveRecitation) =>
    set((s) => ({
      config: { ...s.config, archiveRecitation },
      history: [],
      future: [],
      // Reset reciter/archive segments so Studio loads the newly chosen recitation source.
      segments: s.customAudio ? s.segments : [],
      sources: s.customAudio ? s.sources : {},
    })),

  setFades: (patch) =>
    set((s) =>
      editSettings(s, {
        fades: {
          fadeIn: patch.fadeIn ?? s.config.fades.fadeIn,
          fadeOut: patch.fadeOut ?? s.config.fades.fadeOut,
        },
      }),
    ),

  updateConfig: (partial) =>
    set((s) => {
      if (partial.reciterId === undefined) return editSettings(s, partial);
      return {
        // Choosing a Quran.com reciter clears any active archive-by-year override.
        config: { ...s.config, archiveRecitation: null, ...partial },
        history: [],
        future: [],
        // Switching reciter clears cached reciter-only segments so Studio re-loads timings.
        ...(s.customAudio ? {} : { segments: [], sources: {} }),
      };
    }),

  setCustomProject: ({
    surahNumber,
    ayahs,
    audio,
    timings,
    availableTimings,
    durationMs,
    spoken,
    title,
    startWord,
    endWord,
  }) =>
    set((s) => {
      const sourceId = nextSegmentId("src");
      const source: StudioSource = {
        id: sourceId,
        kind: "custom",
        url: audio.url,
        name: audio.name ?? title ?? "Imported recitation",
        durationMs,
        availableTimings: availableTimings ?? timings,
        spoken,
      };
      const segments = timingsToSegments(timings, sourceId, {
        clipId: nextSegmentId("clip"),
        startWord: startWord ?? null,
        endWord: endWord ?? null,
      });
      return {
        projectId: null,
        surahNumber,
        selectedAyahs: [...ayahs].sort((a, b) => a - b),
        startWord: startWord ?? null,
        endWord: endWord ?? null,
        customAudio: audio,
        customTimings: timings,
        sources: { [sourceId]: source },
        segments,
        selectedSegmentId: segments[0]?.id ?? null,
        clipSuggestions: [],
        history: [],
        future: [],
        title,
        config: {
          ...s.config,
          branding: s.brandKit ?? undefined,
          backgrounds: withoutSyncedVideo(s.config.backgrounds),
        },
      };
    }),

  setTimelineProject: ({
    surahNumber,
    sources,
    segments,
    title,
    clipSuggestions,
    background,
    preserveBackground,
    sameProject,
  }) =>
    set((s) => {
      const sourceMap: Record<string, StudioSource> = {};
      for (const src of sources) sourceMap[src.id] = src;
      const primary = sources[0];
      const keptBackgrounds = preserveBackground ? s.config.backgrounds : withoutSyncedVideo(s.config.backgrounds);
      const backgrounds = background ? [{ id: nextSegmentId("bg"), background }] : keptBackgrounds;
      return {
        projectId: sameProject ? s.projectId : null,
        surahNumber,
        selectedAyahs: [...new Set(segments.map((seg) => seg.ayah))].sort((a, b) => a - b),
        ...NO_TRIM,
        customAudio:
          primary && primary.kind === "custom"
            ? { kind: "custom", url: primary.url, name: primary.name }
            : null,
        customTimings: segments.map((seg) => ({
          verseKey: seg.verseKey,
          number: seg.ayah,
          startMs: seg.startMs,
          endMs: seg.endMs,
          words: seg.words,
        })),
        sources: sourceMap,
        segments,
        selectedSegmentId: segments[0]?.id ?? null,
        clipSuggestions: clipSuggestions ?? [],
        history: [],
        future: [],
        title,
        config: {
          ...s.config,
          branding: sameProject ? s.config.branding : (s.brandKit ?? undefined),
          backgrounds,
        },
      };
    }),

  replaceSegments: (segments, title) =>
    set((s) => ({
      history: pushHistory(s.history, snapshot(s)),
      future: [],
      segments,
      selectedSegmentId: segments[0]?.id ?? null,
      ...(title !== undefined ? { title } : {}),
    })),

  startFromPart: ({ segments, title, config }) =>
    set((s) => ({
      projectId: null,
      history: [],
      future: [],
      segments,
      selectedSegmentId: segments[0]?.id ?? null,
      surahNumber: segments[0]?.surah ?? s.surahNumber,
      title,
      config: { ...s.config, ...config },
    })),

  appendClip: ({ source, segments: added }) =>
    set((s) => {
      if (added.length === 0) return {};
      const nextSources = source ? { ...s.sources, [source.id]: source } : s.sources;
      const nextSegments = [...s.segments, ...added];
      return {
        sources: nextSources,
        history: pushHistory(s.history, snapshot(s)),
        future: [],
        segments: nextSegments,
        selectedSegmentId: added[0]?.id ?? s.selectedSegmentId,
        surahNumber: s.surahNumber ?? added[0]?.surah ?? 1,
      };
    }),

  upsertSource: (source) =>
    set((s) => ({
      sources: { ...s.sources, [source.id]: { ...s.sources[source.id], ...source } },
    })),

  setSourceDuration: (sourceId, durationMs) =>
    set((s) => {
      const existing = s.sources[sourceId];
      if (!existing || existing.durationMs === durationMs) return {};
      return {
        sources: {
          ...s.sources,
          [sourceId]: { ...existing, durationMs },
        },
      };
    }),

  setClipSuggestions: (clipSuggestions) => set({ clipSuggestions }),

  selectSegment: (id) => set({ selectedSegmentId: id, selectedBackgroundId: null }),

  updateSegment: (id, patch, options) =>
    set((s) => {
      const idx = s.segments.findIndex((seg) => seg.id === id);
      if (idx === -1) return {};
      const current = s.segments[idx];
      const before = neighbour(s.segments, idx, -1);
      const after = neighbour(s.segments, idx, 1);
      const recordingEndMs = s.sources[current.sourceId]?.durationMs || Infinity;

      const earliestMs = before ? before.startMs + MIN_SEGMENT_MS : 0;
      const latestMs = after ? after.endMs - MIN_SEGMENT_MS : recordingEndMs;
      const wantedStartMs = Math.round(patch.startMs ?? current.startMs);
      const wantedEndMs = Math.round(patch.endMs ?? current.endMs);
      const endMs = Math.min(latestMs, Math.max(wantedEndMs, Math.max(wantedStartMs, earliestMs) + MIN_SEGMENT_MS));
      const startMs = Math.max(0, Math.min(Math.max(wantedStartMs, earliestMs), endMs - MIN_SEGMENT_MS));

      const next = s.segments.map((seg) => {
        if (seg === current) return { ...seg, ...patch, startMs, endMs };
        if (seg === before) return { ...seg, endMs: Math.min(seg.endMs, startMs) };
        if (seg === after) return { ...seg, startMs: Math.max(seg.startMs, endMs) };
        return seg;
      });
      return {
        ...(options?.sameEdit ? {} : { history: pushHistory(s.history, snapshot(s)) }),
        future: [],
        segments: next,
      };
    }),

  removeSegment: (id) =>
    set((s) => {
      const idx = s.segments.findIndex((seg) => seg.id === id);
      if (idx === -1) return {};
      const next = s.segments.filter((seg) => seg.id !== id);
      const nextSelected =
        s.selectedSegmentId === id
          ? (next[Math.min(idx, next.length - 1)]?.id ?? null)
          : s.selectedSegmentId;
      return {
        history: pushHistory(s.history, snapshot(s)),
        future: [],
        segments: next,
        selectedSegmentId: nextSelected,
      };
    }),

  addSegment: (segment, afterId) =>
    set((s) => {
      const created: TimelineSegment = { ...segment, id: nextSegmentId("seg") };
      const idx = afterId ? s.segments.findIndex((seg) => seg.id === afterId) : -1;
      const next =
        idx >= 0
          ? [...s.segments.slice(0, idx + 1), created, ...s.segments.slice(idx + 1)]
          : [...s.segments, created];
      return {
        history: pushHistory(s.history, snapshot(s)),
        future: [],
        segments: next,
        selectedSegmentId: created.id,
        surahNumber: s.surahNumber ?? created.surah,
      };
    }),

  duplicateSegment: (id) =>
    set((s) => {
      const idx = s.segments.findIndex((seg) => seg.id === id);
      if (idx === -1) return {};
      const copy: TimelineSegment = {
        ...s.segments[idx],
        id: nextSegmentId("seg"),
        clipId: nextSegmentId("clip"),
      };
      const next = [...s.segments.slice(0, idx + 1), copy, ...s.segments.slice(idx + 1)];
      return {
        history: pushHistory(s.history, snapshot(s)),
        future: [],
        segments: next,
        selectedSegmentId: copy.id,
      };
    }),

  selectBackground: (id) => set({ selectedBackgroundId: id }),

  addBackground: (background, index) =>
    set((s) => {
      const clip: BackgroundClip = { id: nextSegmentId("bg"), background };
      const clips = s.config.backgrounds;
      return { ...editBackgrounds(s, clips.toSpliced(index ?? clips.length, 0, clip)), selectedBackgroundId: clip.id };
    }),

  trimBackground: (id, durationMs, options) =>
    set((s) =>
      editBackgrounds(
        s,
        s.config.backgrounds.map((clip) => (clip.id === id ? { ...clip, durationMs } : clip)),
        options,
      ),
    ),

  moveBackground: (id, toIndex, options) =>
    set((s) => {
      const clips = s.config.backgrounds;
      const clip = clips.find((c) => c.id === id);
      if (!clip || toIndex < 0 || toIndex >= clips.length) return {};
      return editBackgrounds(s, clips.filter((c) => c !== clip).toSpliced(toIndex, 0, clip), options);
    }),

  duplicateBackground: (id) =>
    set((s) => {
      const clips = s.config.backgrounds;
      const index = clips.findIndex((clip) => clip.id === id);
      if (index === -1) return {};
      const copy = { ...clips[index], id: nextSegmentId("bg") };
      return { ...editBackgrounds(s, clips.toSpliced(index + 1, 0, copy)), selectedBackgroundId: copy.id };
    }),

  removeBackgrounds: (ids) =>
    set((s) => ({
      ...editBackgrounds(s, s.config.backgrounds.filter((clip) => !ids.includes(clip.id))),
      selectedBackgroundId: null,
    })),

  splitSegment: (id, atMs, ayah) =>
    set((s) => {
      const idx = s.segments.findIndex((seg) => seg.id === id);
      const current = s.segments[idx];
      if (!current || atMs <= current.startMs || atMs >= current.endMs) return {};
      const created: TimelineSegment = {
        ...ayah,
        id: nextSegmentId("seg"),
        sourceId: current.sourceId,
        clipId: current.clipId,
        startMs: atMs,
        endMs: current.endMs,
      };
      return {
        history: pushHistory(s.history, snapshot(s)),
        future: [],
        segments: [...s.segments.slice(0, idx), { ...current, endMs: atMs }, created, ...s.segments.slice(idx + 1)],
        selectedSegmentId: created.id,
      };
    }),

  moveSegment: (id, toIndex, options) =>
    set((s) => {
      const idx = s.segments.findIndex((seg) => seg.id === id);
      if (idx === -1 || idx === toIndex || toIndex < 0 || toIndex >= s.segments.length) return {};
      const next = [...s.segments];
      const [item] = next.splice(idx, 1);
      next.splice(toIndex, 0, item);
      return {
        ...(options?.sameEdit ? {} : { history: pushHistory(s.history, snapshot(s)) }),
        future: [],
        segments: next,
      };
    }),

  undo: () =>
    set((s) => {
      if (s.history.length === 0) return {};
      const previous = s.history[s.history.length - 1];
      return {
        history: s.history.slice(0, -1),
        future: [snapshot(s), ...s.future].slice(0, MAX_HISTORY),
        segments: previous.segments,
        config: previous.config,
        selectedSegmentId: previous.segments.some((seg) => seg.id === s.selectedSegmentId)
          ? s.selectedSegmentId
          : (previous.segments[0]?.id ?? null),
      };
    }),

  redo: () =>
    set((s) => {
      if (s.future.length === 0) return {};
      const [next, ...rest] = s.future;
      return {
        history: pushHistory(s.history, snapshot(s)),
        future: rest,
        segments: next.segments,
        config: next.config,
        selectedSegmentId: next.segments.some((seg) => seg.id === s.selectedSegmentId)
          ? s.selectedSegmentId
          : (next.segments[0]?.id ?? null),
      };
    }),

  reset: () =>
    set((s) => ({
      projectId: null,
      surahNumber: null,
      selectedAyahs: [],
      ...NO_TRIM,
      title: undefined,
      customAudio: null,
      customTimings: null,
      sources: {},
      segments: [],
      selectedSegmentId: null,
      selectedBackgroundId: null,
      clipSuggestions: [],
      history: [],
      future: [],
      config: { ...DEFAULT_CONFIG, branding: s.brandKit ?? undefined },
    })),
}));

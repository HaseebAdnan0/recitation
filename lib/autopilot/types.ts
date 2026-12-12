// Autopilots: safe to import from client and server.

import {
  FIRST_SURAH,
  LAST_SURAH,
  PASSAGE_SET_LABELS,
  PASSAGE_SETS,
  type PassageChoice,
  type PassageSet,
} from "@/lib/autopilot/passages";
import { isTimeZone, type PostingTimes } from "@/lib/autopilot/schedule";
import { POST_PLATFORMS, type PlanItem, type PlanStatus, type PostPlatform } from "@/lib/content-plan/types";
import { getReciter, getSurah, reciterLabel } from "@/lib/quran/api";

export const MAX_AYAHS_OPTIONS = [3, 5, 7, 10, 15, 20];
export const DEFAULT_MAX_AYAHS = 10;

/** What someone chooses when making an autopilot. */
export interface AutopilotInput extends PassageChoice, PostingTimes {
  /** A Quran.com reciter, each of which has ayah times for the whole Quran. */
  reciterId: number;
  /** The Studio project whose look the videos get. Null for the plain look with the brand kit. */
  projectId: string | null;
  platforms: PostPlatform[];
}

export interface Autopilot extends AutopilotInput {
  id: string;
  isPaused: boolean;
  /** ISO time the plan so far runs to. */
  plannedUntil: string;
  /** Videos still to make, and those that went out lately, soonest first. */
  items: PlanItem[];
}

/** The user's autopilots, and how many their plan allows. */
export interface AutopilotOverview {
  autopilots: Autopilot[];
  /** Autopilots the plan counts, a whole team's together. */
  used: number;
  limit: number;
}

/** What the browser reports about a planned video. */
export type ItemProgress = Exclude<PlanStatus, "planned">;

const ID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_TIME_ZONE_CHARS = 64;
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

const isSurah = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= FIRST_SURAH && (value as number) <= LAST_SURAH;

const isOneOf = <T>(options: readonly T[], value: unknown): value is T => (options as readonly unknown[]).includes(value);

/** The choices in a list, in order and without repeats, or null when one is not allowed. */
function readChoices<T>(value: unknown, options: readonly T[]): T[] | null {
  if (!Array.isArray(value) || value.length === 0 || !value.every((entry) => isOneOf(options, entry))) return null;
  return options.filter((option) => value.includes(option));
}

/** Read an autopilot from JSON, or say what is wrong with it. */
export function readAutopilot(body: unknown): { input: AutopilotInput } | { problem: string } {
  const { reciterId, projectId, passageSet, surah, maxAyahs, time, timeZone, ...lists } = (body ?? {}) as Record<
    string,
    unknown
  >;
  const weekdays = readChoices(lists.weekdays, WEEKDAYS);
  const platforms = readChoices(lists.platforms, POST_PLATFORMS);

  if (typeof reciterId !== "number" || !getReciter(reciterId)) return { problem: "Choose a reciter." };
  if (projectId !== null && (typeof projectId !== "string" || !ID_PATTERN.test(projectId))) {
    return { problem: "Choose a style." };
  }
  if (!isOneOf<PassageSet>(PASSAGE_SETS, passageSet)) return { problem: "Choose the passages." };
  const chosenSurah = passageSet === "surah" ? surah : null;
  if (chosenSurah !== null && !isSurah(chosenSurah)) return { problem: "Choose a surah." };
  if (!isOneOf(MAX_AYAHS_OPTIONS, maxAyahs)) return { problem: "Choose how many ayahs a video has." };
  if (!weekdays) return { problem: "Choose a day." };
  if (typeof time !== "string" || !TIME_PATTERN.test(time)) return { problem: "Choose a time." };
  if (typeof timeZone !== "string" || timeZone.length > MAX_TIME_ZONE_CHARS || !isTimeZone(timeZone)) {
    return { problem: "Your time zone is not known." };
  }
  if (!platforms) return { problem: "Choose where to post." };

  return {
    input: { reciterId, projectId, passageSet, surah: chosenSurah, maxAyahs, weekdays, time, timeZone, platforms },
  };
}

export function reciterName(reciterId: number): string {
  const reciter = getReciter(reciterId);
  return reciter ? reciterLabel(reciter) : "Reciter";
}

/** Such as "Juz Amma", or "Surah Maryam". */
export function autopilotTitle({ passageSet, surah }: PassageChoice): string {
  if (passageSet !== "surah") return PASSAGE_SET_LABELS[passageSet];
  return `Surah ${getSurah(surah ?? FIRST_SURAH)?.nameSimple}`;
}

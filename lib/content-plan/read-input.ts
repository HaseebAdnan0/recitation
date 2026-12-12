// Checks what the browser sends about planned and posted videos.

import { readPostLink } from "@/lib/content-plan/post-links";
import {
  PLAN_STATUSES,
  POST_PLATFORMS,
  VIDEO_TITLE_MAX,
  type NewPlanItem,
  type NewPostedVideo,
  type PlanStatus,
  type PostPlatform,
  type VideoPassage,
  type VideoSubject,
} from "@/lib/content-plan/types";
import { getSurah } from "@/lib/quran/api";

const RECITER_MAX = 120;
const EXTERNAL_ID_MAX = 100;
const EARLIEST_TIME = Date.UTC(2005, 0, 1);
const LATEST_TIME = Date.UTC(2100, 0, 1);
const LONGEST_VIDEO_MS = 24 * 60 * 60 * 1000;
const ID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const EXTERNAL_ID_PATTERN = /^[\w-]+$/;

type Fields = Record<string, unknown>;

const fieldsOf = (body: unknown): Fields => (body && typeof body === "object" ? (body as Fields) : {});

function readText(value: unknown, max: number): string | null {
  return typeof value === "string" ? value.trim().slice(0, max) || null : null;
}

export function readId(value: unknown): string | null {
  return typeof value === "string" && ID_PATTERN.test(value) ? value : null;
}

/** A time as ISO text, or null when it is malformed or absurd. */
export function readTime(value: unknown): string | null {
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  return time >= EARLIEST_TIME && time < LATEST_TIME ? new Date(time).toISOString() : null;
}

function readPassage(value: unknown): VideoPassage | null {
  const { surah, fromAyah, toAyah } = fieldsOf(value);
  if (![surah, fromAyah, toAyah].every(Number.isInteger)) return null;
  const [from, to] = [fromAyah as number, toAyah as number];
  const ayahs = getSurah(surah as number)?.versesCount ?? 0;
  return from >= 1 && from <= to && to <= ayahs ? { surah: surah as number, fromAyah: from, toAyah: to } : null;
}

function readSubject({ title: rawTitle, passage: rawPassage, reciter }: Fields): VideoSubject | null {
  const title = readText(rawTitle, VIDEO_TITLE_MAX);
  const passage = readPassage(rawPassage);
  if (!title || (rawPassage && !passage)) return null;
  return { title, passage, reciter: readText(reciter, RECITER_MAX) };
}

const isPlatform = (value: unknown): value is PostPlatform => POST_PLATFORMS.includes(value as PostPlatform);

/** A video to plan, or null when it is malformed. */
export function readPlanItem(body: unknown): Omit<NewPlanItem, "autopilotId"> | null {
  const fields = fieldsOf(body);
  const subject = readSubject(fields);
  const postAt = readTime(fields.postAt);
  const chosen = Array.isArray(fields.platforms) ? fields.platforms : [];
  const platforms = POST_PLATFORMS.filter((platform) => chosen.includes(platform));
  if (!subject || !postAt || platforms.length === 0) return null;
  return { ...subject, platforms, postAt, projectId: readId(fields.projectId) };
}

export function readPlanStatus(value: unknown): PlanStatus | null {
  return PLAN_STATUSES.includes(value as PlanStatus) ? (value as PlanStatus) : null;
}

/** A video that went out, or null when it is malformed or its link is not on the platform's site. */
export function readPostedVideo(body: unknown): NewPostedVideo | null {
  const fields = fieldsOf(body);
  if (!isPlatform(fields.platform)) return null;
  const subject = readSubject(fields);
  const url = readPostLink(fields.platform, fields.url);
  const postedAt = readTime(fields.postedAt);
  if (!subject || !url || !postedAt) return null;
  const { externalId, durationMs } = fields;
  const hasExternalId =
    typeof externalId === "string" && externalId.length <= EXTERNAL_ID_MAX && EXTERNAL_ID_PATTERN.test(externalId);
  const hasDuration =
    Number.isInteger(durationMs) && (durationMs as number) > 0 && (durationMs as number) <= LONGEST_VIDEO_MS;
  return {
    ...subject,
    platform: fields.platform,
    url,
    postedAt,
    externalId: hasExternalId ? externalId : null,
    durationMs: hasDuration ? (durationMs as number) : null,
    planItemId: readId(fields.planItemId),
  };
}

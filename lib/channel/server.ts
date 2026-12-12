// Channel pages: SERVER ONLY.

import { randomUUID } from "node:crypto";
import { readHttpsUrl, type Channel, type ChannelLink, type ChannelVideo, type PublicChannel } from "@/lib/channel/types";
import type { PostPlatform } from "@/lib/content-plan/types";
import { dbExecute, dbQuery, isDbConfigured } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { isDuplicateKey, isMissingTable } from "@/lib/db/errors";
import { planAllows } from "@/lib/plans/plans";
import { planOf } from "@/lib/plans/server";

// Mirrors lib/db/schema.sql.
const CREATE_CHANNELS = `CREATE TABLE IF NOT EXISTS channels (
  user_id      BIGINT UNSIGNED NOT NULL,
  handle       VARCHAR(30)     CHARACTER SET ascii NOT NULL,
  name         VARCHAR(60)     NOT NULL,
  bio          VARCHAR(300)    NOT NULL,
  links_json   TEXT            NOT NULL,
  videos_json  TEXT            NOT NULL,
  logo         MEDIUMTEXT      NULL,
  logo_version CHAR(36)        CHARACTER SET ascii NOT NULL,
  is_published TINYINT(1)      NOT NULL DEFAULT 0,
  updated_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_channel_handle (handle),
  CONSTRAINT fk_channel_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const POSTED_VIDEOS_MAX = 300;

interface ChannelRow {
  user_id: number;
  handle: string;
  name: string;
  bio: string;
  links_json: string;
  videos_json: string;
  logo: string | null;
  logo_version: string;
  is_published: number;
}

interface PostedVideoRow {
  id: string;
  platform: PostPlatform;
  url: string;
  title: string;
  surah: number | null;
  from_ayah: number | null;
  to_ayah: number | null;
  reciter: string | null;
}

/** A user's videos that are already out, newest first. */
export async function channelVideos(userId: number): Promise<ChannelVideo[]> {
  const rows = await dbQuery<PostedVideoRow>(
    `SELECT id, platform, url, title, surah, from_ayah, to_ayah, reciter FROM posted_videos
      WHERE user_id = ? AND posted_at <= UTC_TIMESTAMP() ORDER BY posted_at DESC LIMIT ${POSTED_VIDEOS_MAX}`,
    [userId],
  ).catch((err): PostedVideoRow[] => {
    if (isMissingTable(err)) return [];
    throw err;
  });
  return rows.flatMap(({ id, platform, title, reciter, surah, from_ayah: fromAyah, to_ayah: toAyah, ...row }) => {
    const url = readHttpsUrl(row.url);
    const passage = surah && fromAyah && toAyah ? { surah, fromAyah, toAyah } : null;
    return url ? [{ id: String(id), platform, url, title, passage, reciter }] : [];
  });
}

export async function ownChannel(userId: number): Promise<Channel | null> {
  await ensureTable(CREATE_CHANNELS);
  const [row] = await dbQuery<ChannelRow>("SELECT * FROM channels WHERE user_id = ?", [userId]);
  if (!row) return null;
  return {
    handle: row.handle,
    name: row.name,
    bio: row.bio,
    links: JSON.parse(row.links_json) as ChannelLink[],
    logo: row.logo,
    isPublished: row.is_published === 1,
    videoIds: JSON.parse(row.videos_json) as string[],
  };
}

/** False when someone else has the handle. */
export async function saveChannel(userId: number, channel: Channel): Promise<boolean> {
  await ensureTable(CREATE_CHANNELS);
  const values = [
    channel.handle,
    channel.name,
    channel.bio,
    JSON.stringify(channel.links),
    JSON.stringify(channel.videoIds),
    channel.logo,
    randomUUID(),
    channel.isPublished ? 1 : 0,
    userId,
  ];
  try {
    // Not an upsert: that would match someone else's row by its handle and change it.
    const { affectedRows } = await dbExecute(
      `UPDATE channels SET handle = ?, name = ?, bio = ?, links_json = ?, videos_json = ?, logo = ?, logo_version = ?,
              is_published = ? WHERE user_id = ?`,
      values,
    );
    if (affectedRows > 0) return true;
    await dbExecute(
      `INSERT INTO channels (handle, name, bio, links_json, videos_json, logo, logo_version, is_published, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      values,
    );
    return true;
  } catch (err) {
    if (isDuplicateKey(err)) return false;
    throw err;
  }
}

// ── For anyone ─────────────────────────────────────────────────────────────

/** A published channel whose owner's plan still includes a page. */
async function openChannel(handle: string): Promise<ChannelRow | null> {
  if (!isDbConfigured()) return null;
  await ensureTable(CREATE_CHANNELS);
  const [row] = await dbQuery<ChannelRow>("SELECT * FROM channels WHERE handle = ? AND is_published = 1", [handle]);
  return row && planAllows(await planOf(row.user_id), "channelPage") ? row : null;
}

export async function readPublicChannel(handle: string): Promise<PublicChannel | null> {
  const row = await openChannel(handle);
  if (!row) return null;
  const shown = new Set(JSON.parse(row.videos_json) as string[]);
  const videos = await channelVideos(row.user_id);
  return {
    handle: row.handle,
    name: row.name,
    bio: row.bio,
    links: JSON.parse(row.links_json) as ChannelLink[],
    logoUrl: row.logo && `/c/${row.handle}/logo?v=${row.logo_version}`,
    videos: videos.filter(({ id }) => shown.has(id)),
  };
}

/** A published channel's logo as a data URL. */
export async function readPublicLogo(handle: string): Promise<string | null> {
  return (await openChannel(handle))?.logo ?? null;
}

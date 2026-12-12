// ─────────────────────────────────────────────────────────────────────────
// Cloudflare R2 (S3-compatible) client — SERVER ONLY.
//
// Audio uploads go straight from the browser to R2 via a presigned PUT URL, so
// large files never pass through the Node server. Playback uses the bucket's
// public base URL (custom domain or r2.dev). Object keys are random so public
// URLs aren't enumerable.
// ─────────────────────────────────────────────────────────────────────────

import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client: S3Client | null = null;

/** True when every R2 env var needed to upload + serve audio is present. */
export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET &&
      process.env.R2_PUBLIC_BASE_URL,
  );
}

function getClient(): S3Client {
  if (client) return client;
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error(
      "R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY.",
    );
  }
  client = new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
  });
  return client;
}

function bucket(): string {
  const b = process.env.R2_BUCKET;
  if (!b) throw new Error("R2_BUCKET is not set.");
  return b;
}

/** Public, browser-playable URL for a stored object. */
export function publicUrl(key: string): string {
  const base = process.env.R2_PUBLIC_BASE_URL;
  if (!base) throw new Error("R2_PUBLIC_BASE_URL is not set.");
  return `${base.replace(/\/+$/, "")}/${key.replace(/^\/+/, "")}`;
}

/**
 * Presigned PUT URL the browser uses to upload the audio blob directly. With
 * `contentLength`, R2 refuses a file of any other size.
 */
export function presignUpload(
  key: string,
  contentType: string,
  expiresInSec = 600,
  contentLength?: number,
): Promise<string> {
  const cmd = new PutObjectCommand({
    Bucket: bucket(),
    Key: key,
    ContentType: contentType,
    ContentLength: contentLength,
  });
  return getSignedUrl(getClient(), cmd, { expiresIn: expiresInSec });
}

/** A link to watch a video for a while, without revealing its public address. */
export function presignVideo(key: string, expiresInSec: number): Promise<string> {
  const cmd = new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentType: "video/mp4" });
  return getSignedUrl(getClient(), cmd, { expiresIn: expiresInSec });
}

/** Whether an object exists — used to confirm an upload before saving metadata. */
export async function objectExists(key: string): Promise<boolean> {
  try {
    await getClient().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return true;
  } catch {
    return false;
  }
}

/** Size in bytes of a stored object, or null if it doesn't exist. */
export async function objectSize(key: string): Promise<number | null> {
  try {
    const res = await getClient().send(
      new HeadObjectCommand({ Bucket: bucket(), Key: key }),
    );
    return res.ContentLength ?? null;
  } catch {
    return null;
  }
}

/** Permanently remove an object (moderation / owner delete). */
export async function deleteObject(key: string): Promise<void> {
  await getClient().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

/** Remove objects under `prefix` last written before `before`. */
export async function deleteObjectsOlderThan(prefix: string, before: Date): Promise<void> {
  const { Contents = [] } = await getClient().send(
    new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix }),
  );
  const stale = Contents.filter((o) => o.Key && o.LastModified && o.LastModified < before);
  await Promise.all(stale.map((o) => deleteObject(o.Key as string)));
}

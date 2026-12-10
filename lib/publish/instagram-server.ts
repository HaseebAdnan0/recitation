// Instagram API with Instagram Login — SERVER ONLY.
//
// The account's access token lives in an encrypted httpOnly cookie, so
// disconnecting deletes the only copy.

import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { seal, unseal } from "@/lib/publish/sealed";
import { isR2Configured } from "@/lib/storage/r2";

const GRAPH = "https://graph.instagram.com";
const GRAPH_VERSIONED = `${GRAPH}/v27.0`;
const SCOPES = "instagram_business_basic,instagram_business_content_publish";
const ACCOUNT_COOKIE = "ig_account";
const REQUEST_TIMEOUT_MS = 30_000;

export const STATE_COOKIE = "ig_state";
export const STATE_TTL_SEC = 600;
export const VIDEO_PREFIX = "instagram/";

export interface InstagramAccount {
  id: string;
  username: string;
  token: string;
  expiresAt: number;
}

export function isInstagramConfigured(): boolean {
  return Boolean(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET) && isR2Configured();
}

function appSecret(): string {
  return process.env.INSTAGRAM_APP_SECRET ?? "";
}

export function siteOrigin(req: NextRequest): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin).replace(/\/$/, "");
}

export function redirectUri(req: NextRequest): string {
  return `${siteOrigin(req)}/api/instagram/callback`;
}

export function authorizeUrl(req: NextRequest, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.INSTAGRAM_APP_ID ?? "",
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: SCOPES,
    state,
  });
  return `https://www.instagram.com/oauth/authorize?${params}`;
}

export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/api",
    maxAge,
  };
}

/** The cookie that remembers a connected account. */
export function accountCookie(account: InstagramAccount) {
  const maxAge = Math.max(0, Math.floor((account.expiresAt - Date.now()) / 1000));
  return [ACCOUNT_COOKIE, seal(account, appSecret()), cookieOptions(maxAge)] as const;
}

export function clearedAccountCookie() {
  return [ACCOUNT_COOKIE, "", cookieOptions(0)] as const;
}

/** The account connected in this browser, or null. */
export async function connectedAccount(): Promise<InstagramAccount | null> {
  if (!isInstagramConfigured()) return null;
  const sealed = (await cookies()).get(ACCOUNT_COOKIE)?.value;
  const account = sealed ? unseal<InstagramAccount>(sealed, appSecret()) : null;
  return account && account.expiresAt > Date.now() ? account : null;
}

export class InstagramError extends Error {}

async function readJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const reason = data?.error?.error_user_msg ?? data?.error?.message ?? data?.error_message;
    throw new InstagramError(reason ?? `Instagram answered with status ${res.status}.`);
  }
  return data as T;
}

async function graphGet<T>(url: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${url}?${new URLSearchParams(params)}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return readJson<T>(res);
}

async function graphPost<T>(account: InstagramAccount, path: string, body: Record<string, string>): Promise<T> {
  const res = await fetch(`${GRAPH_VERSIONED}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${account.token}` },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return readJson<T>(res);
}

/** Trade the sign-in code for a 60-day token and look up the account. */
export async function connectAccount(code: string, redirect: string): Promise<InstagramAccount> {
  const codeRes = await fetch("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.INSTAGRAM_APP_ID ?? "",
      client_secret: appSecret(),
      grant_type: "authorization_code",
      redirect_uri: redirect,
      code,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  // Meta documents the token inside `data`, yet also returns it at the top level.
  const reply = await readJson<{ access_token?: string; data?: { access_token: string }[] }>(codeRes);
  const shortToken = reply.access_token ?? reply.data?.[0]?.access_token;
  if (!shortToken) throw new InstagramError("Instagram sent no access token.");

  const long = await graphGet<{ access_token: string; expires_in: number }>(`${GRAPH}/access_token`, {
    grant_type: "ig_exchange_token",
    client_secret: appSecret(),
    access_token: shortToken,
  });
  const me = await graphGet<{ user_id: string; username: string }>(`${GRAPH_VERSIONED}/me`, {
    fields: "user_id,username",
    access_token: long.access_token,
  });
  return {
    id: String(me.user_id),
    username: me.username,
    token: long.access_token,
    expiresAt: Date.now() + long.expires_in * 1000,
  };
}

/** Ask Instagram to fetch a video as a reel. Returns the container id. */
export async function createReel(account: InstagramAccount, videoUrl: string, caption: string): Promise<string> {
  const { id } = await graphPost<{ id: string }>(account, `/${account.id}/media`, {
    media_type: "REELS",
    video_url: videoUrl,
    caption,
    share_to_feed: "true",
  });
  return id;
}

export type ReelStatus = "IN_PROGRESS" | "FINISHED" | "PUBLISHED" | "ERROR" | "EXPIRED";

export async function reelStatus(
  account: InstagramAccount,
  containerId: string,
): Promise<{ status_code: ReelStatus; status?: string }> {
  return graphGet(`${GRAPH_VERSIONED}/${containerId}`, {
    fields: "status_code,status",
    access_token: account.token,
  });
}

/** Publish a processed reel. Returns the link to the post when Instagram gives one. */
export async function publishReel(account: InstagramAccount, containerId: string): Promise<string | null> {
  const { id } = await graphPost<{ id: string }>(account, `/${account.id}/media_publish`, {
    creation_id: containerId,
  });
  try {
    const post = await graphGet<{ permalink?: string }>(`${GRAPH_VERSIONED}/${id}`, {
      fields: "permalink",
      access_token: account.token,
    });
    return post.permalink ?? null;
  } catch {
    return null;
  }
}

/** Whether a stored video belongs to this account. */
export function ownsVideo(account: InstagramAccount, key: string): boolean {
  const prefix = `${VIDEO_PREFIX}${account.id}/`;
  return key.startsWith(prefix) && /^[0-9a-f-]{36}\.mp4$/.test(key.slice(prefix.length));
}

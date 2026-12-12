// Instagram API with Unified Login — SERVER ONLY.
//
// lib/publish/instagram-accounts.ts decides where connections are kept. The
// encrypted httpOnly cookie here holds one where accounts can't be saved.

import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import type { AccountNumbers } from "@/lib/content-plan/types";
import type { VideoNumbers } from "@/lib/content-plan/posted-videos";
import { META_APP_ID, META_LOGIN_CONFIG_ID } from "@/lib/publish/apps";
import { reelFields, type ReelOptions } from "@/lib/publish/reel";
import { seal, unseal } from "@/lib/publish/sealed";
import { isR2Configured } from "@/lib/storage/r2";

const GRAPH = "https://graph.facebook.com/v27.0";
const TOKEN_TTL_SEC = 60 * 24 * 60 * 60;
const ACCOUNT_COOKIE = "ig_account";
const REQUEST_TIMEOUT_MS = 30_000;
const CREATE_ATTEMPTS = 3;
const CREATE_RETRY_MS = 3000;
const INSIGHTS_PERMISSION = "instagram_manage_insights";
const ACCOUNT_NUMBERS_DAYS = 28;
const DAY_SEC = 24 * 60 * 60;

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
  return Boolean(process.env.META_APP_SECRET) && isR2Configured();
}

/** The login configuration that also asks to read views, likes and reach, once the Meta app has one. */
function insightsConfigId(): string | null {
  return process.env.META_INSIGHTS_LOGIN_CONFIG_ID || null;
}

export function canAskForNumbers(): boolean {
  return isInstagramConfigured() && insightsConfigId() !== null;
}

function appSecret(): string {
  return process.env.META_APP_SECRET ?? "";
}

export function siteOrigin(req: NextRequest): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin).replace(/\/$/, "");
}

export function redirectUri(req: NextRequest): string {
  return `${siteOrigin(req)}/api/instagram/callback`;
}

export function authorizeUrl(req: NextRequest, state: string): string {
  const params = new URLSearchParams({
    client_id: META_APP_ID,
    config_id: insightsConfigId() ?? META_LOGIN_CONFIG_ID,
    redirect_uri: redirectUri(req),
    response_type: "code",
    override_default_response_type: "true",
    display: "popup",
    // Offers Instagram as well as Facebook, even to someone signed in to Facebook.
    prompt: "login",
    state,
  });
  return `https://www.facebook.com/dialog/oauth?${params}`;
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

/** The account this browser's cookie holds, or null. */
export async function cookieAccount(): Promise<InstagramAccount | null> {
  if (!isInstagramConfigured()) return null;
  const sealed = (await cookies()).get(ACCOUNT_COOKIE)?.value;
  const account = sealed ? unseal<InstagramAccount>(sealed, appSecret()) : null;
  return account && account.expiresAt > Date.now() ? account : null;
}

/** Codes Meta gives for its own failures, which often pass. */
const TEMPORARY_CODES = [-1, 1, 2];

export class InstagramError extends Error {
  constructor(
    message: string,
    readonly isTemporary = false,
  ) {
    super(message);
  }
}

async function readJson<T>(res: Response, step: string): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const reason = data?.error?.error_user_msg ?? data?.error?.message ?? data?.error_message;
    const { code, error_subcode: subcode, is_transient: isTransient, fbtrace_id: trace } = data?.error ?? {};
    console.error("instagram request failed:", { step, status: res.status, code, subcode, trace, reason });
    const label = [code, subcode].filter(Boolean).join("/");
    throw new InstagramError(
      `${reason ?? `Instagram answered with status ${res.status}.`}${label ? ` (Instagram error ${label})` : ""}`,
      res.status >= 500 || isTransient === true || TEMPORARY_CODES.includes(code),
    );
  }
  return data as T;
}

async function graphGet<T>(url: string, params: Record<string, string>, step: string): Promise<T> {
  const res = await fetch(`${url}?${new URLSearchParams(params)}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return readJson<T>(res, step);
}

async function graphPost<T>(account: InstagramAccount, path: string, body: Record<string, string>): Promise<T> {
  const res = await fetch(`${GRAPH}${path}`, {
    method: "POST",
    body: new URLSearchParams({ ...body, access_token: account.token }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return readJson<T>(res, path.slice(path.lastIndexOf("/") + 1));
}

/** Trade the sign-in code for an access token and look up the shared account. */
export async function connectAccount(code: string, redirect: string): Promise<InstagramAccount> {
  const grant = await graphGet<{ access_token: string; expires_in?: number }>(`${GRAPH}/oauth/access_token`, {
    client_id: META_APP_ID,
    client_secret: appSecret(),
    redirect_uri: redirect,
    code,
  }, "access_token");
  const accounts = await graphGet<{ data: { id: string; username: string }[] }>(
    `${GRAPH}/me/assigned_instagram_accounts`,
    { fields: "id,username", access_token: grant.access_token },
    "assigned_instagram_accounts",
  );
  const account = accounts.data[0];
  if (!account) throw new InstagramError("No Instagram account was shared.");
  return {
    id: account.id,
    username: account.username,
    token: grant.access_token,
    expiresAt: Date.now() + (grant.expires_in ?? TOKEN_TTL_SEC) * 1000,
  };
}

/** Ask Instagram to fetch a video as a reel. Returns the container id. */
export async function createReel(account: InstagramAccount, videoUrl: string, reel: ReelOptions): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const { id } = await graphPost<{ id: string }>(account, `/${account.id}/media`, {
        media_type: "REELS",
        video_url: videoUrl,
        ...reelFields(reel),
      });
      return id;
    } catch (err) {
      const canRetry = err instanceof InstagramError && err.isTemporary && attempt < CREATE_ATTEMPTS;
      if (!canRetry) throw err;
      await new Promise((resolve) => setTimeout(resolve, CREATE_RETRY_MS));
    }
  }
}

export type ReelStatus = "IN_PROGRESS" | "FINISHED" | "PUBLISHED" | "ERROR" | "EXPIRED";

export async function reelStatus(
  account: InstagramAccount,
  containerId: string,
): Promise<{ status_code: ReelStatus; status?: string }> {
  return graphGet(`${GRAPH}/${containerId}`, { fields: "status_code,status", access_token: account.token }, "status");
}

export interface PublishedReel {
  id: string;
  /** The link to the post, when Instagram gives one. */
  permalink: string | null;
}

/** Publish a processed reel. */
export async function publishReel(account: InstagramAccount, containerId: string): Promise<PublishedReel> {
  const { id } = await graphPost<{ id: string }>(account, `/${account.id}/media_publish`, {
    creation_id: containerId,
  });
  try {
    const post = await graphGet<{ permalink?: string }>(
      `${GRAPH}/${id}`,
      { fields: "permalink", access_token: account.token },
      "permalink",
    );
    return { id, permalink: post.permalink ?? null };
  } catch {
    return { id, permalink: null };
  }
}

/** Whether the account was connected with permission to read its numbers. */
export async function mayReadNumbers(account: InstagramAccount): Promise<boolean> {
  const { data } = await graphGet<{ data: { scopes?: string[] } }>(
    `${GRAPH}/debug_token`,
    { input_token: account.token, access_token: `${META_APP_ID}|${appSecret()}` },
    "debug_token",
  );
  return data.scopes?.includes(INSIGHTS_PERMISSION) ?? false;
}

interface Insights {
  data: Array<{ name: string; values?: Array<{ value?: number }>; total_value?: { value?: number } }>;
}

/** A number Instagram gave, or null when it left it out. */
function insightOf({ data }: Insights, name: string): number | null {
  const metric = data.find((m) => m.name === name);
  return metric?.total_value?.value ?? metric?.values?.[0]?.value ?? null;
}

export async function reelNumbers(account: InstagramAccount, mediaId: string): Promise<VideoNumbers> {
  const insights = await graphGet<Insights>(
    `${GRAPH}/${mediaId}/insights`,
    { metric: "views,likes", access_token: account.token },
    "media_insights",
  );
  return { views: insightOf(insights, "views"), likes: insightOf(insights, "likes") };
}

export async function accountNumbers(account: InstagramAccount): Promise<AccountNumbers> {
  const until = Math.floor(Date.now() / 1000);
  const insights = await graphGet<Insights>(
    `${GRAPH}/${account.id}/insights`,
    {
      metric: "reach,views",
      period: "day",
      metric_type: "total_value",
      since: String(until - ACCOUNT_NUMBERS_DAYS * DAY_SEC),
      until: String(until),
      access_token: account.token,
    },
    "account_insights",
  );
  return {
    username: account.username,
    days: ACCOUNT_NUMBERS_DAYS,
    reach: insightOf(insights, "reach"),
    views: insightOf(insights, "views"),
  };
}

/** What Meta reports about the connected token and account, for diagnosing failed posts. */
export async function describeConnection(account: InstagramAccount): Promise<Record<string, unknown>> {
  const settle = (promise: Promise<unknown>) =>
    promise.catch((err) => ({ error: err instanceof Error ? err.message : String(err) }));
  const [token, assigned, profile, publishingLimit] = await Promise.all([
    settle(
      graphGet<{ data: unknown }>(
        `${GRAPH}/debug_token`,
        { input_token: account.token, access_token: `${META_APP_ID}|${appSecret()}` },
        "debug_token",
      ).then(({ data }) => data),
    ),
    settle(
      graphGet(
        `${GRAPH}/me/assigned_instagram_accounts`,
        { fields: "id,username,tasks", access_token: account.token },
        "assigned_instagram_accounts",
      ),
    ),
    settle(
      graphGet(`${GRAPH}/${account.id}`, { fields: "id,username,media_count", access_token: account.token }, "profile"),
    ),
    settle(
      graphGet(
        `${GRAPH}/${account.id}/content_publishing_limit`,
        { fields: "config,quota_usage", access_token: account.token },
        "content_publishing_limit",
      ),
    ),
  ]);
  return { accountId: account.id, username: account.username, token, assigned, profile, publishingLimit };
}

/** Whether a stored video belongs to this account. */
export function ownsVideo(account: InstagramAccount, key: string): boolean {
  const prefix = `${VIDEO_PREFIX}${account.id}/`;
  return key.startsWith(prefix) && /^[0-9a-f-]{36}\.mp4$/.test(key.slice(prefix.length));
}

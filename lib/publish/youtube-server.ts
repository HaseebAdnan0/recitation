// YouTube channels saved to an account, through Google's authorization-code
// flow: SERVER ONLY. Off unless GOOGLE_CLIENT_SECRET is set.

import type { NextRequest } from "next/server";
import type { SessionUser } from "@/lib/community/types";
import { accountTokens, canSaveAccounts, deleteAccount, markExpired, saveAccount, usableAccount } from "@/lib/publish/accounts-server";
import { GOOGLE_CLIENT_ID } from "@/lib/publish/apps";
import type { ConnectResult } from "@/lib/publish/channel";
import { siteOrigin } from "@/lib/publish/instagram-server";
import type { StartedFlow } from "@/lib/publish/oauth-flow";
import { MANAGE_SCOPE, UPLOAD_SCOPE } from "@/lib/publish/youtube-scopes";

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const CHANNEL_URL = "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true";
const REQUEST_TIMEOUT_MS = 15_000;
const SCOPES = [UPLOAD_SCOPE, MANAGE_SCOPE];

export const FLOW_COOKIE = "yt_flow";

interface YouTubeTokens {
  refreshToken: string;
}

interface Grant {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

export interface AccessToken {
  accessToken: string;
  expiresInSec: number;
}

/** The connection ended at Google, so only connecting again helps. */
export class YouTubeAccessEnded extends Error {}

export function googleClientId(): string {
  return process.env.GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID;
}

export function googleClientSecret(): string {
  return process.env.GOOGLE_CLIENT_SECRET ?? "";
}

export function canSaveYouTube(): boolean {
  return Boolean(googleClientSecret()) && canSaveAccounts();
}

export function youtubeRedirectUri(req: NextRequest): string {
  return `${siteOrigin(req)}/api/youtube/callback`;
}

export function youtubeAuthorizeUrl(req: NextRequest, { state, challenge }: StartedFlow): string {
  const params = new URLSearchParams({
    client_id: googleClientId(),
    redirect_uri: youtubeRedirectUri(req),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    // Google gives a refresh token only when it asks for consent.
    prompt: "consent select_account",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  return `${AUTHORIZE_URL}?${params}`;
}

async function requestGrant(params: Record<string, string>): Promise<Grant> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({ ...params, client_id: googleClientId(), client_secret: googleClientSecret() }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const data = await res.json().catch(() => null);
  if (data?.error === "invalid_grant") throw new YouTubeAccessEnded("YouTube access ended.");
  if (!res.ok || !data?.access_token) {
    throw new Error(`Google answered with status ${res.status} ${data?.error ?? ""}`.trim());
  }
  return data as Grant;
}

async function readChannel(accessToken: string): Promise<{ id: string; name: string; picture: string | null } | null> {
  const res = await fetch(CHANNEL_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`YouTube answered with status ${res.status}`);
  const data = (await res.json()) as {
    items?: { id: string; snippet: { title: string; thumbnails?: { default?: { url?: string } } } }[];
  };
  const channel = data.items?.[0];
  if (!channel) return null;
  return { id: channel.id, name: channel.snippet.title, picture: channel.snippet.thumbnails?.default?.url ?? null };
}

/** Ask Google to end access. True when it has ended, including when it already had. */
async function revoke(token: string): Promise<boolean> {
  try {
    const res = await fetch(REVOKE_URL, {
      method: "POST",
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return res.ok || res.status === 400;
  } catch {
    return false;
  }
}

/** Trade the sign-in code for lasting access and save the channel it belongs to. */
export async function connectYouTube(
  user: SessionUser,
  { code, verifier, redirect }: { code: string; verifier: string; redirect: string },
): Promise<ConnectResult> {
  const grant = await requestGrant({
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: redirect,
  });
  const granted = (grant.scope ?? "").split(" ");
  const channel = SCOPES.every((scope) => granted.includes(scope)) ? await readChannel(grant.access_token) : null;
  if (!channel || !grant.refresh_token) {
    await revoke(grant.access_token);
    return "failed";
  }

  const tokens: YouTubeTokens = { refreshToken: grant.refresh_token };
  const isSaved = await saveAccount(user, {
    platform: "youtube",
    externalId: channel.id,
    name: channel.name,
    picture: channel.picture,
    tokens,
    scopes: SCOPES,
    expiresAt: null,
  });
  if (isSaved) return "connected";
  await revoke(grant.access_token);
  return "limit";
}

/** A short-lived token for uploading to one of the user's channels, or null when it can't be used. */
export async function youtubeAccessToken(user: SessionUser, id: string): Promise<AccessToken | null> {
  const account = await usableAccount(user, "youtube", id);
  const tokens = account && (await accountTokens<YouTubeTokens>(user.id, "youtube", id));
  if (!tokens) return null;
  try {
    const grant = await requestGrant({ grant_type: "refresh_token", refresh_token: tokens.refreshToken });
    return { accessToken: grant.access_token, expiresInSec: grant.expires_in };
  } catch (err) {
    if (err instanceof YouTubeAccessEnded) await markExpired(user.id, id);
    throw err;
  }
}

/** End access at Google and forget the channel. False when Google could not confirm, though the channel is forgotten. */
export async function disconnectYouTube(user: SessionUser, id: string): Promise<boolean> {
  const tokens = await accountTokens<YouTubeTokens>(user.id, "youtube", id);
  const isRevoked = tokens ? await revoke(tokens.refreshToken) : false;
  await deleteAccount(user.id, "youtube", id);
  return isRevoked;
}

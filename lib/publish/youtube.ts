import { putVideo } from "@/lib/publish/upload";

const SIGN_IN_SCRIPT = "https://accounts.google.com/gsi/client";
const UPLOAD_SCOPE = "https://www.googleapis.com/auth/youtube.upload";
/** Playlists and subtitles. Asked for only when the user picks either. */
const MANAGE_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";
const API_URL = "https://www.googleapis.com/youtube/v3";
const CAPTIONS_URL = "https://www.googleapis.com/upload/youtube/v3/captions?part=snippet&uploadType=multipart";
const UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
const THUMBNAIL_URL = "https://www.googleapis.com/upload/youtube/v3/thumbnails/set";
const TOKEN_MARGIN_MS = 60_000;

export type YouTubePrivacy = "public" | "unlisted" | "private";
export type YouTubeLicense = "youtube" | "creativeCommon";

export const YOUTUBE_CATEGORIES = [
  { id: "27", name: "Education" },
  { id: "22", name: "People & Blogs" },
  { id: "29", name: "Nonprofits & Activism" },
  { id: "24", name: "Entertainment" },
  { id: "10", name: "Music" },
] as const;

export const YOUTUBE_LANGUAGES = [
  { code: "ar", name: "Arabic" },
  { code: "en", name: "English" },
  { code: "ur", name: "Urdu" },
  { code: "id", name: "Indonesian" },
  { code: "ms", name: "Malay" },
  { code: "tr", name: "Turkish" },
  { code: "fr", name: "French" },
  { code: "bn", name: "Bengali" },
] as const;

export interface YouTubeDetails {
  title: string;
  description: string;
  tags: string[];
  categoryId: string;
  /** Language of the title and description. */
  language: string;
  audioLanguage: string;
  privacy: YouTubePrivacy;
  /** ISO time to go public; the video stays private until then. */
  publishAt: string | null;
  madeForKids: boolean;
  notifySubscribers: boolean;
  embeddable: boolean;
  license: YouTubeLicense;
  alteredContent: boolean;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
}

interface GoogleSignIn {
  accounts: {
    oauth2: {
      initTokenClient(options: {
        client_id: string;
        scope: string;
        include_granted_scopes?: boolean;
        callback: (response: TokenResponse) => void;
        error_callback: (error: { type: string }) => void;
      }): { requestAccessToken(options?: { prompt?: string }): void };
    };
  };
}

declare global {
  interface Window {
    google?: GoogleSignIn;
  }
}

let scriptLoad: Promise<void> | null = null;
// Held in memory only, so a reload signs out.
let token: { value: string; expiresAt: number; scopes: string[] } | null = null;
const accountListeners = new Set<() => void>();

function setToken(next: typeof token): void {
  token = next;
  accountListeners.forEach((notify) => notify());
}

/** Hear about sign-ins and sign-outs. Returns a function that stops listening. */
export function onGoogleAccountChange(listener: () => void): () => void {
  accountListeners.add(listener);
  return () => accountListeners.delete(listener);
}

export function isSignedInToGoogle(): boolean {
  return token !== null && token.expiresAt > Date.now();
}

/** Load Google sign-in ahead of the click: a popup opened after a wait gets blocked. */
export function loadGoogleSignIn(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve();
  scriptLoad ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SIGN_IN_SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoad = null;
      script.remove();
      reject(new Error("Google sign-in did not load. Turn off any ad blocker and try again."));
    };
    document.head.append(script);
  });
  return scriptLoad;
}

/** Forget the current sign-in so the next upload asks for an account. */
export function forgetGoogleAccount(): void {
  setToken(null);
}

/** Call straight from a click. Pass `manage` to also allow playlists and subtitles. */
export function signInToGoogle(clientId: string, manage = false): Promise<string> {
  const scopes = manage ? [UPLOAD_SCOPE, MANAGE_SCOPE] : [UPLOAD_SCOPE];
  if (token && token.expiresAt > Date.now() && scopes.every((scope) => token?.scopes.includes(scope))) {
    return Promise.resolve(token.value);
  }
  const google = window.google;
  if (!google?.accounts) return Promise.reject(new Error("Google sign-in is still loading. Try again."));

  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: scopes.join(" "),
      include_granted_scopes: true,
      callback: (response) => {
        if (!response.access_token) return reject(new Error("YouTube access was not granted."));
        const granted = (response.scope ?? "").split(" ");
        if (!scopes.every((scope) => granted.includes(scope))) {
          return reject(new Error("Allow every YouTube permission Google asks for, then try again."));
        }
        const lifetimeMs = Number(response.expires_in ?? 0) * 1000;
        setToken({ value: response.access_token, expiresAt: Date.now() + lifetimeMs - TOKEN_MARGIN_MS, scopes: granted });
        resolve(response.access_token);
      },
      error_callback: ({ type }) =>
        reject(
          new Error(
            type === "popup_failed_to_open"
              ? "Your browser blocked the Google sign-in window. Allow popups and try again."
              : "Google sign-in was closed before finishing.",
          ),
        ),
    });
    client.requestAccessToken({ prompt: token ? "" : "select_account" });
  });
}

const QUOTA_REACHED = "AyahTV reached its daily YouTube limit. Download the video or try again tomorrow.";
const REASONS: Record<string, string> = {
  youtubeSignupRequired: "This Google account has no YouTube channel. Create a channel, then upload again.",
  uploadLimitExceeded: "This channel reached its YouTube upload limit. Try again tomorrow.",
  quotaExceeded: QUOTA_REACHED,
  rateLimitExceeded: QUOTA_REACHED,
  invalidTitle: "YouTube rejected the title. Change the title and upload again.",
  invalidDescription: "YouTube rejected the description. Change the description and upload again.",
  invalidTags: "YouTube rejected the tags. Shorten or remove some and upload again.",
  invalidPublishAt: "Pick a publish time in the future.",
};

function failure(status: number, body: string): Error {
  if (status === 401) {
    forgetGoogleAccount();
    return new Error("The Google sign-in expired. Upload again to sign in.");
  }
  try {
    const { error } = JSON.parse(body) as { error?: { message?: string; errors?: { reason?: string }[] } };
    const known = REASONS[error?.errors?.[0]?.reason ?? ""];
    return new Error(known ?? error?.message ?? "YouTube rejected the upload.");
  } catch {
    return new Error("YouTube rejected the upload. Try again.");
  }
}

/** Upload straight from the browser to YouTube. Returns the video's id. */
export async function uploadToYouTube(
  accessToken: string,
  file: Blob,
  details: YouTubeDetails,
  options: { onProgress: (fraction: number) => void; signal: AbortSignal },
): Promise<string> {
  const scheduled = Boolean(details.publishAt);
  const session = await fetch(`${UPLOAD_URL}&notifySubscribers=${details.notifySubscribers}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": "video/mp4",
      "X-Upload-Content-Length": String(file.size),
    },
    body: JSON.stringify({
      snippet: {
        title: details.title,
        description: details.description,
        tags: details.tags,
        categoryId: details.categoryId,
        defaultLanguage: details.language,
        defaultAudioLanguage: details.audioLanguage,
      },
      status: {
        // YouTube only schedules private videos.
        privacyStatus: scheduled ? "private" : details.privacy,
        ...(scheduled && { publishAt: details.publishAt }),
        selfDeclaredMadeForKids: details.madeForKids,
        embeddable: details.embeddable,
        license: details.license,
        containsSyntheticMedia: details.alteredContent,
      },
    }),
    signal: options.signal,
  });
  if (!session.ok) throw failure(session.status, await session.text());

  const url = session.headers.get("Location");
  if (!url) throw new Error("YouTube did not start the upload. Try again.");

  const { status, body } = await putVideo({ url, file, ...options });
  if (status >= 300) throw failure(status, body);
  return (JSON.parse(body) as { id: string }).id;
}

export function youtubeLink(videoId: string): string {
  return `https://youtu.be/${videoId}`;
}

/** Set the video's thumbnail. Needs a channel verified by phone. */
export async function setYouTubeThumbnail(accessToken: string, videoId: string, image: Blob): Promise<void> {
  const res = await fetch(`${THUMBNAIL_URL}?videoId=${encodeURIComponent(videoId)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": image.type },
    body: image,
  });
  if (res.status === 403) {
    throw new Error("YouTube needs a verified channel for custom thumbnails. Verify it at youtube.com/verify.");
  }
  if (!res.ok) throw failure(res.status, await res.text());
}

export interface YouTubePlaylist {
  id: string;
  title: string;
}

async function callApi<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", ...init?.headers },
  });
  const body = await res.text();
  if (!res.ok) throw failure(res.status, body);
  return JSON.parse(body) as T;
}

/** The channel's playlists, newest first. */
export async function listPlaylists(accessToken: string): Promise<YouTubePlaylist[]> {
  const data = await callApi<{ items?: { id: string; snippet: { title: string } }[] }>(
    accessToken,
    "playlists?part=snippet&mine=true&maxResults=50",
  );
  return (data.items ?? []).map(({ id, snippet }) => ({ id, title: snippet.title }));
}

export async function createPlaylist(accessToken: string, title: string, privacy: YouTubePrivacy): Promise<string> {
  const data = await callApi<{ id: string }>(accessToken, "playlists?part=snippet,status", {
    method: "POST",
    body: JSON.stringify({ snippet: { title }, status: { privacyStatus: privacy } }),
  });
  return data.id;
}

export async function addToPlaylist(accessToken: string, playlistId: string, videoId: string): Promise<void> {
  await callApi(accessToken, "playlistItems?part=snippet", {
    method: "POST",
    body: JSON.stringify({ snippet: { playlistId, resourceId: { kind: "youtube#video", videoId } } }),
  });
}

/** Add one subtitle track, as SRT, to the video. */
export async function addCaptions(
  accessToken: string,
  videoId: string,
  track: { language: string; name: string; srt: string },
): Promise<void> {
  const boundary = `ayahtv-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ snippet: { videoId, language: track.language, name: track.name } });
  const body = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    metadata,
    `--${boundary}`,
    "Content-Type: application/octet-stream",
    "",
    track.srt,
    `--${boundary}--`,
    "",
  ].join("\r\n");
  const res = await fetch(CAPTIONS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!res.ok) throw failure(res.status, await res.text());
}

/** YouTube Studio's editor, where end screens and cards are added: YouTube has no API for them. */
export function youtubeEditorLink(videoId: string): string {
  return `https://studio.youtube.com/video/${videoId}/editor`;
}

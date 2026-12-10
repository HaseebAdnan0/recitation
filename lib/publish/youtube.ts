import { putVideo } from "@/lib/publish/upload";

const SIGN_IN_SCRIPT = "https://accounts.google.com/gsi/client";
const UPLOAD_SCOPE = "https://www.googleapis.com/auth/youtube.upload";
const UPLOAD_URL =
  "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
const EDUCATION_CATEGORY = "27";
const TOKEN_MARGIN_MS = 60_000;

export type YouTubePrivacy = "public" | "unlisted" | "private";

export interface YouTubeDetails {
  title: string;
  description: string;
  privacy: YouTubePrivacy;
  madeForKids: boolean;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
}

interface GoogleSignIn {
  accounts: {
    oauth2: {
      initTokenClient(options: {
        client_id: string;
        scope: string;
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
let token: { value: string; expiresAt: number } | null = null;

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
  token = null;
}

/** Call straight from a click. */
export function signInToGoogle(clientId: string): Promise<string> {
  if (token && token.expiresAt > Date.now()) return Promise.resolve(token.value);
  const google = window.google;
  if (!google?.accounts) return Promise.reject(new Error("Google sign-in is still loading. Try again."));

  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: UPLOAD_SCOPE,
      callback: (response) => {
        if (!response.access_token) return reject(new Error("YouTube access was not granted."));
        const lifetimeMs = Number(response.expires_in ?? 0) * 1000;
        token = { value: response.access_token, expiresAt: Date.now() + lifetimeMs - TOKEN_MARGIN_MS };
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
    client.requestAccessToken({ prompt: "select_account" });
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

/** Upload straight from the browser to YouTube. Returns the link to the video. */
export async function uploadToYouTube(
  accessToken: string,
  file: Blob,
  details: YouTubeDetails,
  options: { onProgress: (fraction: number) => void; signal: AbortSignal },
): Promise<string> {
  const session = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": "video/mp4",
      "X-Upload-Content-Length": String(file.size),
    },
    body: JSON.stringify({
      snippet: { title: details.title, description: details.description, categoryId: EDUCATION_CATEGORY },
      status: { privacyStatus: details.privacy, selfDeclaredMadeForKids: details.madeForKids },
    }),
    signal: options.signal,
  });
  if (!session.ok) throw failure(session.status, await session.text());

  const url = session.headers.get("Location");
  if (!url) throw new Error("YouTube did not start the upload. Try again.");

  const { status, body } = await putVideo({ url, file, ...options });
  if (status >= 300) throw failure(status, body);
  const { id } = JSON.parse(body) as { id: string };
  return `https://youtu.be/${id}`;
}

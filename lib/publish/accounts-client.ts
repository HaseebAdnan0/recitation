import type { Platform } from "@/lib/publish/accounts";
import { accountChannel, type AccountMessage, type ConnectResult } from "@/lib/publish/channel";

const POPUP = "popup,width=520,height=720";

/** Open a platform's sign-in. Call straight from a click. Returns a function that stops listening. */
export function openSignIn(platform: Platform, onResult: (result: ConnectResult) => void): () => void {
  const channel = new BroadcastChannel(accountChannel(platform));
  channel.onmessage = (e: MessageEvent<AccountMessage>) => {
    if (e.data === "disconnected") return;
    channel.close();
    onResult(e.data);
  };
  window.open(`/api/${platform}/connect`, `ayahtv-${platform}`, POPUP);
  return () => channel.close();
}

async function postAccount(path: string, accountId: string): Promise<Response> {
  return fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accountId }),
  });
}

/** Disconnect an account. Returns a problem to show, or null. */
export async function disconnectAccount(platform: Platform, accountId: string): Promise<string | null> {
  const res = await postAccount(`/api/${platform}/disconnect`, accountId);
  if (!res.ok) throw new Error("Disconnecting failed. Try again.");
  const { isRevoked } = (await res.json()) as { isRevoked?: boolean };
  const channel = new BroadcastChannel(accountChannel(platform));
  channel.postMessage("disconnected" satisfies AccountMessage);
  channel.close();
  return isRevoked === false ? "Google did not confirm. Also remove AyahTV in your Google security settings." : null;
}

/** A short-lived token for uploading to a saved channel. */
export async function savedChannelToken(accountId: string): Promise<string> {
  const res = await postAccount("/api/youtube/token", accountId);
  const data = (await res.json().catch(() => null)) as { accessToken?: string; error?: string } | null;
  if (!res.ok || !data?.accessToken) throw new Error(data?.error ?? "YouTube sign-in failed. Try again.");
  return data.accessToken;
}

// Which Instagram accounts this request may post to: SERVER ONLY.
//
// Connections are saved to the signed-in user. Without a database, a token key
// or a user, the one connection stays in an encrypted cookie.

import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/auth/server";
import type { SessionUser } from "@/lib/community/types";
import type { PlatformAccounts } from "@/lib/publish/accounts";
import {
  accountTokens,
  canSaveAccounts,
  deleteAccount,
  listAccounts,
  saveAccount,
  savedAccounts,
  usableAccount,
} from "@/lib/publish/accounts-server";
import type { ConnectResult } from "@/lib/publish/channel";
import {
  accountCookie,
  clearedAccountCookie,
  cookieAccount,
  isInstagramConfigured,
  type InstagramAccount,
} from "@/lib/publish/instagram-server";

const COOKIE_ACCOUNT_ID = "browser";

interface InstagramTokens {
  accessToken: string;
}

async function accountOwner(): Promise<SessionUser | null> {
  return canSaveAccounts() ? getSessionUser() : null;
}

function save(user: SessionUser, account: InstagramAccount, limit?: number): Promise<boolean> {
  const tokens: InstagramTokens = { accessToken: account.token };
  return saveAccount(
    user,
    {
      platform: "instagram",
      externalId: account.id,
      name: account.username,
      picture: null,
      tokens,
      scopes: [],
      expiresAt: new Date(account.expiresAt),
    },
    limit,
  );
}

/** Move a connection made before accounts were saved. It is kept even past the plan's limit, where it can't be used. */
async function moveCookieAccount(user: SessionUser): Promise<void> {
  const account = await cookieAccount();
  if (!account) return;
  const saved = (await savedAccounts(user, "instagram")).find(({ externalId }) => externalId === account.id);
  const isSavedNewer = saved?.expiresAt && saved.expiresAt.getTime() >= account.expiresAt;
  if (!isSavedNewer) await save(user, account, Infinity);
  (await cookies()).set(...clearedAccountCookie());
}

export async function instagramAccounts(): Promise<PlatformAccounts> {
  const user = await accountOwner();
  if (user) {
    await moveCookieAccount(user);
    const { accounts, limit } = await listAccounts(user, "instagram");
    return { accounts: accounts.map((account) => ({ ...account, name: `@${account.name}` })), limit };
  }
  const account = await cookieAccount();
  return {
    accounts: account ? [{ id: COOKIE_ACCOUNT_ID, name: `@${account.username}`, picture: null, status: "ready" }] : [],
    limit: 1,
  };
}

/** The account to post to, or null when it isn't connected or the plan doesn't cover it. */
export async function connectedAccount(id: string | null): Promise<InstagramAccount | null> {
  if (!isInstagramConfigured()) return null;
  const user = await accountOwner();
  if (!user) return cookieAccount();

  await moveCookieAccount(user);
  const account = await usableAccount(user, "instagram", id === COOKIE_ACCOUNT_ID ? null : id);
  if (!account?.expiresAt) return null;
  const tokens = await accountTokens<InstagramTokens>(user.id, "instagram", account.id);
  if (!tokens) return null;
  return {
    id: account.externalId,
    username: account.name,
    token: tokens.accessToken,
    expiresAt: account.expiresAt.getTime(),
  };
}

/** Every account ready to use, oldest first. */
export async function connectedAccounts(): Promise<InstagramAccount[]> {
  const { accounts } = await instagramAccounts();
  const ready = accounts.filter(({ status }) => status === "ready");
  const connected = await Promise.all(ready.map(({ id }) => connectedAccount(id)));
  return connected.filter((account) => account !== null);
}

export async function rememberAccount(account: InstagramAccount): Promise<ConnectResult> {
  const user = await accountOwner();
  if (user) return (await save(user, account)) ? "connected" : "limit";
  (await cookies()).set(...accountCookie(account));
  return "connected";
}

export async function forgetAccount(id: string | null): Promise<void> {
  (await cookies()).set(...clearedAccountCookie());
  const user = await accountOwner();
  if (user && id) await deleteAccount(user.id, "instagram", id);
}

/** The account id a request body names, if any. Pages opened before accounts were saved send none. */
export function readAccountId(body: unknown): string | null {
  const id = (body as { accountId?: unknown } | null)?.accountId;
  return typeof id === "string" && id ? id : null;
}

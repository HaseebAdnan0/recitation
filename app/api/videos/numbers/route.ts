import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { connectedAccounts } from "@/lib/publish/instagram-accounts";
import { saveNumbers, videosDueNumbers, type VideoNumbers } from "@/lib/content-plan/posted-videos";
import type { NumbersOutcome } from "@/lib/content-plan/types";
import {
  accountNumbers,
  canAskForNumbers,
  InstagramError,
  mayReadNumbers,
  reelNumbers,
  type InstagramAccount,
} from "@/lib/publish/instagram-server";

export const runtime = "nodejs";

const READS_AT_ONCE = 10;

const answer = (outcome: NumbersOutcome) => NextResponse.json(outcome);

/** A reel answers only to the account that posted it. */
async function numbersFromAny(accounts: InstagramAccount[], externalId: string): Promise<VideoNumbers | null> {
  for (const account of accounts) {
    const numbers = await reelNumbers(account, externalId).catch(() => null);
    if (numbers && (numbers.views !== null || numbers.likes !== null)) return numbers;
  }
  return null;
}

async function refreshVideos(userId: number, accounts: InstagramAccount[]): Promise<void> {
  const due = await videosDueNumbers(userId);
  for (let start = 0; start < due.length; start += READS_AT_ONCE) {
    await Promise.all(
      due.slice(start, start + READS_AT_ONCE).map(async ({ id, externalId }) => {
        await saveNumbers(userId, id, await numbersFromAny(accounts, externalId));
      }),
    );
  }
}

/** POST: read the latest views, likes and reach from the connected Instagram account. */
export async function POST() {
  const user = await requireUser("Sign in to see your numbers.");
  if (user instanceof NextResponse) return user;
  if (!canAskForNumbers()) return answer({ status: "unavailable" });
  const connected = await connectedAccounts();
  if (connected.length === 0) return answer({ status: "disconnected" });

  try {
    const readable = await Promise.all(connected.map(mayReadNumbers));
    const accounts = connected.filter((_, i) => readable[i]);
    if (accounts.length === 0) return answer({ status: "reconnect" });
    const [account] = await Promise.all([accountNumbers(accounts[0]), refreshVideos(user.id, accounts)]);
    return answer({ status: "read", account });
  } catch (err) {
    console.error("videos/numbers failed:", err instanceof Error ? err.message : "unknown error");
    const error = err instanceof InstagramError ? err.message : "Instagram did not respond. Try again.";
    return NextResponse.json({ error }, { status: 502 });
  }
}

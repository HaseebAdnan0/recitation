import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { saveNumbers, videosDueNumbers } from "@/lib/content-plan/posted-videos";
import type { NumbersOutcome } from "@/lib/content-plan/types";
import {
  accountNumbers,
  canAskForNumbers,
  connectedAccount,
  InstagramError,
  mayReadNumbers,
  reelNumbers,
  type InstagramAccount,
} from "@/lib/publish/instagram-server";

export const runtime = "nodejs";

const READS_AT_ONCE = 10;

const answer = (outcome: NumbersOutcome) => NextResponse.json(outcome);

async function refreshVideos(userId: number, account: InstagramAccount): Promise<void> {
  const due = await videosDueNumbers(userId);
  for (let start = 0; start < due.length; start += READS_AT_ONCE) {
    await Promise.all(
      due.slice(start, start + READS_AT_ONCE).map(async ({ id, externalId }) => {
        // A deleted reel, or one from another account, must not hold up the rest.
        const numbers = await reelNumbers(account, externalId).catch(() => null);
        const hasNumbers = numbers && (numbers.views !== null || numbers.likes !== null);
        await saveNumbers(userId, id, hasNumbers ? numbers : null);
      }),
    );
  }
}

/** POST: read the latest views, likes and reach from the connected Instagram account. */
export async function POST() {
  const user = await requireUser("Sign in to see your numbers.");
  if (user instanceof NextResponse) return user;
  if (!canAskForNumbers()) return answer({ status: "unavailable" });
  const connected = await connectedAccount();
  if (!connected) return answer({ status: "disconnected" });

  try {
    if (!(await mayReadNumbers(connected))) return answer({ status: "reconnect" });
    const [account] = await Promise.all([accountNumbers(connected), refreshVideos(user.id, connected)]);
    return answer({ status: "read", account });
  } catch (err) {
    console.error("videos/numbers failed:", err instanceof Error ? err.message : "unknown error");
    const error = err instanceof InstagramError ? err.message : "Instagram did not respond. Try again.";
    return NextResponse.json({ error }, { status: 502 });
  }
}

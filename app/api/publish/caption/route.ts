import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { isDbConfigured } from "@/lib/db/client";
import { writePost } from "@/lib/publish/write-post";

export const runtime = "nodejs";

const PASSAGE_MAX = 200;
const TRANSLATION_MAX = 1500;
const RECITER_MAX = 100;
const POSTS_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;

/** When each user last had posts written. Forgotten on restart, which only resets the limit. */
const recentByUser = new Map<number, number[]>();

function isOverLimit(userId: number): boolean {
  const recent = (recentByUser.get(userId) ?? []).filter((at) => at > Date.now() - HOUR_MS);
  if (recent.length >= POSTS_PER_HOUR) return true;
  recentByUser.set(userId, [...recent, Date.now()]);
  return false;
}

/** POST { passage, translation, reciter }: the text of a post about these ayahs, written by AI. */
export async function POST(req: NextRequest) {
  const user = isDbConfigured() ? await requireUser("Sign in to write with AI.") : null;
  if (user instanceof NextResponse) return user;

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Writing with AI is not set up on this server." }, { status: 503 });

  const body = await req.json().catch(() => null);
  const passage = String(body?.passage ?? "").slice(0, PASSAGE_MAX);
  if (!passage) return NextResponse.json({ error: "Invalid request. Reload the page and try again." }, { status: 400 });
  if (user && isOverLimit(user.id)) {
    return NextResponse.json({ error: "You have used AI a lot this hour. Try again later." }, { status: 429 });
  }

  try {
    const subject = {
      passage,
      translation: String(body?.translation ?? "").slice(0, TRANSLATION_MAX),
      reciter: String(body?.reciter ?? "").slice(0, RECITER_MAX) || null,
    };
    return NextResponse.json(await writePost(subject, apiKey));
  } catch (err) {
    console.error("publish/caption failed:", err instanceof Error ? err.message : "unknown error");
    return NextResponse.json({ error: "Writing with AI failed. Try again." }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { LOGO_MAX_BYTES } from "@/lib/branding/branding";
import type { SessionUser } from "@/lib/community/types";
import { readMasjid } from "@/lib/masjid/masjid";
import { readSavedMasjid, saveMasjid } from "@/lib/masjid/server";
import { planAllows, planWith } from "@/lib/plans/plans";

export const runtime = "nodejs";

/** Room for the logo as base64 and the names beside it. */
const MAX_JSON_CHARS = LOGO_MAX_BYTES * 2;

const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

/** The signed-in user, when their plan has Masjid mode, or the response to send instead. */
async function requireMasjidUser(): Promise<SessionUser | NextResponse> {
  const user = await requireUser("Sign in to use Masjid mode.");
  if (user instanceof NextResponse || planAllows(user.plan, "masjidMode")) return user;
  return NextResponse.json({ error: `Masjid mode needs the ${planWith("masjidMode").name} plan.` }, { status: 403 });
}

/** GET /api/masjid: the user's masjid, or null before it is set up. */
export async function GET() {
  const user = await requireMasjidUser();
  if (user instanceof NextResponse) return user;
  return NextResponse.json({ masjid: await readSavedMasjid(user.id) }, { headers: { "Cache-Control": "private, no-store" } });
}

/** PUT {name, imam, image}: replace it. */
export async function PUT(req: Request) {
  const user = await requireMasjidUser();
  if (user instanceof NextResponse) return user;
  const text = await req.text();
  if (text.length > MAX_JSON_CHARS) return badRequest("This logo is too big.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return badRequest("Invalid masjid details.");
  }
  const read = readMasjid(body);
  if ("problem" in read) return badRequest(read.problem);
  await saveMasjid(user.id, read.masjid);
  return NextResponse.json({ masjid: read.masjid });
}

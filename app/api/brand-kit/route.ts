import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { LOGO_MAX_BYTES, readBranding } from "@/lib/branding/branding";
import { readBrandKit, saveBrandKit } from "@/lib/branding/server";
import { planAllows, planWith } from "@/lib/plans/plans";

export const runtime = "nodejs";

const SIGN_IN_MESSAGE = "Sign in to use your own branding.";
/** Room for the logo as base64 and the text beside it. */
const MAX_JSON_CHARS = LOGO_MAX_BYTES * 2;

const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

/** GET /api/brand-kit: the branding the user's new projects start with, or null. */
export async function GET() {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  return NextResponse.json({ kit: await readBrandKit(user.id) }, { headers: { "Cache-Control": "private, no-store" } });
}

/** PUT the branding itself: replace it. */
export async function PUT(req: Request) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  if (!planAllows(user.plan, "ownBranding")) {
    return NextResponse.json({ error: `Your own branding needs the ${planWith("ownBranding").name} plan.` }, { status: 403 });
  }
  const text = await req.text();
  if (text.length > MAX_JSON_CHARS) return badRequest("This logo is too big.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return badRequest("Invalid branding.");
  }
  const read = readBranding(body);
  if ("problem" in read) return badRequest(read.problem);
  await saveBrandKit(user.id, read.branding);
  return NextResponse.json({ ok: true });
}

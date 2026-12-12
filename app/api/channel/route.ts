import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { LOGO_MAX_BYTES } from "@/lib/branding/branding";
import { channelVideos, ownChannel, saveChannel } from "@/lib/channel/server";
import { readChannel } from "@/lib/channel/types";
import { planAllows, planWith } from "@/lib/plans/plans";

export const runtime = "nodejs";

const SIGN_IN_MESSAGE = "Sign in to edit your channel page.";
/** Room for the logo as base64 and the text beside it. */
const MAX_JSON_CHARS = LOGO_MAX_BYTES * 2;

const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

/** GET /api/channel: the user's channel page, or null, and the videos it can show. */
export async function GET() {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  const [channel, videos] = await Promise.all([ownChannel(user.id), channelVideos(user.id)]);
  return NextResponse.json({ channel, videos }, { headers: { "Cache-Control": "private, no-store" } });
}

/** PUT the channel itself: create or replace it. */
export async function PUT(req: Request) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  if (!planAllows(user.plan, "channelPage")) {
    return NextResponse.json({ error: `A channel page needs the ${planWith("channelPage").name} plan.` }, { status: 403 });
  }
  const text = await req.text();
  if (text.length > MAX_JSON_CHARS) return badRequest("This logo is too big.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return badRequest("Invalid channel.");
  }
  const read = readChannel(body);
  if ("problem" in read) return badRequest(read.problem);
  return (await saveChannel(user.id, read.channel))
    ? NextResponse.json({ channel: read.channel })
    : NextResponse.json({ error: "This handle is taken." }, { status: 409 });
}

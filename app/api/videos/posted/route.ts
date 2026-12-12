import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { createPostedVideo } from "@/lib/content-plan/posted-videos";
import { readId, readPostedVideo } from "@/lib/content-plan/read-input";

export const runtime = "nodejs";

/** POST: keep a record of a video that went out. */
export async function POST(req: NextRequest) {
  const user = await requireUser("Sign in to keep your posted videos.");
  if (user instanceof NextResponse) return user;
  const body = await req.json().catch(() => null);
  const video = readPostedVideo(body);
  if (!video) {
    return NextResponse.json({ error: "Enter a title, and a link to the video on that platform." }, { status: 400 });
  }
  return NextResponse.json({ video: await createPostedVideo(user.id, video, readId(body.projectId)) });
}

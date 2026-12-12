import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { deletePostedVideo } from "@/lib/content-plan/posted-videos";

export const runtime = "nodejs";

/** DELETE: forget a posted video. The post itself stays up. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("Sign in to change your videos.");
  if (user instanceof NextResponse) return user;
  return (await deletePostedVideo(user.id, (await params).id))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Video not found." }, { status: 404 });
}

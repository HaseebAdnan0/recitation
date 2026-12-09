import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/server";
import { toggleUpvote } from "@/lib/community/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — toggle the current user's upvote on a recitation. */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "The community is not set up on this server." }, { status: 503 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to upvote." }, { status: 401 });
  }
  const { id } = await params;
  const result = await toggleUpvote(id, user.id);
  if (!result) {
    return NextResponse.json({ error: "Recitation not found." }, { status: 404 });
  }
  return NextResponse.json(result);
}

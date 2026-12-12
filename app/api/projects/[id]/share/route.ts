import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { shareProject, unshareProject } from "@/lib/projects/server";

export const runtime = "nodejs";

const SIGN_IN_MESSAGE = "Sign in to share your project.";

interface Context {
  params: Promise<{ id: string }>;
}

/** PUT: let the user's team open and edit their project. */
export async function PUT(_req: Request, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  if (user.teamOwnerId === null) {
    return NextResponse.json({ error: "Join or start a team to share projects." }, { status: 403 });
  }
  const shared = await shareProject((await params).id, user.id, user.teamOwnerId);
  return shared
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Only the person who made a project can share it." }, { status: 404 });
}

/** DELETE: keep the project to its owner again. */
export async function DELETE(_req: Request, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  await unshareProject((await params).id, user.id);
  return NextResponse.json({ ok: true });
}

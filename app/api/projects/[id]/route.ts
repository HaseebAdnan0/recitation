import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { deleteProject, readProject, saveProject } from "@/lib/projects/server";

export const runtime = "nodejs";

const ID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MAX_JSON_CHARS = 2_000_000;
const MAX_TITLE_CHARS = 160;
const SIGN_IN_MESSAGE = "Sign in to save your project.";

interface Context {
  params: Promise<{ id: string }>;
}

const notFound = () => NextResponse.json({ error: "Project not found." }, { status: 404 });
const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

export async function GET(_req: Request, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  const stored = await readProject((await params).id, user);
  if (!stored) return notFound();
  const { json, revision, isShared } = stored;
  return NextResponse.json(
    { project: JSON.parse(json), revision, isShared },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/** PUT {title, project, revision}: create a project (no revision), or save over the revision last opened. */
export async function PUT(req: Request, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  if (!ID_PATTERN.test(id)) return badRequest("Invalid project.");

  const text = await req.text();
  if (text.length > MAX_JSON_CHARS) return badRequest("This project is too big to save.");
  let body: { title?: unknown; project?: unknown; revision?: unknown } | null;
  try {
    body = JSON.parse(text);
  } catch {
    return badRequest("Invalid project.");
  }
  if (!body || typeof body.title !== "string" || typeof body.project !== "object" || !body.project) {
    return badRequest("Invalid project.");
  }
  const title = body.title.trim().slice(0, MAX_TITLE_CHARS) || "Untitled";
  // Pages opened before revisions existed send none at all. Let them save rather than lose the work.
  const revision = body.revision === undefined ? (await readProject(id, user))?.revision : body.revision;
  const baseRevision = typeof revision === "string" ? revision : null;
  const outcome = await saveProject(id, user, {
    title,
    json: JSON.stringify(body.project),
    baseRevision,
  });
  if (outcome.status === "saved") return NextResponse.json({ revision: outcome.revision });
  if (outcome.status === "stale") {
    return NextResponse.json(
      { error: "This project was saved somewhere else after you opened it. Your latest changes are not saved." },
      { status: 409 },
    );
  }
  return NextResponse.json(
    { error: "This project was deleted, or is no longer shared with you. Your latest changes are not saved." },
    { status: 404 },
  );
}

export async function DELETE(_req: Request, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  const deleted = await deleteProject((await params).id, user.id);
  return deleted ? NextResponse.json({ ok: true }) : notFound();
}

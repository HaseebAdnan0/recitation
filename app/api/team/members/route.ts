import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { isMailConfigured, sendTeamInvitation } from "@/lib/mail/mailer";
import { PLANS } from "@/lib/plans/plans";
import { inviteToTeam, type InviteOutcome } from "@/lib/team/server";
import { readEmail } from "@/lib/team/types";

export const runtime = "nodejs";

type Refusal = Exclude<InviteOutcome, "invited" | "invited-no-email">;

const REFUSALS: Record<Refusal, { error: string; status: number }> = {
  "no-plan": { error: `You need the ${PLANS.team.name} or ${PLANS.agency.name} plan to add people.`, status: 403 },
  "own-email": { error: "You are already on your own team. Enter someone else's email.", status: 400 },
  full: {
    error: `Your team has no free seats. ${PLANS.team.name} has ${PLANS.team.seats} and ${PLANS.agency.name} has ${PLANS.agency.seats}, you included.`,
    status: 409,
  },
  "already-joined": { error: "This person is already on your team.", status: 409 },
};

async function emailInvitation(to: string, ownerEmail: string, siteUrl: string): Promise<boolean> {
  if (!isMailConfigured()) return false;
  try {
    await sendTeamInvitation(to, ownerEmail, `${siteUrl}/team`);
    return true;
  } catch (err) {
    console.error("Sending a team invitation failed:", err);
    return false;
  }
}

/** POST {email}: invite someone to the user's team, or send their invitation again. */
export async function POST(req: NextRequest) {
  const user = await requireUser("Sign in to manage your team.");
  if (user instanceof NextResponse) return user;
  const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
  const email = readEmail(body?.email);
  if (!email) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });

  const outcome = await inviteToTeam(user, email);
  if (outcome !== "invited" && outcome !== "invited-no-email") {
    const { error, status } = REFUSALS[outcome];
    return NextResponse.json({ error }, { status });
  }
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin).replace(/\/$/, "");
  const emailed = outcome === "invited" && (await emailInvitation(email, user.email, siteUrl));
  return NextResponse.json({ emailed });
}
